// Practice Sunday: opens the board with a stopped clock, made-up scores and made-up prices, checks what it says, and saves screenshots.
// First time: npm install && npx playwright install chromium
//   npm run practice             writes tests/practice/shots/<moment>-<width>.png and exits 1 if the board says anything wrong
//   npm run practice -- --swap   does the same on a copy of the board with home and away scores swapped, which has to fail
// The board is served from this folder to a browser that can reach nothing else, so no real feed is ever called.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const moments = require('./moments.js');
const { go } = require('../serve.js');

const root = path.join(__dirname, '../..');
const out = path.join(__dirname, 'shots');
const swap = process.argv.includes('--swap');
const HOST = 'http://practice.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const WIDTHS = [[390, 844], [1280, 800]];

function boardFile(url) {
  const name = url.pathname == '/' ? 'index.html' : url.pathname.slice(1);
  const file = path.join(root, name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return null;
  let body = fs.readFileSync(file);
  if (swap && name == 'index.html') {
    const was = 'a:+m[1],h:+m[2]';
    if (!body.includes(was)) throw Error('--swap no longer finds where the board reads a score');
    body = body.toString().replace(was, 'a:+m[2],h:+m[1]');
  }
  return { body, contentType: TYPES[path.extname(file)] || 'application/octet-stream' };
}

// A made-up chance that the home side beats a spread, from how far ahead it is expected to finish.
const bell = z => 1 / (1 + Math.exp(-1.7 * z));
const chance = (ahead, spread, spreadOut) => Math.min(.99, Math.max(.01, Math.round(bell((ahead + spread) / spreadOut) * 200) / 200));

function fakes(moment, board, state) {
  const now = () => new Date(moment.at).getTime() + state.elapsed;
  const at = g => moment.scores[g.a.ab + '@' + g.h.ab];
  const ahead = g => { const s = at(g); if (!s) return -g.cs; const [a, h] = s[0].split('-'); return h - a };
  const spreadOut = g => at(g) ? 7 : 13;
  const polymarket = {}, kalshi = {};
  for (const g of board.D.games) {
    const x = board.X[g.id], p = spread => chance(ahead(g), spread, spreadOut(g));
    polymarket[x.w] = 1 - p(0);
    kalshi[x.k.w] = 1 - p(0);
    for (const [spread, id, home] of x.c) polymarket[id] = home ? p(spread) : 1 - p(spread);
    for (const [spread, id, home] of x.k.c) kalshi[id] = home ? p(spread) : 1 - p(spread);
  }
  return {
    'clob.polymarket.com': ['polymarket', req => Object.fromEntries(req.postDataJSON().map(q => [q.token_id, String(polymarket[q.token_id])]))],
    'gamma-api.polymarket.com': ['scores', (req, url) => ({
      events: board.D.games.filter(g => at(g) && url.searchParams.getAll('slug').includes(board.X[g.id].s)).map(g => {
        const [score, period, elapsed] = at(g), ended = period == 'end';
        return { slug: board.X[g.id].s, score, period: ended ? 'FT' : period, elapsed, live: !ended, ended };
      }),
    })],
    'wcfl-kalshi-relay.vercel.app': ['kalshi', () => ({ t: new Date(now()).toISOString(), m: kalshi })],
    'site.api.espn.com': ['news', () => ({ articles: [] })],
    'data-api.polymarket.com': ['history', () => ({ data: [] })],
    'api.actionnetwork.com': ['books', (req, url) => ({
      games: board.D.games.filter(g => (g.lg == 'NFL') == url.pathname.endsWith('/nfl')).map(g => {
        const side = (side, value) => ({ side, value, odds: -110, is_live: false });
        const book = { event: { spread: [side('home', g.mk), side('away', -g.mk)] } };
        return { home_team_id: board.HOME[g.h.ab], start_time: g.t, markets: Object.fromEntries(board.BOOKS.map(b => [b, book])) };
      }),
    })],
  };
}

async function open(browser, [width, height], onRequest) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US', timezoneId: 'America/New_York', reducedMotion: 'reduce', colorScheme: 'light', serviceWorkers: 'block' });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push('page error: ' + e.message));
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    try {
      if (url.origin == HOST) { const f = boardFile(url); return f ? await route.fulfill(f) : (problems.push('missing file: ' + url.pathname), await route.fulfill({ status: 404 })) }
      if (url.hostname == 'a.espncdn.com') return await route.abort(); // logos fall back to letters
      const r = onRequest(req, url);
      if (r === undefined) problems.push('unexpected request: ' + url.origin);
      return r ? await route.fulfill({ json: r, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : await route.abort();
    } catch (e) { problems.push(e.message); await route.abort().catch(() => {}) }
  });
  return { context, page, problems };
}

// Wait until the board has asked for everything it wants and drawn the answers.
const settled = page => page.waitForFunction(() => WEEK && !polling && !News.busy);

async function start(browser, moment, size, board) {
  const state = { elapsed: 0, cut: [] }, feeds = fakes(moment, board, state);
  const { context, page, problems } = await open(browser, size, (req, url) => {
    const feed = feeds[url.hostname];
    return feed && (state.cut.includes(feed[0]) ? null : feed[1](req, url));
  });
  // Start a little early, because the clock runs until it is stopped at the moment itself.
  await page.clock.install({ time: new Date(new Date(moment.at) - 5000) });
  await page.clock.pauseAt(new Date(moment.at));
  const picks = []; // `entries` are your picks: the team, your number and its units
  for (const [game, [team, number, units]] of Object.entries(moment.entries || {})) {
    const id = board.D.games.find(g => g.a.ab + '@' + g.h.ab == game).id;
    picks.push(['pick:' + id, team], ['more:' + id, { side: team, units, reason: '', number, at: 1 }]);
  }
  if (picks.length) await page.addInitScript(p => localStorage.setItem('wcfl-week-16', JSON.stringify(p)), Object.fromEntries(picks));
  await page.goto(HOST + '/');
  await settled(page);
  const opens = await page.evaluate(() => f);
  if (opens != 'card') problems.push(`the board should open on My picks but opened on ${opens}`);
  await go(page, moment.view || 'lean');
  // The board asks again every ten seconds. Go a step at a time so each round finishes before the next.
  const step = async () => { state.elapsed += 10000; await page.clock.runFor(10000); await settled(page) };
  return { state, step, context, page, problems };
}

async function run(browser, moment, size, board) {
  const { state, step, context, page, problems } = await start(browser, moment, size, board);
  if (moment.cut) {
    state.cut = moment.cut;
    while (state.elapsed < (moment.cutFor || 300) * 1000) await step();
    if (moment.back) { state.cut = []; await step() }
  }
  await page.evaluate(() => document.fonts.ready);
  // Logos load as you scroll. Ask for them all now, so each one has fallen back to letters before the screenshot.
  await page.evaluate(() => document.querySelectorAll('.disc img').forEach(i => i.loading = 'eager'));
  await page.waitForFunction(() => !document.querySelector('.disc img'), null, { polling: 50 });
  await check(page, moment, problems);
  await page.screenshot({ path: path.join(out, `${moment.name}-${size[0]}.png`), fullPage: true, animations: 'disabled' });
  if (moment.expect.units != null) {
    await go(page, 'card');
    const seen = await page.evaluate(() => [document.querySelector('.sum')?.innerText.replace(/\s+/g, ' ').trim(), Object.fromEntries([...document.querySelectorAll('.li')].map(b => [b.querySelector('.disc').dataset.ab, b.innerText.replace(/\s+/g, ' ')]))]);
    if (seen[0] != moment.expect.units) problems.push(`your units should read "${moment.expect.units}" but read "${seen[0]}"`);
    if (Object.keys(seen[1]).length != Object.keys(moment.entries).length) problems.push(`My picks should list ${Object.keys(moment.entries)} but lists ${Object.keys(seen[1])}`);
    for (const [team, want] of Object.entries(moment.expect.mine)) if (!seen[1][team]?.includes(want)) problems.push(`your ${team} pick should say "${want}" but says "${seen[1][team]}"`);
    await page.screenshot({ path: path.join(out, `${moment.name}-mine-${size[0]}.png`), fullPage: true, animations: 'disabled' });
  }
  await context.close();
  return problems;
}

// On a phone: a live game is on the first screen of the list, a game that ends doesn't move the one you're looking at, and a final still opens.
async function ending(browser, board) {
  const moment = structuredClone(moments.find(m => m.name == '2b-all-games'));
  const { step, context, page, problems } = await start(browser, moment, WIDTHS[0], board);
  const top = n => page.evaluate(n => document.querySelectorAll('#list article')[n].getBoundingClientRect().top, n);
  const [ends, stays] = await page.evaluate(() => [...document.querySelectorAll('#list article')].slice(0, 2).map(a => a.id));
  const y = id => page.evaluate(id => document.getElementById(id).getBoundingClientRect().top, id);
  if (await top(0) > WIDTHS[0][1] - 150) problems.push('no live game on the first screen of the list');
  await page.evaluate(() => scrollBy(0, document.querySelector('#list article').getBoundingClientRect().top - 72));
  const before = await y(stays);
  const g = board.D.games.find(g => 'g' + g.id == ends);
  moment.scores[g.a.ab + '@' + g.h.ab] = ['20-18', 'end'];
  await step();
  const after = await y(stays);
  if (Math.abs(after - before) > 1) problems.push(`the game you were looking at moved ${Math.round(after - before)}px when another one ended`);
  if (await page.evaluate(() => [...document.querySelectorAll('.line1')].some(a => a.offsetHeight > 48))) problems.push('a final wraps onto a second line');
  if (await page.locator(`#${ends} .two`).count()) problems.push('a final should be one line');
  if ((await page.locator('#list article').first().getAttribute('id')) == ends) problems.push('a final should leave the top of the list');
  await page.locator(`#${ends} .row`).click();
  if (!await page.locator(`#${ends} .body .score`).count()) problems.push('a final should open in full');
  // One you have open when it ends stays where it is too.
  await page.locator(`#${stays} .row`).click();
  const was = await y(stays), g2 = board.D.games.find(g => 'g' + g.id == stays);
  moment.scores[g2.a.ab + '@' + g2.h.ab] = ['20-17', 'end'];
  await step();
  const now = await y(stays);
  if (Math.abs(now - was) > 1) problems.push(`the game you had open moved ${Math.round(now - was)}px when it ended`);
  await context.close();
  return problems;
}

async function check(page, { expect }, problems) {
  const seen = await page.evaluate(() => ({
    record: /So far the board is (\S+)\./.exec(document.querySelector('#list').innerText)?.[1] ?? '',
    feeds: document.querySelector('#feeds').innerText,
    yours: [...document.querySelectorAll('#list h2')].filter(h => h.innerText == 'Your picks, playing now').flatMap(h => { const l = []; for (let a = h.nextElementSibling; a?.matches('article'); a = a.nextElementSibling) l.push([a.querySelector('.rt'), a.querySelector('.disc'), a.querySelector('.mk')].map(e => e.innerText || e.dataset.ab).join(' ').replace(/\s+/g, ' ').trim()); return l }),
    lists: [...document.querySelectorAll('#list h2, #list article')].reduce((l, e) => (e.matches('h2') ? l.push([e.innerText, 0]) : l.at(-1)[1]++, l), []),
    tiles: Object.fromEntries([...document.querySelectorAll('.li')].map(b => [b.querySelector('.disc').dataset.ab, b.innerText])),
  }));
  const says = (what, text, want) => text?.includes(want) || problems.push(`${what} should say "${want}" but says "${(text ?? 'nothing').replace(/\s+/g, ' ')}"`);
  if (seen.record != expect.record) problems.push(`the board's record should be "${expect.record}" but is "${seen.record}"`);
  if (expect.yours && seen.yours.join(', ') != expect.yours.join(', ')) problems.push(`your live picks should run "${expect.yours.join(', ')}" but run "${seen.yours.join(', ')}"`);
  const lists = l => l.map(x => x.join(' ')).join(', ');
  if (expect.lists && lists(seen.lists) != lists(Object.entries(expect.lists))) problems.push(`the list should run "${lists(Object.entries(expect.lists))}" but runs "${lists(seen.lists)}"`);
  for (const f of expect.feeds) says('feeds', seen.feeds, f);
  for (const [team, want] of Object.entries(expect.tiles)) says(team + ' tile', seen.tiles[team], want);
}

(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  try {
    // Read the games and market ids off the board itself, with every feed off.
    const first = await open(browser, WIDTHS[0], () => null);
    await first.page.goto(HOST + '/');
    await settled(first.page);
    const board = await first.page.evaluate(() => ({ D, X, HOME, BOOKS }));
    await first.context.close();
    // Four views at a time. Each has its own browser context and clock, so they can't affect each other.
    const views = moments.flatMap(moment => WIDTHS.map(size => [moment, size]));
    const work = async () => {
      for (let v; (v = views.shift());) {
        const [moment, size] = v, problems = await run(browser, moment, size, board);
        console.log([`${problems.length ? 'FAIL' : 'ok  '} ${moment.name} at ${size[0]}`, ...new Set(problems)].join('\n     '));
        failed += problems.length > 0;
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    const problems = await ending(browser, board);
    console.log(`${problems.length ? 'FAIL' : 'ok  '} a game ends while you are reading`);
    for (const p of problems) console.log('     ' + p);
    failed += problems.length > 0;
  } finally { await browser.close() }
  console.log(failed ? `${failed} of ${moments.length * WIDTHS.length + 1} checks failed` : `All ${moments.length * WIDTHS.length + 1} checks passed. Screenshots are in tests/practice/shots`);
  process.exitCode = failed ? 1 : 0;
})();
