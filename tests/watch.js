// Watch, in a real browser with made-up feeds: what counts as news, what counts as a move, and what it says when a feed is down.
// Run: node tests/watch.js            add a folder to save screenshots there
const { chromium } = require('playwright');
const { HOST, serve, go } = require('./serve.js');
const week = require('../weeks/16.json');

const shots = process.argv[2], NOW = Date.parse('2026-12-25T15:30:00Z');
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab), id = ab => game(ab).id;
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

const ago = h => new Date(NOW - h * 36e5).toISOString();
const story = (n, headline, teams, o = {}) => ({ id: n, type: 'HeadlineNews', published: ago(1), headline, links: { web: { href: `http://www.espn.com/nfl/story/_/id/${n}` } },
  categories: teams.flatMap(([teamId, abbreviation]) => Array(2).fill({ type: 'team', teamId, team: { abbreviation } })), ...o });
const CAR = [29, 'CAR'], PIT = [23, 'PIT'], KC = [12, 'KC'], DET = [8, 'DET'], UNC = [153, 'UNC'];
const NFL = [
  story(1, 'Panthers lose left tackle for Sunday', [CAR]), story(2, 'Steelers turn to rookie as Panthers visit', [CAR, PIT], { type: 'Preview', published: ago(20) }),
  story(3, 'Week 16 picks for every game', [CAR, PIT, KC, DET]), story(4, 'Fantasy: start your Panthers', [CAR]), story(5, 'Panthers highlights', [CAR], { type: 'Media' }),
  story(6, 'Old Panthers story', [CAR], { published: ago(120) }), story(7, 'Lions star hopes to play', [DET], { published: ago(2) }),
  story(8, '<img src=x onerror=window.hit=1> Chiefs', [KC], { published: ago(3) }), story(9, 'Chiefs link goes elsewhere', [KC], { links: { web: { href: 'javascript:alert(1)' } } }),
];
const hurt = (n, name, status, h, type) => ({ status, date: ago(h), athlete: { id: n, displayName: name, position: { abbreviation: 'TE' }, links: [{ href: `https://www.espn.com/nfl/player/_/id/${n}` }] }, details: { type } });
const summary = { header: { competitions: [{ competitors: [{ team: { id: '29', abbreviation: 'CAR' } }, { team: { id: '23', abbreviation: 'PIT' } }] }] },
  injuries: [{ team: { abbreviation: 'PIT' }, injuries: [hurt(41, 'Pat Example', 'Questionable', 18, 'Knee'), hurt(42, 'Long Gone', 'Injured Reserve', 300, 'Hand')] }] };

(async () => {
  const browser = await chromium.launch();
  // feeds.home maps a home team to its line, and feeds.win an away team to its win chance. Change them and pass a minute to move the board.
  async function board({ width = 1280, now = NOW, feeds = {}, dark, seen, save } = {}) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: shots ? 2 : 1 });
    await serve(context);
    const asked = [], reply = (route, json) => route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json });
    const clock = { now };
    if (!feeds.down) {
      await context.route('https://site.api.espn.com/**', route => { const u = new URL(route.request().url()); asked.push(u.pathname.split('football/')[1] + u.search); if (feeds.newsDown) return route.abort();
        if (u.pathname.endsWith('summary')) return reply(route, u.searchParams.get('event') == id('CAR') ? summary : {});
        return reply(route, { articles: u.pathname.includes('college') ? [story(20, 'Tar Heels quarterback is a game-time call', [UNC])] : NFL }) });
      await context.route('https://clob.polymarket.com/**', route => { if (route.request().method() == 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        return reply(route, Object.fromEntries(week.games.flatMap(g => { const m = week.markets[g.id], h = week.history[g.id]; return [[m.w, String(feeds.win?.[g.a.ab] ?? h.h.at(-1)[1] / 1000)], ...m.c.map((c, i) => { const p = (h.c.find(r => r[0] == c[0])?.[1] ?? 500) / 1000; return [c[1], String(c[2] ? p : 1 - p)] })] }))) });
      await context.route('https://data-api.polymarket.com/**', route => { const g = week.games.find(g => week.markets[g.id].w == new URL(route.request().url()).searchParams.get('token_id'));
        return reply(route, { data: Array.from({ length: 168 }, (_, i) => ({ timestamp: (NOW - (167 - i) * 36e5) / 1000, price: g.a.ab == 'CAR' && i > 150 ? .65 : .6 })) }) });
      await context.route('https://api.actionnetwork.com/**', route => { const lg = route.request().url().includes('ncaaf') ? 'CFB' : 'NFL';
        return reply(route, { games: week.games.filter(g => g.lg == lg).map(g => ({ home_team_id: week.bookTeams[g.h.ab], start_time: g.t, markets: Object.fromEntries([68, 69, 71, 75, 79, 123].map(b => { const n = feeds.home?.[g.h.ab] ?? g.mk; return [b, { event: { spread: [{ side: 'home', value: n, odds: -110 }, { side: 'away', value: -n, odds: -110 }] } }] })) })) }) });
    }
    await context.addInitScript(([seen, save]) => { if (localStorage.getItem('set')) return; localStorage.setItem('set', 1); if (seen) localStorage.setItem('wcfl-watch-16', seen); if (save) localStorage.setItem('wcfl-week-16', save) }, [seen && (typeof seen == 'string' ? seen : JSON.stringify(seen)), save && JSON.stringify(save)]);
    const page = await context.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date(clock.now) });
    const ready = () => page.waitForFunction(() => WEEK && !polling && !News.busy);
    const open = async (link = '') => { await page.goto(HOST + '/' + link); await ready(); if (!link) await go(page, 'watch') };
    await open();
    return { page, asked, feeds, open, ready, pass: async ms => { await page.clock.runFor(ms); await ready() }, text: async q => (await page.locator(q).allInnerTexts()).join(' | ').replace(/\s+/g, ' '), close: () => context.close() };
  }
  const row = ab => `[data-d=w${id(ab)}]`;

  await Promise.all([
    (async () => {
      const b = await board({ feeds: { home: { PIT: 3.5, KC: 3 } }, save: { ['pick:' + id('CAR')]: 'CAR', ['pick:' + id('KC')]: 'KC', ['pick:' + id('UNC')]: 'UNC' } }), news = await b.text('.nws');
      ok('a story about one or two teams is news', /Panthers lose left tackle/.test(news) && /Steelers turn to rookie/.test(news) && /Tar Heels quarterback/.test(news), news);
      ok('roundups, fantasy, videos and old stories are not', !/every game|Fantasy|highlights|Old Panthers/.test(news.replace('Every game', '')), news);
      ok('an injury says who, where and how bad', /PIT Pat Example, TE: questionable \(knee\)/.test(news), news);
      ok('an old trip to injured reserve is not news', !/Long Gone/.test(news), news);
      ok('a headline cannot run code', !await b.page.evaluate(() => window.hit) && /<img src=x/.test(news), news);
      ok('links only go to ESPN, over https', await b.page.$$eval('#list .nws a', L => L.length > 3 && L.every(a => /^https:\/\/www\.espn\.com\//.test(a.href) && a.rel.includes('noopener'))) && !/goes elsewhere/.test(news));
      ok('other games stay out until you ask', !/Lions star/.test(news));
      await b.page.click('[data-news=all]'); ok('and show when you do', /Lions star/.test(await b.text('.nws')));
      const r = await b.text(row('CAR'));
      ok('a row has your number, the market and the move', /Panthers .*Sun 1 PM −2\.5/.test(r) && /−3\.5 Market/.test(r) && /Line moved half a point your way from −3 /.test(r), r);
      ok('and the last day on Polymarket', /to win (flat|up [\d.]+|down [\d.]+) in 24h/.test(r), r);
      ok('the first visit counts from the saved lines', /Moved since Thu 5:29 PM ET/.test(await b.text('.chg')) && /Panthers market −3 to −3\.5 your way/.test(await b.text('.chg')), await b.text('.chg'));
      ok('the hourly history runs up to now', await b.page.evaluate(i => pmTime(M.g[i].h.at(-1)[0]).getTime(), id('CAR')) == NOW);
      const n = b.asked.length; await b.pass(6e4); ok('feeds are not asked again within a minute', b.asked.length == n, b.asked.slice(n));
      await b.page.clock.fastForward(3e5); await b.page.waitForTimeout(400); await b.ready(); ok('stories are asked for again after five', b.asked.length == n + 2, b.asked.slice(n));
      await b.page.click(`${row('CAR')} .jp`); ok('a row opens its game, with its news', /Pat Example/.test(await b.text(`#g${id('CAR')} .in1`)));
      await b.close();
    })(),
    (async () => {
      const b = await board({ feeds: { home: { PIT: 3 }, win: { SF: .4 } } });
      ok('nothing moved says so', /Nothing has moved/.test(await b.text('.chg')), await b.text('.chg'));
      await b.pass(36e5); ok('watching for an hour keeps the same starting point', /since Thu 5:29 PM/.test(await b.text('.chg')), await b.text('.chg'));
      await b.page.evaluate(() => { const x = JSON.parse(localStorage.getItem('wcfl-watch-16')); x.last.at -= 72e5; localStorage.setItem('wcfl-watch-16', JSON.stringify(x)) });
      b.feeds.home.PIT = 2; b.feeds.win.SF = .45; await b.open();
      const t = await b.text('.chg');
      ok('coming back counts from when you left', /since Fri 9:3\d AM/.test(t), t);
      ok('a line that went against a lean says so', /Panthers market −3 to −2 away from the board's lean/.test(t), t);
      ok('and so does its row', /Line moved 1 point away from the board's lean from /.test(await b.text(row('CAR'))), await b.text(row('CAR')));
      await b.page.evaluate(id => pi.state.change(d => { d['pick:' + id] = 'CAR' }), id('CAR'));
      ok('a line that went against your pick says so', /Panthers market −3 to −2 against you/.test(await b.text('.chg')), await b.text('.chg'));
      ok('so does a win chance', /Chiefs 60\.0% to 55\.0% to win away from the board's lean/.test(t), t);
      await b.close();
    })(),
    (async () => {
      const b = await board({ feeds: { down: true } }), t = await b.text('#list');
      ok('with every feed down it says so and keeps the saved prices', /ESPN isn't answering/.test(t) && /Waiting for live prices/.test(t) && /Panthers .*Sun 1 PM −2\.5/.test(t) && !/No news|NaN|undefined/.test(t), t.slice(0, 600));
      const cells = await b.page.locator(`${row('CAR')} .wc small, ${row('CAR')} .ww small`).allInnerTexts();
      ok('and every one of those prices says when it is from', cells.length == 5 && cells.every(x => /(Wed|Thu|Sun) \d+:\d\d/.test(x)), cells);
      await b.close();
      const back = await board(); ok('a live price has no time', !/\d:\d\d/.test((await back.page.locator(`${row('CAR')} .wc p`).allInnerTexts()).slice(0, 3).join())); await back.close();
      const c = await board({ seen: '{"base":7,"last":{"at":"x"}}' }); ok('a damaged save is ignored', /since Thu 5:29 PM/.test(await c.text('.chg')), await c.text('.chg')); await c.close();
      const d = await board({ now: Date.parse('2026-12-30T01:00:00Z') }); await go(d.page, 'watch'); ok('after the last kickoff it says so', /Every game has kicked off/.test(await d.text('#list')), await d.text('#list')); await d.close();
      const e = await board({ save: { ['pick:' + id('CAR')]: 'PIT' } }); ok('your own pick beats the lean', /Steelers .*Sun 1 PM \+2\.5/.test(await e.text(row('CAR'))), await e.text(row('CAR'))); await e.close();
    })(),
    (async () => {
      for (const width of [320, 390, 1000, 1280]) for (const dark of width == 390 || width == 1280 ? [false, true] : [false]) {
        const b = await board({ width, dark, feeds: { home: { PIT: 3.5, KC: 2.5, UNC: -7.5, DET: -7 }, win: { TB: .42 } }, seen: { base: null, last: { at: NOW - 72e5, g: Object.fromEntries(week.games.map(g => [g.id, [g.mk, week.history[g.id].h.at(-1)[1] / 1000]])) } } });
        ok(`nothing runs off the side at ${width}`, await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (shots) await b.page.screenshot({ path: `${shots}/watch-${width}${dark ? '-dark' : ''}.png`, clip: { x: 0, y: 0, width, height: width < 900 ? 3400 : 1300 }, fullPage: true });
        await b.close();
      }
    })(),
  ]);
  await browser.close();
  console.log(failed ? `${failed} failed` : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
