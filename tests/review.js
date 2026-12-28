// Kickoff prices and the Review page, with made-up prices, scores and entries.
// Run: node tests/review.js            add a folder to save screenshots there
const Rules = require('../rules.js');
const { chromium } = require('playwright');
const { HOST, serve, go, settle } = require('./serve.js');
const week = require('../weeks/16.json');

const shots = process.argv[2];
const id = Object.fromEntries(week.games.flatMap(g => [[g.a.ab, g.id], [g.h.ab, g.id]]));
const game = Object.fromEntries(week.games.map(g => [g.id, g]));
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

// `home` is Polymarket's chance that the home side covers, whatever the number. Scores are away first.
const feeds = { home: .55, up: true, scores: {} };
async function board(browser, now, save, width = 1280, scheme = 'light', files = {}, save17) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', colorScheme: scheme });
  await serve(context, files);
  const json = body => ({ json: body, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
  await context.route('https://clob.polymarket.com/**', route => {
    if (!feeds.up) return route.abort();
    const price = {};
    for (const m of Object.values(week.markets)) { price[m.w] = .5; for (const [, token, home] of m.c) price[token] = home ? feeds.home : 1 - feeds.home }
    return route.fulfill(json(Object.fromEntries((route.request().postDataJSON() || []).map(q => [q.token_id, String(price[q.token_id])]))));
  });
  await context.route('https://gamma-api.polymarket.com/**', route => route.fulfill(json({
    events: new URL(route.request().url()).searchParams.getAll('slug').flatMap(slug => {
      const i = Object.keys(week.markets).find(i => week.markets[i].s == slug), score = i && feeds.scores[game[i].a.ab];
      return score ? [{ slug, score, period: 'FT', elapsed: '', live: false, ended: true }] : [];
    }),
  })));
  if (save) await context.addInitScript(s => localStorage.getItem('wcfl-week-16') || localStorage.setItem('wcfl-week-16', s), JSON.stringify(save));
  if (save17) await context.addInitScript(s => localStorage.getItem('wcfl-week-17') || localStorage.setItem('wcfl-week-17', s), JSON.stringify(save17));
  const page = await context.newPage();
  page.on('pageerror', e => ok('no page error', false, e.message));
  await page.clock.install({ time: new Date(now) });
  const open = async () => { await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling) };
  await open();
  return { page, open, pass: async ms => { await page.clock.runFor(ms); await page.waitForFunction(() => !polling) },
    saved: () => page.evaluate(() => JSON.parse(localStorage.getItem('wcfl-week-16'))) };
}
const entry = (team, number, units, reason = '') => ({ ['pick:' + id[team]]: team, ['more:' + id[team]]: { side: team, units, reason, number, at: 1 } });
const kick = (team, chance, number) => {
  const g = game[id[team]], home = team == g.h.ab;
  return { ['kick:' + g.id]: { number: home ? number : -number, home: home ? chance : +(1 - chance).toFixed(4), at: Date.parse(g.t) - 30000 } };
};
const numberOf = team => { const g = game[id[team]]; return team == g.h.ab ? g.cs : -g.cs };

(async () => {
  const browser = await chromium.launch();

  { // Panthers at Steelers kicks off at 1 PM Eastern, which is 18:00Z.
    const b = await board(browser, '2026-12-27T17:40:00Z', { ['pick:' + id.CAR]: 'CAR' }), k = async () => (await b.saved())['kick:' + id.CAR];
    ok('nothing is kept 20 minutes out', !await k(), await k());
    await b.pass(10 * 60e3);
    ok('a price is kept 10 minutes out', (await k())?.home == .55, await k());
    feeds.home = .6; await b.pass(9 * 60e3);
    ok('it follows the market until kickoff', (await k()).home == .6, await k());
    await b.pass(60e3); feeds.home = .9; await b.pass(60e3);
    const kept = await k();
    ok('it stops at kickoff', kept.home == .6 && kept.at < Date.parse('2026-12-27T18:00:00Z'), kept);
    await b.open(); await b.pass(60e3);
    ok('a refresh after kickoff leaves it alone', JSON.stringify(await k()) == JSON.stringify(kept), await k());
    await go(b.page, 'nfl'); await b.page.click(`[data-open="${id.CAR}"]`);
    ok('and the game still shows it', /Panthers −?-?2.5 was 40.0% to cover at kickoff, seen at 12:5\d PM ET/.test(await b.page.innerText('#g' + id.CAR)), await b.page.innerText('#g' + id.CAR));
    feeds.home = .55; await b.page.context().close();
  }
  { // Open until two hours before, then again after kickoff.
    const b = await board(browser, '2026-12-27T16:00:00Z', { ['pick:' + id.CAR]: 'CAR' });
    await b.page.clock.setSystemTime(new Date('2026-12-27T18:05:00Z')); await b.open();
    ok('a board that was closed near kickoff has no price', !(await b.saved())['kick:' + id.CAR]);
    await go(b.page, 'nfl'); await b.page.click(`[data-open="${id.CAR}"]`);
    ok('and says so', /No kickoff price/.test(await b.page.innerText('#g' + id.CAR)));
    await b.page.context().close();
  }
  { // A frozen number is priced at that number, and only if the market has one.
    const b = await board(browser, '2026-12-27T17:55:00Z', { ...entry('CAR', -1.5, 1), ...entry('TB', 40.5, 1) }), s = await b.saved();
    ok('an entry is priced at its own number', s['kick:' + id.CAR]?.number == 1.5, s['kick:' + id.CAR]);
    ok('no market at that number means no price', !s['kick:' + id.TB], s['kick:' + id.TB]);
    await b.page.context().close();
  }
  {
    feeds.up = false;
    const b = await board(browser, '2026-12-27T17:55:00Z', { ['pick:' + id.CAR]: 'CAR' });
    ok('saved prices are never passed off as kickoff prices', !(await b.saved())['kick:' + id.CAR]);
    feeds.up = true; await b.page.context().close();
  }

  // A losing week with good numbers. Panthers win by 2, Falcons lose by 3, Jets win by 7, Titans lose by 14, Chiefs lose by 7, Cowboys lose by 20.
  feeds.scores = { CAR: '20-18', TB: '20-17', NE: '17-24', TEN: '14-28', SF: '27-20', JAX: '40-20' };
  const n = numberOf, late = '2026-12-29T06:30:00Z';
  const losing = {
    ...entry('CAR', n('CAR'), 3, 'Right side of the 3'), ...kick('CAR', .553, n('CAR')),
    ...entry('ATL', 3, 1), ...kick('ATL', .53, 3),
    ...entry('NYJ', n('NYJ'), 1, 'Too many points at home'), ...kick('NYJ', .53, n('NYJ')),
    ...entry('TEN', n('TEN'), 1), ...kick('TEN', .56, n('TEN')),
    ...entry('KC', n('KC'), 2, 'Number moved a full point my way'), ...kick('KC', .548, n('KC')),
    ...entry('DAL', n('DAL'), 1), ...kick('DAL', .47, n('DAL')),
  };
  for (const width of [390, 1280]) for (const scheme of ['light', 'dark']) {
    const { page, saved, open } = await board(browser, late, losing, width, scheme);
    await go(page, 'review');
    const text = await page.innerText('#list'), section = async s => page.locator(`[data-d=rvs-${s}]`).innerText();
    ok('the big number is how many were better than even', /^5 of 6/.test(await page.innerText('.big1')), text.slice(0, 200));
    ok('a losing week with good numbers says so', /You went 1-4-1 and won 1 unit\. Good numbers, bad bounces/.test(text), text.slice(0, 300));
    ok('the good losses are together, with reasons', /Panthers.*Titans.*Chiefs/s.test(await section('goodLost')) && /Right side of the 3/.test(await section('goodLost')), await section('goodLost'));
    ok('the push is on its own', /Falcons/.test(await section('push')));
    ok('it asks about the most surprising one', /Titans.*56\.0% at kickoff and missed by/.test(await page.innerText('.ask')), await page.innerText('.ask'));
    ok('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (shots) await page.screenshot({ path: `${shots}/review-${width}-${scheme}.png`, fullPage: true });
    if (scheme == 'light') {
      await page.locator('#ans').pressSequentially('Yes, same <b>number</b>');
      await page.clock.runFor(70000);
      ok('typing survives a price update', await page.inputValue('#ans') == 'Yes, same <b>number</b>' && await page.evaluate(() => document.activeElement.id == 'ans'));
      await open(); await go(page, 'review');
      ok('the answer is saved', await page.inputValue('#ans') == 'Yes, same <b>number</b>', await saved());
    }
    await page.context().close();
  }
  const says = async (name, now, save, want, not) => {
    const { page } = await board(browser, now, save);
    await go(page, 'review');
    const text = await page.innerText('#list');
    ok(name, want.test(text) && !not?.test(text), text);
    await page.context().close();
  };
  await says('no picks', late, {}, /No picks this week/);
  await says('no kickoff price means no second grade', late, entry('NYJ', n('NYJ'), 2), /2 units\s+won\. You went 1-0\. With no kickoff prices.*wasn't open near kickoff/s, /Lucky|Good number/);
  await says('games still to finish', '2026-12-27T20:00:00Z', { ...entry('NYJ', n('NYJ'), 1), ...kick('NYJ', .53, n('NYJ')), ...entry('KC', n('KC'), 1) }, /1 of 1.*1 pick is still to finish.*Still to finish/s);
  await says('nothing finished yet', '2026-12-27T15:00:00Z', entry('KC', n('KC'), 1), /Nothing has finished yet\. 1 pick is still to finish/);

  // The season, with every sum worked out by hand.
  // Week 16, you: 1-4-1 (you have the Raiders, not the Titans), 1 unit, 5 of 6 good. The board: Rebels, Gophers, Jets and Titans win, Tar Heels, Panthers and Chiefs lose, Falcons push: 4-3-1, 4 units.
  // Week 17 is two of the same games played again: you win Panthers -2.5 for 2 units with a good number and lose Chiefs +3.5 with a bad one. So does the board.
  const again = ['CAR', 'SF'].map(t => ({ ...game[id[t]], id: '17-' + t, t: '2027-01-03T18:00Z' })), both = o => Object.fromEntries(again.map(g => [g.id, o[id[g.a.ab]]]));
  const week17 = { ...week, title: 'Week 17', games: again, history: both(week.history), kalshi: {}, markets: Object.fromEntries(again.map(g => [g.id, { ...week.markets[id[g.a.ab]], s: g.id }])) };
  const files = { 'weeks/index.json': JSON.stringify({ weeks: ['16', '17'] }), 'weeks/17.json': JSON.stringify(week17) };
  const SUMS = [
    'You | 2-5-1 | 3 | 6 of 8', 'The board | 5-4-1 | 6 | Not kept',
    '16 | 1-4-1 | 1 | 5 of 6 | 4-3-1', '17 | 1-1 | 2 | 1 of 2 | 1-1',
  ];
  const shut = Date.parse('2027-01-03T17:59:30Z');
  const save17 = {
    'pick:17-CAR': 'CAR', 'more:17-CAR': { side: 'CAR', units: 2, reason: '', number: -2.5, at: 1 }, 'kick:17-CAR': { number: 2.5, home: .45, at: shut }, 'final:17-CAR': [24, 10],
    'pick:17-SF': 'KC', 'more:17-SF': { side: 'KC', units: 1, reason: 'Home dog', number: 3.5, at: 1 }, 'kick:17-SF': { number: 3.5, home: .48, at: shut }, 'final:17-SF': [27, 20],
  };
  feeds.scores = { SDSU: '25-47', ILL: '24-27', MINN: '20-21', CAR: '20-18', TB: '20-17', NE: '17-24', TEN: '28-21', SF: '27-20', JAX: '40-20' };
  const season16 = { ...losing, ...entry('LV', numberOf('LV'), 1), ...kick('LV', .56, numberOf('LV')) };
  for (const width of [390, 1280]) {
    const { page, saved } = await board(browser, '2027-01-05T12:00:00Z', season16, width, 'light', files, save17);
    await go(page, 'review');
    await go(page, 'card'); ok('My picks opens Review once a pick is settled', await page.locator('[data-look=week]').count() == 1); await page.click('[data-look=week]');
    ok('Review opens on the latest week', /^1 of 2/.test((await page.innerText('.big1'))), await page.innerText('.big1'));
    await settle(page); await page.click('[data-span=season]');
    await page.waitForSelector('.ssn');
    const rows = (await page.$$eval('.ssn tbody tr', rows => rows.map(r => [...r.children].map(c => c.innerText).join(' | '))));
    ok('two weeks add up', JSON.stringify(rows) == JSON.stringify(SUMS), rows);
    ok('a small sample is called one', /8 graded picks are too few to judge/.test(await page.innerText('.big1')), await page.innerText('.big1'));
    ok('no sideways scroll', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    ok('the finals are kept for next time', String((await saved())['final:' + id.CAR]) == '20,18', await saved());
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }) });
    await page.click('[data-hist]');
    await page.waitForFunction(() => window.copied);
    const text = await page.evaluate(() => copied);
    ok('the history copies out as text', /^Week 16: .*\n/.test(text) && /\n\nWeek 17: 1-1, 2 units won, 1 of 2 good numbers\. The board 1-1\.\n  Panthers -2\.5, 2 units: won by 11\.5, 55\.0% at kickoff\n  Chiefs \+3\.5, 1 unit: lost by 3\.5, 48\.0% at kickoff\. Why: Home dog$/.test(text), text);
    await page.evaluate(() => scrollTo(0, 0));
    if (shots) await page.screenshot({ path: `${shots}/season-${width}.png`, fullPage: true });
    await page.context().close();
  }
  {
    const { page } = await board(browser, '2027-01-05T12:00:00Z', {}, 390, 'light', files);
    files['weeks/16.json'] = null;
    await page.click('[data-look=season]'); // nothing settled this week, so My picks goes straight to the season
    await page.waitForSelector('[data-past]');
    delete files['weeks/16.json'];
    await settle(page); await page.click('[data-past]');
    await page.waitForSelector('.ssn');
    ok('earlier weeks that fail to load can be tried again', /No finished picks/.test(await page.innerText('#list')), await page.innerText('#list'));
    await page.context().close();
  }
  {
    const { page } = await board(browser, late, losing);
    await go(page, 'review'); await page.click('[data-span=season]'); await page.waitForSelector('.ssn');
    ok('the first week is a season of one', await page.locator('.ssn').last().locator('tbody tr').count() == 1);
    // Weeks from before the board, copied from Splash. A week that has its own file, and an entry that makes no sense, are left out.
    const old = (side, number, units, state) => ({ game: 'Visitors at Hosts', side, number, units, state });
    await page.evaluate(s => localStorage.setItem('wcfl-week-splash-2026', s), JSON.stringify({
      'was:9': [old('Hosts', 2.5, 1, 'won'), old('Visitors', -9.5, 2, 'lost')], 'was:14': [old('Hosts', 2.5, 3, 'won'), old('Visitors', -3, 1, 'push'), old('Visitors', -3, 'lots', 'won'), null],
      'was:16': [old('Hosts', 2.5, 5, 'won')], 'was:x': [], other: 'text',
    }));
    const alone = Rules.record(await page.evaluate(() => weeksNow().at(-1).t.you));
    await page.reload(); await page.waitForSelector('#nav button');
    await go(page, 'review'); await page.click('[data-span=season]'); await page.waitForSelector('[data-d=sizes]');
    const rows = await page.$$eval('.ssn tbody tr', rows => rows.map(r => [...r.children].map(c => c.innerText).join(' | ')));
    ok('weeks from Splash count in your record and units', rows[0].startsWith(`You | ${alone.won + 2}-${alone.lost + 1}-${alone.push + 1} | ${alone.units + 4} |`), [alone, rows]);
    ok("the board's record says when it starts", rows[1].startsWith('The board, since Week 16 |'), rows[1]);
    ok('each size has its record', rows.includes('3 units | 1-1 | 3 of 6'), rows);
    ok('the old weeks come first, in order', rows.at(-3) == '9 | 1-1 | 1 | None | Not kept' && rows.at(-2) == '14 | 1-0-1 | 3 | None | Not kept' && rows.at(-1).startsWith('16 | '), rows);
    ok('they copy out too', await page.evaluate(() => /^Week 9: 1-1, 1 unit won\.\n {2}Hosts \+2\.5, 1 unit: won \(Visitors at Hosts\)/.test(history1())), await page.evaluate(() => history1()));
    ok('and nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.context().close();
  }

  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
