// A lean stays on its side whatever the market does, and says when the books like the other one. On the real page, with made-up lines.
//   node tests/leans.js
const { chromium } = require('playwright');
const { Moments: { THURSDAY, SUNDAY, OVER }, id, pick, final, open } = require('./open.js');

let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
const TURNED = { PIT: -3 }, row = `#g${id('CAR')} .row`, KEY = 'lean:' + id('CAR'), lean = `[data-d=l${id('CAR')}]`;
// Ten seconds at a time, so each check of the prices comes back before the next is due. In one jump, a slow machine skips the one that asks the books.
const turn = async (b, home) => { b.feeds.home = home; for (let i = 0; i < 8; i++) await b.pass(1e4) };

const CASES = {
  async 'the lean stays when the market turns, and says the books like the other side'(b) {
    await b.go('nfl');
    ok('it leans Panthers first', /Lean CAR/.test(await b.text(row)), await b.text(row));
    await turn(b, TURNED);
    ok('it still leans Panthers, at the worse chance', /Lean CAR (3\d|4[0-8])\.\d% to cover/.test(await b.text(row)), await b.text(row));
    await b.tap(row);
    ok('the game says the books like Steelers now', /Lean: CAR −2\.5, 2 units, books like PIT now/.test(await b.text(`#g${id('CAR')}`)), await b.text(`#g${id('CAR')} .top`));
    await b.go('lean');
    ok('so does Leans, on the same side with the same units', /Panthers −2\.5.*books like PIT now.*2 units/.test(await b.text(lean)), await b.text(lean));
    ok('and nothing is saved about it', !(KEY in (await b.saved() || {})), await b.saved());
    await b.go('watch');
    ok('Watch keeps Panthers', /Panthers at Steelers.*−2\.5/s.test(await b.text(`[data-d=w${id('CAR')}]`)), await b.text(`[data-d=w${id('CAR')}]`));
  },
  async 'the warning goes when the market comes back'(b) {
    await b.go('lean'); await turn(b, TURNED); await turn(b, { PIT: 3.5 });
    const t = await b.text(lean);
    ok('Panthers, with nothing to warn about', /Panthers −2\.5/.test(t) && !/books like/.test(t), t);
  },
  async 'a price around even gives no warning'(b) {
    await b.go('nfl'); await turn(b, { PIT: 2.5 });
    ok('dead even keeps Panthers', /Lean CAR 50\.0%/.test(await b.text(row)), await b.text(row));
    await b.go('lean'); ok('and warns about nothing', !/books like/.test(await b.text(lean)), await b.text(lean));
  },
  async 'a game with no units on it keeps its lean too'(b) {
    await b.go('nfl'); await turn(b, { DEN: -3 }); const t = await b.text(`#g${id('BUF')} .row`);
    ok('still Bills, far under even', /Lean BUF ([1-3]\d|4[0-8])\.\d%/.test(t), t);
    await b.tap(`#g${id('BUF')} .row`); ok('and it says the books like Broncos', /Books like DEN now/.test(await b.text(`#g${id('BUF')} .top`)), await b.text(`#g${id('BUF')} .top`));
  },
  async 'taking every lean after two turned takes the sides it shows'(b) {
    await turn(b, { ...TURNED, KC: 6.5 }); await b.go('lean'); await b.tap('[data-take]');
    const s = await b.saved(), P = Object.entries(s).filter(([k]) => k.startsWith('more:')).map(([, v]) => v);
    ok('ten units, on the sides it started with', P.reduce((n, p) => n + p.units, 0) == 10 && s['pick:' + id('CAR')] == 'CAR' && s['pick:' + id('KC')] == 'KC', s);
  },
};
// Boards used before leans stayed put saved the side a lean had switched to.
const SWITCHED = { [KEY]: { side: 'PIT', p: .58, mk: -3, at: Date.parse(THURSDAY) + 36e5 * 30 } };
const WITH = {
  'a pick you took does not move': [{ now: THURSDAY, save: pick('CAR', 2) }, async b => {
    await turn(b, TURNED); await b.go('nfl');
    ok('still your Panthers', /Your CAR/.test(await b.text(row)), await b.text(row));
    ok('your save is as it was', (await b.saved())['pick:' + id('CAR')] == 'CAR', await b.saved());
  }],
  'the record grades the side it started with': [{ now: '2026-12-27T17:56:00Z', feeds: { home: { PIT: -3 } } }, async b => {
    await b.pass(5 * 60e3); b.feeds.scores = { CAR: [24, 10] }; await b.pass(75e3); await b.go('lean');
    ok("the board's record grades the Panthers", /the board is 1-0/.test(await b.text()), await b.text());
    ok('with no warning after kickoff', !/books like/.test(await b.text(lean)), await b.text(lean));
    await b.go('review'); await b.tap('[data-span=season]'); await b.page.waitForFunction(() => past);
    ok('and so does the season', /The board 1-0/.test(await b.text('.ssn')), await b.text('.ssn'));
  }],
  'a switch saved earlier, before kickoff': [{ now: SUNDAY, feeds: { down: true }, save: SWITCHED }, async b => {
    await b.go('nfl');
    ok('counts for nothing', /Lean CAR 53\.5%/.test(await b.text(row)), await b.text(row));
  }],
  'a switch saved earlier, after the final': [{ now: OVER, save: { ...SWITCHED, ...final('CAR', 24, 10) } }, async b => {
    await b.go('lean');
    ok('the board is graded on Panthers', /the board is 1-0/.test(await b.text()), await b.text());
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
