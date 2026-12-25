// Practice Sunday: opens the board with a stopped clock, made-up scores and made-up prices, checks what it says, and saves screenshots.
// First time: npm install && npx playwright install chromium
//   npm run practice             writes tests/practice/shots/<moment>-<width>.png and exits 1 if the board says anything wrong
//   npm run practice -- --swap   does the same on a copy of the board with home and away scores swapped, which has to fail
// The board is served from this folder to a browser that can reach nothing else, so no real feed is ever called.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const moments = require('./moments.js');

const root = path.join(__dirname, '../..');
const out = path.join(__dirname, 'shots');
const swap = process.argv.includes('--swap');
const HOST = 'http://practice.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const WIDTHS = [[390, 844], [1280, 800]];
const CUT_FOR = 5 * 60 * 1000;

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
    'gamma-api.polymarket.com': ['polymarket', (req, url) => ({
      events: board.D.games.filter(g => at(g) && url.searchParams.getAll('slug').includes(board.X[g.id].s)).map(g => {
        const [score, period, elapsed] = at(g), ended = period == 'end';
        return { slug: board.X[g.id].s, score, period: ended ? 'FT' : period, elapsed, live: !ended, ended };
      }),
    })],
    'wcfl-kalshi-relay.vercel.app': ['kalshi', () => ({ t: new Date(now()).toISOString(), m: kalshi })],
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
const settled = page => page.waitForFunction(() => !polling);

async function run(browser, moment, size, board) {
  const state = { elapsed: 0, cut: [] }, feeds = fakes(moment, board, state);
  const { context, page, problems } = await open(browser, size, (req, url) => {
    const feed = feeds[url.hostname];
    return feed && (state.cut.includes(feed[0]) ? null : feed[1](req, url));
  });
  await page.clock.install({ time: new Date(moment.at) });
  await page.clock.pauseAt(new Date(moment.at));
  const saved = {};
  for (const [match, pick] of Object.entries(moment.picks || {})) {
    const g = board.D.games.find(g => g.a.ab + '@' + g.h.ab == match), [side, units] = [pick].flat();
    saved['pick:' + g.id] = side;
    if (units) saved['more:' + g.id] = { side, units, reason: '', number: side == g.h.ab ? g.cs : -g.cs, at: new Date(g.t) - 60000 };
  }
  if (moment.picks) await page.addInitScript(s => localStorage.setItem('wcfl-week-16', JSON.stringify(s)), saved);
  await page.goto(HOST + '/');
  await settled(page);
  if (moment.cut) {
    state.cut = moment.cut;
    // The board asks again every ten seconds. Go a step at a time so each round finishes before the next.
    for (; state.elapsed < CUT_FOR;) { state.elapsed += 10000; await page.clock.runFor(10000); await settled(page) }
  }
  await page.evaluate(() => document.fonts.ready);
  // Logos load as you scroll. Ask for them all now, so each one has fallen back to letters before the screenshot.
  await page.evaluate(() => document.querySelectorAll('.disc img').forEach(i => i.loading = 'eager'));
  await page.waitForFunction(() => !document.querySelector('.disc img'), null, { polling: 50 });
  await check(page, moment, problems);
  await page.screenshot({ path: path.join(out, `${moment.name}-${size[0]}.png`), fullPage: true, animations: 'disabled' });
  await context.close();
  return problems;
}

async function check(page, { expect }, problems) {
  const seen = await page.evaluate(() => ({
    record: document.querySelector('.tally')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    feeds: document.querySelector('#feeds').innerText,
    alerts: [...document.querySelectorAll('.al')].map(a => a.innerText).join(' '),
    tiles: Object.fromEntries([...document.querySelectorAll('.unit, .li')].map(b => [b.querySelector('.disc').dataset.ab, b.innerText])),
  }));
  const says = (what, text, want) => text?.includes(want) || problems.push(`${what} should say "${want}" but says "${(text ?? 'nothing').replace(/\s+/g, ' ')}"`);
  // The record has to start with these words, so a second record in front of it is caught too.
  if (!(seen.record + ',').startsWith(expect.record + ',')) problems.push(`record should be "${expect.record}" but is "${seen.record}"`);
  for (const f of expect.feeds) says('feeds', seen.feeds, f);
  for (const a of expect.alerts || []) says('alerts', seen.alerts, a);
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
    const board = await first.page.evaluate(() => ({ D, X, HOME, BOOKS }));
    await first.context.close();
    // Three views at a time. Each has its own browser context and clock, so they can't affect each other.
    const views = moments.flatMap(moment => WIDTHS.map(size => [moment, size]));
    const work = async () => {
      for (let v; (v = views.shift());) {
        const [moment, size] = v, problems = await run(browser, moment, size, board);
        console.log([`${problems.length ? 'FAIL' : 'ok  '} ${moment.name} at ${size[0]}`, ...new Set(problems)].join('\n     '));
        failed += problems.length > 0;
      }
    };
    await Promise.all([work(), work(), work()]);
  } finally { await browser.close() }
  console.log(failed ? `${failed} of ${moments.length * WIDTHS.length} views are wrong` : `All ${moments.length * WIDTHS.length} views are right. Screenshots are in tests/practice/shots`);
  process.exitCode = failed ? 1 : 0;
})();
