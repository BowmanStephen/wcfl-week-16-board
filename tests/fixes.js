// What the audit and the break-it review left over: disagreeing with the board, blocked copies, the last calls near kickoff.
// Run: node tests/fixes.js
const { chromium } = require('playwright');
const { HOST, serve, go } = require('./serve.js');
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
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date(time) });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling);
    return page;
  }
  const text = async (page, q) => (await page.locator(q).allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
  const pick = (page, ab) => page.evaluate(i => myPick(byId(i)), id(ab));
  const settle = page => page.waitForTimeout(450);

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
      const page = await board(TONIGHT, { CAR: [2], KC: [1] }, { init: () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(Error('no')) } }); document.execCommand = () => false } });
      await go(page, 'card');
      await page.click('[data-x=copy]');
      ok('a blocked copy shows the text', /CAR -2\.5, 2 units\n.*KC \+3\.5, 1 unit/.test(await page.inputValue('#paste textarea')), await page.inputValue('#paste textarea'));
      ok('selected and ready', await page.evaluate(() => { const t = document.activeElement; return t.tagName == 'TEXTAREA' && t.selectionEnd - t.selectionStart == t.value.length }));
      ok('and nothing is offered as copied', !await page.locator('[data-x=mark]').count());
      await page.click('#paste button');
      ok('it closes', !await page.locator('#paste').isVisible());
    },
    async bar() {
      const page = await board(TONIGHT, {}, { width: 390 });
      await go(page, 'nfl');
      for (const s of ['PIT', 'CHI', 'MIN', 'DAL', 'NYJ']) await page.click(`.side[data-s=${s}]`);
      const [chip, box] = await page.evaluate(() => [[...document.querySelectorAll('#txt span')].find(s => /NYJ/.test(s.textContent)), document.querySelector('#txt')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right] }));
      ok('the newest pick is in view in the bar', chip[0] >= box[0] - 1 && chip[1] <= box[1] + 1, [chip, box]);
    },
    async thinPrice() {
      const page = await board(TONIGHT);
      await go(page, 'pm');
      const got = await page.evaluate(() => { const b = document.querySelector('.lead button'); return { text: b.innerText, dollars: pmDollars(byId(b.dataset.go)) } });
      ok('the best price has real money behind it', got.dollars >= 1000 && /at least \$1,000/.test(got.text), got);
    },
    async lastCalls() {
      const empty = await board(TONIGHT);
      ok('an empty card says when the games run out', /Without the 5, you need 7 games, and after Sun 1 PM there won't be enough left/.test(await text(empty, '.meter')), await text(empty, '.meter'));
      const page = await board('2026-12-27T17:40:00Z');
      await go(page, 'nfl');
      ok('the header counts games closing together', /and 6 more close in|and 5 more close in/.test(await text(page, '#next')), await text(page, '#next'));
      const reason = await board(TONIGHT);
      ok('a lean says which key number it beats', /Panthers −2\.5 at Steelers.*right side of the 3/.test(await text(reason, `[data-d=n${id('CAR')}]`)), await text(reason, `[data-d=n${id('CAR')}]`));
      ok('on both sides of it', /right side of the 3/.test(await text(reason, `[data-d=n${id('KC')}]`)) && /right side of the 7/.test(await text(reason, `[data-d=n${id('UNC')}]`)));
    },
    async biggerSizes() {
      // Five 1s in, one not, and Monday night the only game left.
      const page = await board('2026-12-28T00:00:00Z', { UNC: [1, -6.5], MINN: [1, 3.5], CAR: [1, -2.5], ATL: [1, 3], NYJ: [1, -2.5], DAL: [1] });
      await page.evaluate(() => { for (const g of D.games) if (!shutAt(g) && !myPick(g) && g.h.ab != 'DET') g.t = '2026-12-27T18:00Z'; draw() });
      await go(page, 'card');
      ok('six 1s and one game can still make ten', /Bigger sizes still get there: make Cowboys a 3 and add a 2\./.test(await text(page, '.ms')), await text(page, '.ms'));
      await page.click(`[data-d=s${id('DAL')}] [data-u="3"]`);
      ok('and the size it names can be picked', /2 units left\. Finish with a 2\./.test(await text(page, '.ms')), await text(page, '.ms'));
      await page.click(`[data-d=s${id('DAL')}] [data-u="1"]`); await settle(page);
      await page.click(`[data-d=s${id('DAL')}] [data-x=in]`);
      ok("once it's in, ten is out of reach", /can't reach ten/.test(await text(page, '.ms')), await text(page, '.ms'));
    },
    async forgotIt() {
      const page = await board('2026-12-27T18:30:00Z', { ATL: [1], NYJ: [1], KC: [2] });
      await go(page, 'card');
      await page.click(`[data-x=forgot][data-i="${id('ATL')}"]`);
      ok('a miss you own up to leaves the card', !/Missed: Falcons/.test(await text(page, '.al')) && /Missed: Jets/.test(await text(page, '.al')), await text(page, '.al'));
      await settle(page); await page.click('[data-x=unforget]');
      ok('and can be undone', /Missed: Falcons/.test(await text(page, '.al')));
      await settle(page); await page.click(`[data-x=forgot][data-i="${id('ATL')}"]`);
      await page.reload(); await page.waitForFunction(() => WEEK && !polling); await go(page, 'card');
      ok('it stays settled after a refresh', !/Falcons/.test(await text(page, '.al')) && (await pick(page, 'ATL')).forgot, await text(page, '.al'));
      ok('its units stay free', await page.evaluate(() => cardNow().used) == 2);
      await go(page, 'review');
      ok('Review says so', /Forgot it/.test(await text(page, '#list')), await text(page, '#list'));
    },
    async oneHeadline() {
      const page = await board('2026-12-27T20:30:00Z', { ATL: [1], TEN: [1] });
      await go(page, 'card');
      const order = () => page.evaluate(() => [...document.querySelectorAll('#list > :is(.al,.meter)')].map(e => [e.dataset.d.replace(/\d+/, ''), e.classList.contains('q')]));
      ok('kickoff leads, then missed, then units', JSON.stringify(await order()) == '[["hot",false],["m",true],["meter",true]]', await order());
      await page.click('[data-x=in]');
      ok('missed leads once nothing is about to kick off', JSON.stringify((await order()).slice(0, 2)) == '[["m",false],["meter",true]]', await order());
      await settle(page); await page.click('[data-x=forgot]');
      ok('then the units', JSON.stringify((await order())[0]) == '["meter",false]', await order());
    },
    async undoAtKickoff() {
      const drop = await board('2026-12-27T17:59:30Z', { CAR: [2] });
      await go(drop, 'card');
      await drop.click(`[data-d=s${id('CAR')}] .dx`); await drop.clock.runFor(60000);
      ok('Undo is still there after kickoff', await drop.locator('[data-x=back]').count() == 1);
      await drop.click('[data-x=back]');
      ok('and brings the pick back as missed, with its size', (await pick(drop, 'CAR'))?.units == 2 && /Missed: Panthers/.test(await text(drop, '.al')), await text(drop, '.al'));

      const marked = await board('2026-12-27T17:59:30Z', { CAR: [2] });
      await go(marked, 'card');
      await marked.click(`[data-d=s${id('CAR')}] [data-x=in]`); await marked.clock.runFor(60000);
      await marked.click('[data-x=unmark]');
      ok('a pick marked in by mistake can be undone just after kickoff', (await pick(marked, 'CAR')).number == null, await pick(marked, 'CAR'));
      await settle(marked); await marked.click('[data-x=was]'); await marked.clock.runFor(11 * 60e3);
      const late = await board('2026-12-27T17:59:30Z', { CAR: [2] });
      await go(late, 'card');
      await late.click(`[data-d=s${id('CAR')}] [data-x=in]`); await late.clock.runFor(12 * 60e3);
      ok('but not ten minutes on', !await late.locator('[data-x=unmark]').count());
    },
    async bigText() {
      for (const width of [1280, 390]) {
        const page = await board(TONIGHT, { CAR: [1], NYJ: [null] }, { width });
        await go(page, 'card');
        const spill = await page.evaluate(() => {
          for (const [e, s] of [...document.querySelectorAll('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)])) e.style.fontSize = s * 2 + 'px';
          return [...document.querySelectorAll('.inb')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), k = b.getBoundingClientRect(); return t.left < k.left || t.right > k.right || t.top < k.top - 1 || t.bottom > k.bottom + 1 }).map(b => b.innerText);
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
