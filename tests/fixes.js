// What the audit and the break-it review left over: disagreeing with the board, a blocked copy, Undo near kickoff.
// Run: node tests/fixes.js
const { chromium } = require('playwright');
const { HOST, serve, go, settle } = require('./serve.js');
const week = require('../weeks/16.json');

const TONIGHT = '2026-12-25T05:00:00Z';
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab), id = ab => game(ab).id;
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

(async () => {
  const browser = await chromium.launch();
  // picks: {team: [units, number once it is in]}
  async function board(time, picks = {}, { width = 1280, init, ...options } = {}) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', ...options });
    await serve(context);
    if (init) await context.addInitScript(init);
    const save = {};
    for (const [ab, [units, number = null]] of Object.entries(picks)) {
      save['pick:' + id(ab)] = ab;
      save['more:' + id(ab)] = { side: ab, units, reason: '', number, at: number == null ? null : Date.parse(game(ab).t) - 9e5 };
    }
    await context.addInitScript(s => { try { localStorage.getItem('wcfl-week-16') || localStorage.setItem('wcfl-week-16', s) } catch {} }, JSON.stringify(save));
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date(time) });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling);
    return page;
  }
  const text = async (page, q) => (await page.locator(q).allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
  const pick = (page, ab) => page.evaluate(i => myPick(byId(i)), id(ab));

  const tests = {
    async disagreeing() {
      for (const width of [1280, 390]) {
        const page = await board(TONIGHT, {}, { width });
        await go(page, 'nfl');
        await page.click('.side[data-s=CHI]');
        ok(`the row still names the board's lean at ${width}`, /Your CHI 48\.\d%, board leans GB/.test(await text(page, `#g${id('CHI')} .row`)), await text(page, `#g${id('CHI')} .row`));
        await page.click(`#g${id('CHI')} .row`);
        ok('and so does the open game', /against the board\. It leans Packers \+3\.5, 51\.\d% to cover/.test(await text(page, `#g${id('CHI')} .body`)), await text(page, `#g${id('CHI')} .cov`));
        await page.click('.side[data-s=GB]');
        ok('nothing to say once you agree', !/board leans|against the board/.test(await text(page, `#g${id('CHI')}`)));
      }
    },
    async names() {
      const page = await board(TONIGHT);
      await go(page, 'nfl');
      ok('a team button says who they play and if it is the lean', await page.getAttribute('.side[data-s=TEN]', 'aria-label') == "Titans +3 at Raiders, the board's lean", await page.getAttribute('.side[data-s=TEN]', 'aria-label'));
      ok('a game has a name', await page.getAttribute('#g' + id('TEN'), 'aria-label') == 'Titans at Raiders');
      await page.click(`#g${id('CAR')} .row`);
      ok('the market is written for the side shown', /Market CAR −3, .*books −3 to −2\.5/.test(await text(page, `#g${id('CAR')} .meta`)), await text(page, `#g${id('CAR')} .meta`));
    },
    async chosenSide() {
      for (const options of [{ colorScheme: 'dark' }, { forcedColors: 'active' }]) {
        const page = await board(TONIGHT, { PIT: [1] }, options);
        await go(page, 'nfl');
        const tick = s => page.locator(`.side[data-s=${s}] .disc`).evaluate(e => getComputedStyle(e, '::after').content);
        ok('your side has a tick in ' + JSON.stringify(options), /✓/.test(await tick('PIT')) && await tick('CAR') == 'none', [await tick('PIT'), await tick('CAR')]);
      }
    },
    async blockedCopy() {
      const page = await board(TONIGHT, {}, { init: () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(Error('no')) } }); document.execCommand = () => false } });
      await go(page, 'nfl'); await page.click(`#g${id('CAR')} .row`); await page.click(`#g${id('CAR')} [data-copy]`);
      ok('a blocked copy shows the text', /#find\/all\/CAR-PIT$/.test(await page.inputValue('#paste textarea')), await page.inputValue('#paste textarea'));
      ok('selected and ready', await page.evaluate(() => { const t = document.activeElement; return t.tagName == 'TEXTAREA' && t.selectionEnd - t.selectionStart == t.value.length }));
      await page.click('#paste button');
      ok('it closes', !await page.locator('#paste').isVisible());
    },
    async thinPrice() {
      const page = await board(TONIGHT);
      await go(page, 'pm');
      const got = await page.evaluate(() => { const b = document.querySelector('.lead button'); return { text: b.innerText, dollars: pmDollars(byId(b.dataset.go)) } });
      ok('the best price has real money behind it', got.dollars >= 1000 && /at least \$1,000/.test(got.text), got);
    },
    async lastCalls() {
      const page = await board('2026-12-27T17:40:00Z');
      ok('the header counts games kicking off together', /and 5 more kick off in/.test(await text(page, '#next')), await text(page, '#next'));
      const yours = await board('2026-12-27T17:40:00Z', { TEN: [1], KC: [1] });
      ok('and goes by your games once you have some', /^(Titans|Chiefs).*kicks? off in ?\dh/.test(await text(yours, '#next')), await text(yours, '#next'));
    },
    async undoAtKickoff() {
      const page = await board('2026-12-27T17:59:30Z', { CAR: [2] });
      await page.click(`[data-d=s${id('CAR')}] .who2`); await page.click('[data-x=drop]'); await page.clock.runFor(60000);
      ok('Undo is still there after kickoff', await page.locator('[data-x=back]').count() == 1);
      await page.click('[data-x=back]');
      ok('and brings the pick back with its size', (await pick(page, 'CAR'))?.units == 2 && /Panthers/.test(await text(page, '#list')), await text(page, '#list'));
    },
    async bigText() {
      for (const width of [1280, 390]) {
        const page = await board(TONIGHT, { CAR: [1], NYJ: [null] }, { width });
        await page.click(`[data-d=s${id('CAR')}] .who2`);
        const spill = await page.evaluate(() => {
          for (const [e, s] of [...document.querySelectorAll('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)])) e.style.fontSize = s * 2 + 'px';
          return [...document.querySelectorAll('#list button')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), k = b.getBoundingClientRect(); return t.left < k.left || t.right > k.right || t.top < k.top - 1 || t.bottom > k.bottom + 1 }).map(b => b.innerText);
        });
        ok(`labels stay inside their buttons at double size, ${width} wide`, !spill.length, spill);
      }
    },
  };
  await Promise.all(Object.entries(tests).map(([name, run]) => run().catch(e => ok(name + ' ran', false, e.message.slice(0, 300)))));
  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
