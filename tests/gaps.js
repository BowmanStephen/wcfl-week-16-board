// What an open game does at kickoff, what Markets says without Kalshi, what Live says without scores, and games called off or moved.
// Run: node tests/gaps.js
const { chromium } = require('playwright');
const { Moments: { THURSDAY, SUNDAY, PLAYING }, week, id, entry, pick, final, line, open } = require('./open.js');

const BEFORE = '2026-12-27T17:58:00Z', NEXT_DAY = '2026-12-28T15:00:00Z'; // two minutes before the 1 PM kickoffs, and the morning after
const car = `#g${id('CAR')}`;
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

const TESTS = {
  async edges(browser) {
    const b = await open(browser, { now: BEFORE, view: 'best', width: 390 }), { page } = b, top = () => page.locator(car).evaluate(e => e.getBoundingClientRect().top);
    const others = await page.locator('#list article').count();
    await b.tap(`${car} .row`); await b.tap(`${car} summary`); await page.locator(`${car} summary`).first().focus();
    const was = await top();
    await b.pass(150e3);
    ok('an open game stays on Edges at kickoff', await page.locator(car).count() == 1);
    ok('in the same place', Math.abs(await top() - was) <= 1, [was, await top()]);
    ok('and says it is closed', /closed/.test(await b.text(`${car} .row`)), await b.text(`${car} .row`));
    ok('the keyboard stays inside it', await page.evaluate(q => !!document.activeElement.closest(q), car), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
    ok('games you did not open still leave', await page.locator('#list article').count() < others && await page.evaluate(() => [...document.querySelectorAll('#list article')].filter(a => shutAt(byId(a.id.slice(1)))).length) == 1);
    await page.reload(); await page.waitForFunction(() => WEEK && !polling);
    ok('a refresh opens the same game', await page.locator(`${car} .body`).count() == 1);
    await b.go('best'); ok('coming back to Edges leaves it out', !await page.locator(car).count());
    await b.close();

    const c = await open(browser, { now: BEFORE, view: 'best' });
    await c.tap(`${car} .row`); await c.pass(150e3); await c.tap(`${car} .row`);
    ok('closing it lets it go', !await c.page.locator(car).count());
    await c.close();
  },

  async markets(browser) {
    const files = kalshi => ({ 'weeks/16.json': JSON.stringify({ ...week, kalshi }) }), lead = async o => { const b = await open(browser, { now: THURSDAY, view: 'pm', ...o }); const r = { tiles: await b.page.locator('.lead button').allInnerTexts(), key: await b.text('.key'), errors: b.errors, wide: await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) }; await b.close(); return r };
    const none = await lead({ files: files({}) });
    ok('with no Kalshi prices nothing claims a split', none.tiles.length == 2 && !/splits|Kalshi/.test(none.tiles.join()) && /Kalshi, no prices/.test(none.key) && none.wide && !none.errors.length, none);
    const one = await lead({ files: files({ [id('CAR')]: week.kalshi[id('CAR')] }) });
    ok('with one game on both, the split is that game', one.tiles.length == 3 && /Panthers.*splits the exchanges most/.test(one.tiles.join().replace(/\s+/g, ' ')), one);
    ok('with the relay down, Kalshi says when it is from', /Kalshi, Thu \d+:\d\d PM/.test(one.key) && /Polymarket, live/.test(one.key), one.key);
  },

  async off(browser) {
    const week16 = change => ({ 'weeks/16.json': JSON.stringify({ ...week, games: week.games.map(g => ({ ...g, ...change[g.id] })) }) });
    const scores = { CAR: [10, 7, 'HT'] }, sizes = { ...entry('CAR', 2), ...entry('KC', 1), ...final('SF', 20, 17) }, OVER = '2026-12-29T06:30:00Z';
    for (const [off, word] of [['canceled', 'Canceled'], ['postponed', 'Postponed']]) {
      // Stopped at halftime, with a score still in the feed.
      const b = await open(browser, { now: PLAYING, save: sizes, feeds: { scores }, files: week16({ [id('CAR')]: { off } }), view: 'live' }), { page } = b;
      const row = await b.text(car);
      ok(`${off} at halftime, Live says so and shows no score`, row.includes(word) && !/10|Halftime|Lean/.test(row) && await page.locator(car).evaluate(e => { while (e && e.tagName != 'H2') e = e.previousElementSibling; return e?.innerText }) == 'Finished', row);
      await b.tap(`${car} .row`); ok('opening it says what that means', /any pick on it is void/.test(await b.text(`${car} .body`)) && !/undefined|NaN/.test(await b.text(car)), await b.text(car));
      await b.go('all'); ok('Find says so', (await b.text(car)).includes(word), await b.text(car));
      await b.go('card'); const mine = await b.text(), slip = await b.text(line('CAR'));
      ok('My picks says so and counts its units as void', slip.includes(word) && !/10|Halftime/.test(slip) && /1 unit open 2 void 7 units left/.test(mine), mine);
      ok('nothing broke', !b.errors.length, b.errors); await b.close();

      const r = await open(browser, { now: OVER, save: { ...entry('CAR', 2), ...entry('KC', 1), ...final('SF', 20, 17), ...final('CAR', 30, 3) }, files: week16({ [id('CAR')]: { off } }), view: 'review' }), all = await r.text();
      ok('Review finishes without it, and files it under Void', !/still to finish/i.test(all) && /You went \d-\d|1-0|0-1/.test(all) && new RegExp(`Void 1.*${word}`).test(all) && !/Won by 2/.test(all), all);
      ok('the board\'s lean on it doesn\'t count', !await r.page.evaluate(i => totals(D.games, P, N.sc).L.some(x => x.g.id == i) || boardRecord().won + boardRecord().lost + boardRecord().push > 1, id('CAR')));
      ok('no question about it', !/Panthers.*\?/.test(await r.text('.ask')), await r.text('.ask'));
      await r.page.click('[data-span=season]'); await r.page.waitForSelector('.ssn');
      ok('Season leaves it out', /1 graded pick/.test(await r.text()), await r.text());
      await r.close();
    }
    const alone = await open(browser, { now: OVER, save: entry('CAR', 2), files: week16({ [id('CAR')]: { off: 'canceled' } }), view: 'review' });
    ok('a week with nothing else says it was called off', /Nothing to grade\. Your pick was called off/.test(await alone.text()), await alone.text()); await alone.close();

    // Moved from Sunday to Monday, still in the week.
    const t = '2026-12-29T00:00Z', kick = { ['kick:' + id('CAR')]: { number: 2.5, home: .4, at: Date.parse('2026-12-27T17:59:00Z') } };
    const m = await open(browser, { now: PLAYING, save: { ...entry('CAR', 2), ...kick }, files: week16({ [id('CAR')]: { t } }), view: 'card' });
    ok('a game moved inside the week keeps your pick, open again', /Mon 7 PM/.test(await m.text(line('CAR'))) && await m.page.locator(`${line('CAR')} [data-x=edit]`).count() == 1, await m.text(line('CAR')));
    ok('a price from before the old kickoff doesn\'t count as the kickoff price', await m.page.evaluate(i => kickOf(byId(i), myPick(byId(i))) == null, id('CAR')));
    await m.close();
  },

  async starters(browser) {
    const kick = { ['kick:' + id('TEN')]: { number: -3, home: .44, at: Date.parse(week.games.find(g => g.id == id('TEN')).t) - 3e4 } }, save = { ...entry('TEN', 1), ...kick, ...final('TEN', 14, 28) };
    const b = await open(browser, { now: '2026-12-29T06:30:00Z', save, view: 'review', width: 320 }), { page } = b, box = () => page.inputValue('#ans'), start = i => page.locator('[data-start]').nth(i);
    const L = await page.locator('[data-start]').allInnerTexts();
    ok('a good number that lost gets its own starters', L.length == 3 && /take it again/.test(L[0]) && /beat me/.test(L[1]), L);
    await start(0).focus(); await page.keyboard.press('Enter');
    ok('by keyboard, one goes in the box and you carry on typing', await box() == "I'd take it again because " && await page.evaluate(() => document.activeElement.id) == 'ans', await box());
    ok('a starter alone is not saved as an answer', !(await b.saved())['answer:' + id('TEN')]);
    await b.pass(11e3); ok('and a redraw keeps it', await box() == "I'd take it again because ", await box());
    await start(1).click(); ok('another one takes its place', await box() == 'What beat me was ', await box());
    await page.keyboard.type('two late scores');
    await start(2).click(); ok('nothing you wrote is overwritten', await box() == 'What beat me was two late scores\nThe number was right, but ', await box());
    await page.keyboard.type('so what'); await b.load(); await b.go('review');
    ok('what you finish is there after a refresh', await box() == 'What beat me was two late scores\nThe number was right, but so what', await box());
    await page.fill('#ans', 'x'.repeat(490)); await start(0).click(); ok('a full box is left alone', await box() == 'x'.repeat(490));
    ok('they fit at 320', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await b.close();
  },

  async scores(browser) {
    const save = entry('CAR', 2), note = '[data-d=noscores]';
    const b = await open(browser, { now: PLAYING, save, view: 'live', feeds: { down: true } });
    await b.pass(50e3);
    ok('Live says within a minute that scores are missing, once', await b.page.locator(note).count() == 1 && /Scores aren't coming in\. Nothing since 2:2\d PM ET/.test(await b.text(note)), await b.text());
    b.feeds.down = false; b.feeds.scores = { CAR: [10, 7, 'Q2', '1:10'] }; await b.pass(11e3);
    ok('and stops when one arrives', !await b.page.locator(note).count() && /Covering by 0\.5/.test(await b.text(car)), await b.text(car));
    await b.close();

    const c = await open(browser, { now: '2026-12-27T18:10:00Z', save, view: 'live' }); await c.pass(50e3);
    ok('ten minutes in with no score yet is not a fault', !await c.page.locator(note).count()); await c.close();

    const d = await open(browser, { now: NEXT_DAY, save, view: 'live' }), under = () => d.page.locator(car).evaluate(a => { while (a && a.tagName != 'H2') a = a.previousElementSibling; return a?.innerText });
    ok('a pick with no final is not called finished', await under() == 'Your picks, playing now', await under());
    ok('a game with nothing riding on it still finishes', await d.page.evaluate(i => phase(byId(i)), id('NYJ')) == 2);
    d.feeds.scores = { CAR: [20, 10] }; await d.pass(11e3);
    ok('it finishes when the final comes', await under() == 'Finished', await under());
    await d.go('card'); ok('and My picks settles it', /0 units open 2 won/.test(await d.text('.sum')), await d.text('.sum'));
    await d.close();
  },
};

(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.entries(TESTS).map(([name, test]) => test(browser).catch(e => ok(name, false, e.message.split('\n')[0]))));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
