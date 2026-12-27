// Opens the board for a test at a chosen moment, with made-up feeds and saved picks. plan.js and flows.js both use it.
const { HOST, serve, go, settle } = require('./serve.js');
const week = require('../weeks/16.json');

const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab), id = ab => game(ab).id;
const number = ab => ab == game(ab).h.ab ? game(ab).cs : -game(ab).cs;

// Thursday before the first game, Sunday an hour before the 1 PM games, and the night after the last one.
const THURSDAY = '2026-12-24T19:00:00Z', SUNDAY = '2026-12-27T17:00:00Z', PLAYING = '2026-12-27T19:20:00Z', OVER = '2026-12-29T06:30:00Z';
const entry = (ab, units, reason = '', n = number(ab)) => ({ ['pick:' + id(ab)]: ab, ['more:' + id(ab)]: { side: ab, units, reason, number: n, at: 1 } });
const pick = (ab, units, reason = '') => ({ ['pick:' + id(ab)]: ab, ['more:' + id(ab)]: { side: ab, units, reason, number: null, at: null } });
const final = (ab, away, home) => ({ ['final:' + id(ab)]: [away, home] });
const kickoff = (ab, chance) => { const home = ab == game(ab).h.ab; return { ['kick:' + id(ab)]: { number: home ? number(ab) : -number(ab), home: home ? chance : 1 - chance, at: Date.parse(game(ab).t) - 30000 } } };
const line = ab => `[data-d=s${id(ab)}]`;

// Opens the board. `feeds.home` moves a home team's market line, `feeds.scores` is [away, home, period, clock] by away team, and `feeds.down` cuts everything.
async function open(browser, { now, save = {}, feeds = {}, files = {}, width = 390, link = '', view, scale = 1 }) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: scale });
  await serve(context, files);
  const head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const feed = (url, make) => context.route(url, route => feeds.down ? route.abort() : route.request().method() == 'OPTIONS' ? route.fulfill({ status: 204, headers: head }) : route.fulfill({ headers: head, json: make(new URL(route.request().url())) }));
  await feed('https://clob.polymarket.com/**', () => Object.fromEntries(week.games.flatMap(g => {
    const m = week.markets[g.id], h = week.history[g.id];
    return [[m.w, String(h.h.at(-1)[1] / 1000)], ...m.c.map(([spread, token, home]) => { const p = (h.c.find(r => r[0] == spread)?.[1] ?? 500) / 1000; return [token, String(home ? p : 1 - p)] })];
  })));
  await feed('https://gamma-api.polymarket.com/**', url => ({ events: url.searchParams.getAll('slug').flatMap(slug => {
    const g = week.games.find(g => week.markets[g.id].s == slug), s = g && feeds.scores?.[g.a.ab];
    return s ? [{ slug, score: `${s[0]}-${s[1]}`, period: s[2] || 'FT', elapsed: s[3] || '', live: !!s[2], ended: !s[2] }] : [];
  }) }));
  await feed('https://api.actionnetwork.com/**', url => ({ games: week.games.filter(g => week.bookTeams[g.h.ab] && (g.lg == 'NFL') == url.pathname.endsWith('/nfl')).map(g => {
    const n = feeds.home?.[g.h.ab] ?? g.mk, side = (side, value) => ({ side, value, odds: -110 });
    return { home_team_id: week.bookTeams[g.h.ab], start_time: g.t, markets: Object.fromEntries([68, 69, 71, 75, 79, 123].map(b => [b, { event: { spread: [side('home', n), side('away', -n)] } }])) };
  }) }));
  await context.addInitScript(s => { if (!localStorage.getItem('set')) { localStorage.setItem('set', 1); localStorage.setItem('wcfl-week-16', s) } Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }) }, JSON.stringify(save));
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date(now) });
  const ready = () => page.waitForFunction(() => WEEK && !polling && !News.busy);
  const b = {
    page, feeds, errors,
    load: async (link = '') => { await page.goto(HOST + '/' + link); await ready() },
    pass: async ms => { await page.clock.runFor(ms); await ready() },
    tap: async q => { await settle(page); await page.locator(q).first().click() },
    text: async (q = '#list') => (await page.locator(q).allInnerTexts()).join(' ').replace(/\s+/g, ' '),
    go: view => go(page, view),
    saved: () => page.evaluate(() => JSON.parse(localStorage.getItem('wcfl-week-16'))),
    // Whether something is on the screen without scrolling to it.
    inView: q => page.locator(q).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 }),
    close: () => context.close(),
  };
  await b.load(link);
  if (view) await b.go(view);
  return b;
}

const week17 = () => {
  const g = { ...game('CAR'), id: '17-CAR', t: '2027-01-03T18:00Z' }, one = o => ({ '17-CAR': o[id('CAR')] });
  return { 'weeks/index.json': '{"weeks":["16","17"]}', 'weeks/17.json': JSON.stringify({ ...week, title: 'Week 17', games: [g], history: one(week.history), markets: one(week.markets), kalshi: {} }) };
};

module.exports = { HOST, Moments: { THURSDAY, SUNDAY, PLAYING, OVER }, week, game, id, number, entry, pick, final, kickoff, line, open, week17 };
