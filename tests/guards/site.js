// Opens the board for the guards: a stopped clock, a save, and made-up feeds that a guard can move or switch off.
// It knows the page only by what a person or a browser can see (links, buttons, focus, text) and by the shape of a save,
// so a guard keeps working when the code behind the page is rewritten.
const fs = require('node:fs'), path = require('node:path');

const HOST = 'http://board.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const TIMES = {
  night: '2026-12-25T05:00:00Z',     // most games still open
  lastHour: '2026-12-27T17:20:00Z',  // six games kick off in 40 minutes
  kickoff: '2026-12-27T17:59:40Z',   // 20 seconds before they do
  playing: '2026-12-27T18:40:00Z',
  late: '2026-12-28T06:00:00Z',      // every Sunday game is over, Monday's are still open
};
const KEY = 'wcfl-week-16';
const week = require('../../weeks/16.json');
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab) || (() => { throw Error('No game for ' + ab) })();
const numberFor = ab => game(ab).h.ab == ab ? game(ab).cs : -game(ab).cs;

// A save from {team: units} or {team: [units, 'in']}. A pick that's in went in at its contest number, 45 minutes before kickoff.
function save(picks = {}) {
  const out = {};
  for (const [ab, x] of Object.entries(picks)) {
    const [units, isIn] = [].concat(x), g = game(ab);
    out['pick:' + g.id] = ab;
    out['more:' + g.id] = { side: ab, units, reason: units > 1 ? 'Better number than the market' : '', number: isIn ? numberFor(ab) : null, at: isIn ? Date.parse(g.t) - 45 * 60e3 : null };
  }
  return out;
}

// What each feed answers. A guard changes `feed` and lets time pass.
//   win: {away team: chance}   cover: a shift for every cover price   kalshi: a shift for Kalshi only   scores: {home team: [away, home, over?]}
//   lines: {home team: points the sportsbooks have moved}   hang: a feed, by part of its address, that never answers   asked: the feeds the page has called
//   down: true refuses every feed   text: put in front of every word the feeds send
const newFeed = o => ({ win: {}, cover: {}, kalshi: {}, scores: {}, lines: {}, hang: '', asked: new Set(), down: false, text: '', ...o });
const clamp = p => String(Math.min(.98, Math.max(.02, p)).toFixed(3));
function answer(feed, url, now) {
  const at = url.hostname;
  if (at == 'clob.polymarket.com') return Object.fromEntries(week.games.flatMap(g => {
    const m = week.markets[g.id], h = week.history[g.id];
    return [[m.w, clamp(feed.win[g.a.ab] ?? h.h.at(-1)[1] / 1000)], ...m.c.map(c => { const p = (h.c.find(r => r[0] == c[0])?.[1] ?? 500) / 1000 + (feed.cover[g.h.ab] || 0); return [c[1], clamp(c[2] ? p : 1 - p)] })];
  }));
  if (at.includes('kalshi-relay')) return { t: new Date(now).toISOString(), m: Object.fromEntries(week.games.flatMap(g => {
    const k = week.markets[g.id].k, q = week.kalshi[g.id]; if (!k || !q) return [];
    return [[k.w, q[0]], ...k.c.map((c, i) => [c[1], q[i + 1] == null ? null : +clamp(q[i + 1] + (feed.kalshi[g.h.ab] || 0) * (c[2] ? 1 : -1))])];
  })) };
  if (at == 'gamma-api.polymarket.com') return { events: week.games.filter(g => feed.scores[g.h.ab] && url.searchParams.getAll('slug').includes(week.markets[g.id].s)).map(g => {
    const [a, h, over] = feed.scores[g.h.ab]; return { slug: week.markets[g.id].s, score: `${a}-${h}`, live: !over, ended: !!over, period: over ? 'FT' : 'Q2', elapsed: over ? '' : '08:12' };
  }) };
  if (at == 'api.actionnetwork.com') return { games: week.games.filter(g => g.lg == (url.pathname.includes('ncaaf') ? 'CFB' : 'NFL')).map(g => ({ home_team_id: week.bookTeams[g.h.ab], start_time: g.t,
    markets: Object.fromEntries([68, 69, 71, 75, 79, 123].map(b => [b, { event: { spread: [{ side: 'home', value: g.mk + (feed.lines[g.h.ab] || 0), odds: -110 }, { side: 'away', value: -g.mk - (feed.lines[g.h.ab] || 0), odds: -110 }] } }])) })) };
  if (at == 'site.api.espn.com' && url.pathname.endsWith('news')) return { articles: week.games.filter(g => g.lg == 'NFL').map((g, i) => ({ id: i + 1, type: 'HeadlineNews', published: new Date(now - 36e5).toISOString(),
    headline: `${feed.text}${g.a.nm} rule out a starter`, links: { web: { href: 'https://www.espn.com/nfl/story/_/id/' + (i + 1) } }, categories: [{ type: 'team', teamId: i + 1, team: { abbreviation: g.a.ab } }] })) };
  return null;
}
const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

// A board in its own browser profile. `root` is the folder it's served from, and `swap` changes a file as it's served.
async function open(browser, { root = path.join(__dirname, '../..'), time = TIMES.night, picks = {}, saved, feed = newFeed(), width = 1280, height = 800, phone = false, init, swap, link = '', ...context } = {}) {
  const profile = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...(phone && { isMobile: true, hasTouch: true }), ...context });
  const errors = [];
  let page, asking = 0;
  await profile.route('**/*', async route => {
    asking++;
    try {
      const req = route.request(), url = new URL(req.url());
      if (url.origin == HOST) {
        const name = url.pathname.slice(1) || 'index.html', file = path.join(root, name);
        if (!fs.existsSync(file)) return await route.fulfill({ status: 404 });
        const body = fs.readFileSync(file);
        return await route.fulfill({ body: swap && /\.(html|js|json)$/.test(name) ? swap(name, body.toString()) : body, contentType: TYPES[path.extname(name)] });
      }
      feed.asked.add(url.hostname);
      if (feed.down) return await route.abort();
      if (feed.hang && url.hostname.includes(feed.hang)) return;
      if (req.method() == 'OPTIONS') return await route.fulfill({ status: 204, headers: OPEN });
      const json = answer(feed, url, await page.evaluate(() => Date.now()));
      return await (json ? route.fulfill({ json, headers: OPEN }) : route.abort());
    } catch { await route.abort().catch(() => {}) } // the page closed while a feed was being asked
    finally { asking-- }
  });
  await profile.addInitScript(([k, v]) => { try { localStorage.getItem(k) || localStorage.setItem(k, v) } catch {} }, [KEY, JSON.stringify(saved ?? save(picks))]);
  // A browser on the real, secure site has a clipboard. This test address doesn't.
  await profile.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }));
  if (init) await profile.addInitScript(init);
  async function tab() {
    page = await profile.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({ time: new Date(time) });
    await page.goto(HOST + '/' + link);
    return board(page);
  }
  function board(page) {
    const b = {
      page, feed, errors, close: () => profile.close(), tab,
      // Wait until the board has drawn and its feeds have answered.
      async ready() { await page.waitForFunction(() => document.querySelector('#nav button') && document.querySelector('#list')?.children.length); for (let i = 0; i < 80 && (asking || !i); i++) await page.waitForTimeout(25); await page.waitForTimeout(25) },
      // Let the clock run, the way it does when you leave the page open.
      async pass(ms) { await page.clock.runFor(ms); await page.waitForTimeout(80) },
      picks: () => page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k) || '{}'), out = {}; for (const [key, v] of Object.entries(d)) { const [kind, id] = key.split(':'); if (kind == 'pick') out[id] = { side: v, ...(d['more:' + id]?.side == v ? d['more:' + id] : {}) } } return out }, KEY),
      raw: () => page.evaluate(k => localStorage.getItem(k), KEY),
      async restore(raw) { await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]); await page.reload(); await b.ready() },
      // Every view there is: each button in the top bar, then each filter under it.
      async views() {
        const out = [], names = q => page.locator(q).evaluateAll(L => L.map(e => (e.firstChild?.textContent || '').trim()));
        for (const place of await names('#nav button')) {
          await b.view([place]);
          const subs = await names('#sub button').catch(() => []);
          if (subs.length) for (const s of subs) out.push([place, s]); else out.push([place]);
          if (await page.locator('#list [data-f=review]').count()) out.push([place, 'Review']); // a button at the foot of My picks
        }
        return out;
      },
      async view([place, sub]) {
        const press = async (q, name) => { const L = page.locator(q), names = await L.evaluateAll(L => L.map(e => (e.firstChild?.textContent || '').trim())), i = names.indexOf(name); if (i >= 0) await L.nth(i).evaluate(e => e.click()) };
        await press('#nav button', place); if (sub == 'Review' && await page.locator('#list [data-f=review]').count()) { await page.locator('#list [data-f=review]').evaluate(e => e.click()); await b.pass(900) } else if (sub) await press('#sub button', sub);
        await page.waitForTimeout(20);
      },
      // Open every game, pick and panel on the view, up to `most` of each.
      async unfold(most = 99) {
        await page.evaluate(most => { for (let i = 0; i < most; i++) { const r = document.querySelector('#list .row[aria-expanded=false]'); if (!r) break; r.click() } for (let i = 0; i < most; i++) { const p = document.querySelector('#list [data-x=edit][aria-expanded=false]'); if (!p) break; p.click() } document.querySelectorAll('details').forEach(d => d.open = true) }, most);
      },
      text: q => page.evaluate(q => [...document.querySelectorAll(q)].map(e => e.innerText).join('\n'), q),
    };
    return b;
  }
  const b = await tab();
  await b.ready();
  return b;
}

module.exports = { open, save, newFeed, game, numberFor, week, TIMES, KEY };
