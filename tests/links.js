// The five places and their links, in a real browser: what the board opens on, Back, refresh, game links, and the order while you touch it.
// Run: node tests/links.js            add a folder to save screenshots there
const { chromium } = require('playwright');
const { HOST, serve, go } = require('./serve.js');
const week = require('../weeks/16.json');

const shots = process.argv[2];
const id = Object.fromEntries(week.games.flatMap(g => [[g.a.ab, g.id], [g.h.ab, g.id]]));
const slugOf = Object.fromEntries(week.games.map(g => [week.markets[g.id].s, g]));
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
const pick = (...teams) => Object.fromEntries(teams.map(t => ['pick:' + id[t], t]));
const entry = (team, number) => ({ ...pick(team), ['more:' + id[team]]: { side: team, units: 1, reason: '', number, at: 1 } });

const weeks = { 'weeks/index.json': JSON.stringify({ weeks: ['16', '17'] }), 'weeks/17.json': JSON.stringify({ ...week, title: 'Week 17', games: week.games.filter(g => g.a.ab == 'SF') }) };

(async () => {
  const browser = await chromium.launch();
  // `scores` maps an away team to [score, period, clock], or to [score] for a final. Change it and pass ten seconds to update the board.
  async function board({ now = '2026-12-25T05:00:00Z', save = {}, scores = {}, width = 390, files, link = '', touch } = {}) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', hasTouch: !!touch });
    await serve(context, files);
    await context.route('https://gamma-api.polymarket.com/**', route => route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { events: new URL(route.request().url()).searchParams.getAll('slug').flatMap(slug => {
        const s = scores[slugOf[slug].a.ab];
        return s ? [{ slug, score: s[0], period: s[1] || 'FT', elapsed: s[2] || '', live: !!s[1], ended: !s[1] }] : [];
      }) },
    }));
    await context.addInitScript(s => localStorage.getItem('wcfl-week-16') || localStorage.setItem('wcfl-week-16', s), JSON.stringify(save));
    await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }));
    const page = await context.newPage();
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date(now) });
    const ready = () => page.waitForFunction(() => WEEK && !polling);
    await page.goto(HOST + '/' + link); await ready();
    return { page, ready, close: () => context.close(), view: () => page.evaluate(() => f), hash: () => page.evaluate(() => location.search + location.hash),
      pass: async ms => { await page.clock.runFor(ms); await ready() } };
  }
  const check = async (name, options, want) => { const b = await board(options), got = await b.view(); ok(name, got == want, got); await b.close() };

  await Promise.all([
    check('nothing picked opens on Watch', { now: '2026-12-27T19:20:00Z' }, 'watch'),
    check('picks that have not started open on Watch', { save: pick('KC') }, 'watch'),
    check('Thursday night with your game on opens on Live', { now: '2026-12-25T02:00:00Z', save: pick('PHI'), scores: { HOU: ['10-7', 'Q2', '5:00'] } }, 'live'),
    check('Thursday night with someone else\'s game on opens on Watch', { now: '2026-12-25T02:00:00Z', save: pick('KC'), scores: { HOU: ['10-7', 'Q2', '5:00'] } }, 'watch'),
    check('between your early and late games opens on Live', { now: '2026-12-27T21:15:00Z', save: pick('CAR', 'KC'), scores: { CAR: ['20-10'] } }, 'live'),
    check('after your last final opens on Review', { now: '2026-12-28T01:10:00Z', save: pick('CAR', 'KC'), scores: { CAR: ['20-10'], SF: ['20-10'] } }, 'review'),
    check('the day after opens on Review even with the scores down', { now: '2026-12-30T01:00:00Z', save: pick('CAR') }, 'review'),
  ]);

  for (const width of [320, 360, 390, 1280]) {
    const b = await board({ width, save: { ...pick('KC'), ...entry('CAR', -2.5) }, now: '2026-12-27T19:20:00Z', scores: { CAR: ['10-7', 'Q2', '1:10'] } });
    await b.page.evaluate(() => document.fonts.ready); // the stand-in font is wider
    const fits = await b.page.evaluate(() => [...document.querySelectorAll('#nav button')].every(e => e.getBoundingClientRect().right <= innerWidth) && document.querySelectorAll('#nav button').length == 5);
    ok(`the five places fit at ${width}`, fits);
    if (width >= 360) for (const v of ['watch', 'best', 'all', 'nfl', 'cfb', 'pm', 'how', 'card', 'live', 'review']) {
      await go(b.page, v);
      const got = await b.view(), wide = await b.page.evaluate(() => [...document.querySelectorAll('#sub button')].some(e => e.getBoundingClientRect().right > innerWidth) || document.documentElement.scrollWidth > innerWidth);
      ok(`${v} can be reached and fits at ${width}`, got == v && !wide, { got, wide });
      if (shots && ['watch', 'all', 'live', 'card'].includes(v)) await b.page.screenshot({ path: `${shots}/${v}-${width}.png` });
    }
    await b.close();
  }

  { // The private link from sync.js wins over the place that fits the moment, and its key never gets back into the address.
    const b = await board({ link: '#sync=' + 'k'.repeat(40), now: '2026-12-27T19:20:00Z', save: pick('CAR'), scores: { CAR: ['10-7', 'Q2', '1:10'] } });
    ok('a private link opens on Review', await b.view() == 'review', await b.view());
    await go(b.page, 'nfl'); await b.page.goBack(); await b.ready();
    ok('and its key is gone from the address, Back included', !/sync/.test(b.page.url()), b.page.url());
    await b.close();
  }
  { // Back, refresh, and a place you chose staying chosen.
    const b = await board({ now: '2026-12-27T19:20:00Z', save: pick('CAR'), scores: { CAR: ['10-7', 'Q2', '1:10'] } }), { page } = b;
    await go(page, 'nfl'); ok('the address follows you', await b.hash() == '#find/nfl', await b.hash());
    await b.pass(20000); ok('a place you chose stays chosen', await b.view() == 'nfl', await b.view());
    await page.locator(`[data-open="${id.KC}"]`).click(); ok('and names the game you open', await b.hash() == '?week=16#find/nfl/SF-KC', await b.hash());
    await page.evaluate(() => scrollBy(0, 200)); await page.clock.runFor(300);
    const y = await page.evaluate(() => scrollY);
    await page.reload(); await b.ready();
    const back = await page.evaluate(() => scrollY);
    ok('a refresh stays put, with the game still open', await b.view() == 'nfl' && await page.locator(`#g${id.KC} .body`).count() == 1 && Math.abs(back - y) < 3, [y, back]);
    await page.locator(`[data-open="${id.KC}"]`).click(); ok('closing it drops it from the address', await b.hash() == '#find/nfl', await b.hash());
    await go(page, 'review'); await page.goBack(); await b.ready(); ok('Back returns to where you were', await b.view() == 'nfl' && await b.hash() == '#find/nfl', await b.hash());
    await page.goBack(); await b.ready(); ok('Back again goes through Find', await b.view() == 'best', await b.view());
    await page.goBack(); await b.ready(); ok('and then to what the board opened on', await b.view() == 'live', await b.view());
    await page.goForward(); await b.ready(); ok('Forward works too', await b.view() == 'best', await b.view());
    await b.close();
  }
  { // Game links.
    const open = async (link, files) => { const b = await board({ link, files }); const got = { view: await b.view(), body: await b.page.locator('.body').count(), title: await b.page.title(), top: await b.page.evaluate(() => document.querySelector('.body')?.closest('article').getBoundingClientRect().top) }; await b.close(); return got };
    let g = await open('?week=16#find/all/SF-KC');
    ok('a game link opens that game', g.view == 'all' && g.body == 1 && g.top > 0 && g.top < 200, g);
    g = await open('?week=16#live/SF-KC'); ok('a link to a game that is not in that place still opens it', g.view == 'all' && g.body == 1, g);
    g = await open('?week=16#find/all/CAR-PIT', weeks); ok("last week's game opens in last week", g.title == 'WCFL Week 16 board' && g.body == 1, g);
    g = await open('#find/all/CAR-PIT', weeks); ok('a game that is not this week opens the usual start', g.view == 'watch' && g.body == 0, g);
    for (const link of ['#nope', '#find/nope', '#find/all/XX-YY', '#card/nfl', '#%E0%A4%A']) { g = await open(link); ok(`an unknown link opens the usual start: ${link}`, g.view == 'watch' && !g.body, g) }
    const b = await board();
    await go(b.page, 'card'); await b.page.locator('.unit').first().click(); await b.page.locator('[data-copy]').first().click();
    const text = await b.page.evaluate(() => window.copied);
    ok('Copy link copies the game, and no picks', /^http:\/\/board\.test\/\?week=16#find\/all\/[A-Z]+-[A-Z]+$/.test(text), text);
    await b.close();
  }
  { // Danger order, and holding still under a finger.
    const scores = { CAR: ['30-7', 'Q3', '5:00'], TB: ['10-7', 'Q1', '2:00'], NE: ['14-10', 'Q4', '2:15'], CLE: ['3-6', 'Q2', '0:41'] };
    const b = await board({ now: '2026-12-27T19:20:00Z', touch: true, scores, save: { ...entry('CAR', -2.5), ...entry('ATL', 3.5), ...entry('NE', -3.5), ...entry('CLE', 9.5), ...pick('LAC') } }), { page } = b;
    const yours = () => page.evaluate(() => { const l = []; for (let a = [...document.querySelectorAll('#list h2')].find(h => h.innerText == 'Your live picks')?.nextElementSibling; a?.matches('article'); a = a.nextElementSibling) l.push(a.id.slice(1)); return l }).then(l => l.map(i => week.games.find(g => g.id == i).a.ab).join());
    ok('closest to flipping first, and the fourth quarter first at the same margin', await yours() == 'NE,TB,CLE,CAR', await yours());
    ok('a pick that never went in is not one of yours', !(await yours()).includes('LAC'));
    scores.CAR = ['10-8', 'Q4', '1:00'];
    await page.evaluate(() => document.querySelector('#list article').dispatchEvent(new Event('touchstart', { bubbles: true })));
    await b.pass(20000); ok('the order holds while you touch the list', await yours() == 'NE,TB,CLE,CAR', await yours());
    await page.evaluate(() => document.querySelector('#list article').dispatchEvent(new Event('touchend', { bubbles: true })));
    await b.pass(1000); ok('and catches up after', await yours() == 'CAR,NE,TB,CLE', await yours());
    await b.close();
  }
  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
