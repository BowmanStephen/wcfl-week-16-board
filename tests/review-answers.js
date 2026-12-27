// Review: the kickoff price kept for another number, the answer box when you empty it, picks with no size,
// and the season's count of games with no score.
// Run: node tests/review-answers.js
const { chromium } = require('playwright');
const { open, save, newFeed, game, week, TIMES } = require('./guards/site.js');
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

(async () => {
  const browser = await chromium.launch(), scores = { PIT: [24, 17, true], ATL: [10, 30, true], KC: [20, 23, true] }, id = game('CAR').id;
  const review = async (saved, o) => { const b = await open(browser, { time: TIMES.late, saved, feed: newFeed({ scores }), ...o }); await b.pass(12000); await b.view((await b.views()).find(v => v[0] == 'Review')); return b };

  const other = save({ CAR: [2, 'in'] }); other['more:' + id].number = -3; other['kick:' + id] = { number: 2.5, home: .48, at: Date.parse(game('CAR').t) - 60e3 };
  const b = await review(other), text = await b.text('#list');
  ok('a kickoff price for another number is not "the board wasn\'t open"', !/wasn't open/.test(text) && /kickoff price was at −2\.5/.test(text), text);
  await b.close();

  const two = save({ CAR: [2, 'in'], ATL: [1, 'in'], KC: [1, 'in'] }); two['answer:' + game('KC').id] = 'Hook';
  const c = await review(two), box = c.page.locator('#ans'), q = () => c.text('label[for=ans]'), was = await q();
  await box.fill(''); await c.pass(200); await c.page.keyboard.type('Better number');
  ok('emptying the answer box keeps its question', await q() == was && JSON.parse(await c.raw())['answer:' + game('KC').id] == 'Better number', [was, await q()]);
  await c.close();

  const d = await review(save({ CAR: [null, 'in'] })), all = await d.text('main');
  ok('no "0 units" for a win with no size', !/\b0 units/.test(all) && /1-0/.test(all), all);
  await d.close();

  // Your own game counts among the ones with no score, even when the board had no pick on it.
  const own = week.games.find(g => !g.card && Date.parse(g.t) < Date.parse(TIMES.late) - 864e5), unscored = [];
  for (const picks of [{}, { [own.a.ab]: [1, 'in'] }]) {
    const e = await review(save(picks), { feed: newFeed({ down: true }), time: '2026-12-30T12:00:00Z' }); await e.page.click('[data-span=season]'); await e.pass(1000);
    unscored.push(+(/(\d+) finished games? ha(?:s|ve) no score/.exec(await e.text('#list'))?.[1] || 0)); await e.close();
  }
  ok('the season says when your own game has no score', unscored[1] == unscored[0] + 1, unscored);

  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
