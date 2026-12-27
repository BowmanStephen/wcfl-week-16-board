// A lean follows the market until its game kicks off, on the real page with made-up lines.
//   node tests/leans.js
const { chromium } = require('playwright');
const { Moments: { THURSDAY, SUNDAY, OVER }, id, pick, final, line, open } = require('./open.js');

let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
const TURNED = { PIT: -3 }, row = `#g${id('CAR')} .row`, KEY = 'lean:' + id('CAR'), lean = `[data-d=l${id('CAR')}]`;
// Ten seconds at a time, so each check of the prices comes back before the next is due. In one jump, a slow machine skips the one that asks the books.
const turn = async (b, home) => { b.feeds.home = home; for (let i = 0; i < 8; i++) await b.pass(1e4) };

const CASES = {
  async 'the lean switches when the market turns, and says so'(b) {
    await b.go('nfl');
    ok('it leans Panthers first', /Lean CAR/.test(await b.text(row)), await b.text(row));
    await turn(b, TURNED);
    ok('then it leans Steelers, better than even', /Lean PIT (5[1-9]|6\d)\.\d% to cover/.test(await b.text(row)), await b.text(row));
    await b.tap(row);
    ok('the game says it switched, and when', /Lean: PIT \+2\.5, 2 units, switched from CAR Thu 2:\d\d PM/.test(await b.text(`#g${id('CAR')}`)), await b.text(`#g${id('CAR')} .top`));
    ok('a note gathered after the switch is not called old', /Three of six/.test(await b.text(`#g${id('CAR')} .note`)) && !/Written when/.test(await b.text(`#g${id('CAR')} .note`)), await b.text(`#g${id('CAR')} .note`));
    await b.go('lean');
    ok('Leans has the new side with the same units', /Steelers \+2\.5.*switched from CAR.*2 units/.test(await b.text(lean)), await b.text(lean));
    await b.go('nfl'); await b.tap(`#g${id('CAR')} [data-s=PIT]`);
    ok('taking it brings its 2 units', (await b.saved())['more:' + id('CAR')].units == 2, await b.saved());
    await b.go('watch');
    ok('Watch lists the new side', /Steelers vs Panthers.*\+2\.5/s.test(await b.text(`[data-d=w${id('CAR')}]`)), await b.text(`[data-d=w${id('CAR')}]`));
  },
  async 'it switches back if the market does'(b) {
    await b.go('nfl'); await turn(b, TURNED); await turn(b, { PIT: 3.5 });
    const t = await b.text(`#g${id('CAR')}`);
    ok('back on Panthers, with nothing left to explain', /Lean CAR/.test(t) && !/switched/.test(t), t);
  },
  async 'a price around even does not flicker'(b) {
    await b.go('nfl'); await turn(b, { PIT: 2.5 });
    ok('dead even keeps Panthers', /Lean CAR 50\.0%/.test(await b.text(row)), await b.text(row));
    ok('and saves nothing', !(KEY in (await b.saved() || {})), await b.saved());
  },
  async 'the whole card still adds up to ten after two turn at once'(b) {
    await turn(b, { ...TURNED, KC: 6.5 }); await b.go('lean'); await b.tap('[data-take]');
    const s = await b.saved(), P = Object.entries(s).filter(([k]) => k.startsWith('more:')).map(([, v]) => v);
    ok('ten units, on the sides it leans to now', P.reduce((n, p) => n + p.units, 0) == 10 && s['pick:' + id('CAR')] == 'PIT' && s['pick:' + id('KC')] == 'SF', s);
  },
};
const WITH = {
  'a pick you took does not move': [{ now: THURSDAY, save: pick('CAR', 2) }, async b => {
    await turn(b, TURNED); await b.go('nfl');
    ok('still your Panthers, and the game says the board disagrees', /Your CAR .*board leans PIT/.test(await b.text(row)), await b.text(row));
    await b.go('card'); ok('My picks only shows yours', /Panthers −2\.5/.test(await b.text()) && !/PIT|lean/.test(await b.text()), await b.text());
    ok('your save is as it was', (await b.saved())['pick:' + id('CAR')] == 'CAR', await b.saved());
  }],
  'the market turns after the note was written': [{ now: SUNDAY }, async b => {
    await b.go('nfl'); await turn(b, TURNED); await b.tap(row);
    ok('the note says which side it was written for', /Written when the board leaned CAR\. Three of six/.test(await b.text(`#g${id('CAR')} .note`)), await b.text(`#g${id('CAR')} .note`));
  }],
  'an old line moves nothing': [{ now: SUNDAY, feeds: { down: true } }, async b => {
    await b.go('nfl');
    await b.tap(row);
    ok('it still leans Panthers, from Thursday', /Lean CAR|Lean: CAR/.test(await b.text(`#g${id('CAR')}`)) && /Market CAR −3, Thu 5:29 PM/.test(await b.text(`#g${id('CAR')}`)), await b.text(`#g${id('CAR')}`));
  }],
  'it freezes at kickoff': [{ now: '2026-12-27T17:56:00Z', feeds: { home: { PIT: -3 } } }, async b => {
    await b.pass(5 * 60e3); await turn(b, { PIT: 3.5 });
    await b.load(); await b.go('all');
    ok('after kickoff and a refresh it is still Steelers', (await b.saved())[KEY].side == 'PIT', await b.saved());
    b.feeds.scores = { CAR: [24, 10] }; await b.pass(75e3); await b.go('lean');
    ok("the board's record grades the Steelers", /the board is 0-1/.test(await b.text()), await b.text());
    await b.go('review'); await b.tap('[data-span=season]'); await b.page.waitForFunction(() => past);
    ok('and so does the season', /The board 0-1/.test(await b.text('.ssn')), await b.text('.ssn'));
  }],
  'reopened after the final': [{ now: OVER, save: { [KEY]: { side: 'PIT', p: .58, mk: -3, at: Date.parse(SUNDAY) }, ...final('CAR', 24, 10) } }, async b => {
    await b.go('lean');
    ok('the last lean seen before kickoff is the one graded', /the board is 0-1/.test(await b.text()), await b.text());
  }],
  'reopened without the feed': [{ now: SUNDAY, feeds: { down: true }, save: { [KEY]: { side: 'PIT', p: .58, mk: -3, at: Date.parse(THURSDAY) + 36e5 * 30 } } }, async b => {
    await b.go('nfl');
    await b.tap(row);
    const t = await b.text(`#g${id('CAR')}`);
    ok('the switch comes with its own price and time', /Lean: PIT \+2\.5.*58\.0%.*Fri 8:00 PM.*Market PIT −3, Fri 8:00 PM/.test(t), t);
  }],
  'a damaged save': [{ now: SUNDAY, feeds: { down: true }, save: { [KEY]: { side: 'DAL', p: 9, mk: 'x', at: null }, ['lean:' + id('KC')]: 'SF', ['lean:' + id('ATL')]: { side: 'TB', p: .6, mk: 3, at: Date.parse('2030-01-01') } } }, async b => {
    await b.go('nfl');
    const t = await b.text();
    ok('counts as no switch', /Lean CAR/.test(t) && /Lean KC/.test(t) && /Lean ATL/.test(t), t);
  }],
};

(async () => {
  const browser = await chromium.launch();
  const queue = [...Object.entries(CASES).map(([n, f]) => [n, { now: THURSDAY }, f]), ...Object.entries(WITH).map(([n, [o, f]]) => [n, o, f])];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let c; (c = queue.shift());) {
    const b = await open(browser, { ...c[1], feeds: { ...c[1].feeds } });
    try { await c[2](b); if (b.errors.length) ok(c[0], false, b.errors) } catch (e) { ok(c[0], false, e.message.split('\n')[0]) } finally { await b.close() }
  } }));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
