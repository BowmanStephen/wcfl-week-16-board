// What three outside testers found in the Card: reasons nobody asked for, and presses that landed on the wrong pick.
// Run: node tests/press.js
const { chromium } = require('playwright');
const { HOST, serve, go } = require('./serve.js');
const week = require('../weeks/16.json');
const NIGHT = '2026-12-25T05:00Z', SUNDAY = '2026-12-27T17:20Z';
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab), id = ab => game(ab).id;
const nine = { UNC: [1], MINN: [1], CAR: [2], ATL: [1], NYJ: [1], TEN: [1], KC: [2] }, ten = { ...nine, KC: [3] };
const allIn = L => Object.fromEntries(Object.entries(L).map(([ab, [u]]) => [ab, [u, game(ab).h.ab == ab ? game(ab).cs : -game(ab).cs]]));
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

(async () => {
  const browser = await chromium.launch();
  async function card(time, picks = {}, options = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', ...options }), save = {};
    for (const [ab, [units, number = null]] of Object.entries(picks)) Object.assign(save, { ['pick:' + id(ab)]: ab, ['more:' + id(ab)]: { side: ab, units, reason: '', number, at: number == null ? null : Date.parse(game(ab).t) - 9e5 } });
    await serve(context);
    await context.addInitScript(s => localStorage.getItem('wcfl-week-16') || localStorage.setItem('wcfl-week-16', s), JSON.stringify(save));
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date(time) });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling); await go(page, 'card'); await page.clock.runFor(500);
    return page;
  }
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const head = async page => (await page.locator('.hl').innerText()).replace(/\s+/g, ' ');
  const picks = page => page.evaluate(() => Object.fromEntries(mine().map(g => [myPick(g).side, myPick(g)])));
  const twice = async (page, q) => { const r = await page.locator(q).first().boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000)); await page.mouse.click(x, y); await page.clock.runFor(150); await page.mouse.click(x, y); await page.clock.runFor(500); await page.clock.resume() };
  const focus = page => page.evaluate(() => { const a = document.activeElement; return [a.closest('.hl') ? 'headline' : a.closest('[data-d]')?.dataset.d, a.dataset.x, a.dataset.u, a.dataset.i].join() });

  const tests = {
    async reasons() {
      for (const options of [{}, phone]) {
        const page = await card(NIGHT, ten, options);
        const field = page.locator('.hl input');
        ok('the next pick asks why', await field.count() == 1 && await page.locator('.hl .go').isEnabled(), await head(page));
        await field.click(); await page.keyboard.type('Right side of the 7');
        ok('and saves it', (await picks(page)).UNC.reason == 'Right side of the 7' && await page.inputValue(`[data-d=s${id('UNC')}] input`) == 'Right side of the 7', (await picks(page)).UNC);
        await page.click('.hl [data-x=in]'); await page.clock.runFor(500);
        ok('the next pick starts blank', /Minnesota/.test(await head(page)) && await field.inputValue() == '', await head(page));
        await page.click('.hl [data-x=why]');
        ok("Use it takes the board's reason", (await picks(page)).MINN.reason.length > 5 && await field.inputValue() == (await picks(page)).MINN.reason, (await picks(page)).MINN);
      }
      const page = await card(NIGHT, allIn(ten));
      ok('all in still says which reasons are missing', /All in.*7 picks have no reason/.test(await head(page)), await head(page));
      await page.click('.hl .go');
      ok('and takes you to the first one', await page.evaluate(() => document.activeElement.dataset.r) == id('UNC'));
      await page.keyboard.type('Gut');
      ok('typing there keeps going', (await picks(page)).UNC.reason == 'Gut', (await picks(page)).UNC);
      ok('the last hour skips the question', !await (await card(SUNDAY, { ...ten, ...allIn({ UNC: [1], MINN: [1] }) })).locator('.hl input').count());
    },
    async doubleTaps() {
      for (const options of [{}, phone]) {
        const page = await card(NIGHT, {}, options);
        await twice(page, '.hl [data-take]');
        ok('a double tap on Take all only takes the leans', (await picks(page)).CAR?.units == 2 && Object.keys(await picks(page)).length == 7 && await page.evaluate(() => f) == 'card', await picks(page));
        for (const u of [1, 2, 3]) {
          const hour = await card(SUNDAY, { CAR: [null], NYJ: [null] }, options);
          await twice(hour, `.hl [data-u="${u}"]`);
          ok('a double tap on a size never marks it in', Object.values(await picks(hour)).every(p => p.number == null), await picks(hour));
        }
      }
      const slow = await card(NIGHT, ten), r = await slow.locator('.hl .go').boundingBox();
      await slow.mouse.move(r.x + 20, r.y + 20); await slow.mouse.down();
      await slow.evaluate(i => { ACTIONS.in(byId(i)); draw() }, id('UNC')); await slow.mouse.up();
      ok('a headline that changes mid-press does nothing', (await picks(slow)).MINN.number == null, await picks(slow));
    },
    async keyboard() {
      const page = await card(NIGHT, { ...nine, KC: [1], CAR: [2] });
      await page.focus(`[data-d=s${id('MINN')}] [data-u="3"]`); await page.keyboard.press('Space'); await page.clock.runFor(500);
      ok('focus stays on the size you chose', await focus(page) == `s${id('MINN')},size,3,${id('MINN')}`, await focus(page));
      await page.keyboard.press('Space');
      ok('and pressing again marks nothing in', Object.values(await picks(page)).every(p => p.number == null));
      const lean = await card(NIGHT, { UNC: [1], MINN: [1], CAR: [2], ATL: [1], NYJ: [1], TEN: [1] });
      await lean.focus('.hl [data-x=take]'); await lean.keyboard.press('Enter');
      ok('focus follows the headline', (await focus(lean)).startsWith('headline'), await focus(lean));
      const typing = await card('2026-12-27T16:59:50Z', { ...ten, ...allIn({ UNC: [1], MINN: [1] }) });
      await typing.focus(`[data-d=s${id('KC')}] input`); await typing.keyboard.type('I think the Chiefs'); await typing.clock.runFor(20000); await typing.keyboard.type(' are live');
      ok('typing carries on through the last-hour warning', (await picks(typing)).KC.reason == 'I think the Chiefs are live' && await typing.locator('.hl.hot').count() == 1, (await picks(typing)).KC);
      const gone = await card('2026-12-27T17:59:50Z', { CAR: [1], TEN: [1] });
      await gone.focus('.hl .go'); await gone.clock.runFor(30000);
      ok('kickoff keeps the keyboard on the headline', (await focus(gone)).startsWith('headline'), await focus(gone));
      const small = await card(NIGHT, ten, phone);
      await small.focus(`[data-d=s${id('CAR')}] input`); await small.evaluate(() => scrollBy(0, 300));
      for (let i = 0; i < 40 && !await small.evaluate(() => document.activeElement.matches('.hl .go')); i++) await small.keyboard.press('Shift+Tab');
      ok('the pick shows above its button', await small.evaluate(() => document.querySelector('.hl .pt').getBoundingClientRect().top >= document.querySelector('#nav').getBoundingClientRect().bottom - 1));
    },
    async onlyATwoFits() {
      // Eight units as a 3 and five 1s: only a 2 finishes it, and nothing takes a 2 by itself.
      const eight = { UNC: [1], MINN: [1], ATL: [1], NYJ: [1], TEN: [1], KC: [3] };
      for (const options of [{}, phone]) {
        const page = await card(NIGHT, eight, options);
        await page.click('.hl [data-x=take].gh'); await page.clock.runFor(500);
        ok('a pick that only fits as a 2 is asked for its size', /Steelers needs a size/.test(await head(page)) && !/No room/.test(await page.innerText('#list')), await head(page));
        await page.click('.hl [data-u="2"]'); await page.clock.runFor(500);
        ok('and the 2 finishes the card', await page.evaluate(() => cardNow().state) == 'complete', await head(page));
        const late = await card('2026-12-28T00:30Z', { ...allIn(eight), DAL: [null] }, options);
        ok('it still gets its last-hour warning', /Cowboys isn't in on Splash.*50 minutes.*Pick a size first/.test(await head(late)) && /Put Cowboys in within/.test(await late.innerText('#next')), await head(late));
        const list = await card(NIGHT, eight, options);
        ok('its lean can be taken from the list', await list.locator(`[data-d=n${id('CAR')}] .inb`).first().isEnabled());
      }
    },
    async grayedSizes() {
      const page = await card(NIGHT, { ...nine, CAR: [3] }), row = `[data-d=s${id('KC')}]`;
      await page.click(`${row} [data-u="3"]`, { force: true });
      ok('a size with no room says what would make room', /A 3 on Chiefs fits if you make Panthers a 2/.test(await page.innerText(row)) && (await picks(page)).KC.units == 2, await page.innerText(row));
      await page.click(`${row} [data-x=swap]`); await page.clock.runFor(500);
      const L = await picks(page);
      ok('and one tap does both', L.KC.units == 3 && L.CAR.units == 2 && await page.evaluate(() => cardNow().state) == 'complete', L);
      const full = await card(NIGHT, { ...allIn(ten), UNC: [1] });
      await full.click(`[data-d=s${id('UNC')}] [data-u="2"]`, { force: true });
      ok("a size nothing can make room for says so", /No legal card has room for a 2/.test(await full.innerText(`[data-d=s${id('UNC')}]`)), await full.innerText(`[data-d=s${id('UNC')}]`));
    },
    async steady() {
      const page = await card(NIGHT, nine);
      await page.evaluate(() => { const g = byId(document.querySelector(`#list .li [aria-pressed=true][data-u="2"]`).dataset.i); g.mk += g.h.ab == myPick(g).side ? 6 : -6 });
      const button = await page.innerText('.hl .go'); // drawn before the market moved
      await page.evaluate(() => { const b = document.querySelector('.hl .go'); for (const g of D.games) if (g.h.ab == 'KC') g.mk = -20; ACTIONS.fix(null, b.dataset) });
      const L = await picks(page), three = Object.keys(L).find(k => L[k].units == 3);
      ok('the fix changes the pick it named, or nothing', !three || button.includes({ CAR: 'Panthers', KC: 'Chiefs' }[three]), [button, three]);
      const flip = await card(NIGHT, ten);
      await flip.evaluate(i => { const b = document.querySelector('.hl [data-x=in]').dataset, was = { ...b }; pi.state.change(d => setPick(d, byId(i), { side: 'ILL' })); ACTIONS.in(byId(i), was) }, id('UNC'));
      ok("It's in never marks the other side in", (await picks(flip)).ILL.number == null, (await picks(flip)).ILL);
      const typing = await card('2026-12-26T19:29:50Z', ten);
      await typing.click('.hl input'); await typing.keyboard.type('I think the '); await typing.clock.runFor(20000); await typing.keyboard.type('Heels win');
      ok('typing in the headline carries on into the last hour', (await picks(typing)).UNC.reason == 'I think the Heels win' && await typing.locator('.hl.hot').count() == 1, (await picks(typing)).UNC);
      const last = await card(NIGHT, { ...allIn(ten), TEN: [1] });
      await last.focus('.hl .go'); await last.keyboard.press('Enter'); await last.clock.runFor(1000); await last.keyboard.press('Enter');
      ok('one Enter too many takes nothing back out', Object.values(await picks(last)).every(p => p.number != null), await focus(last));
      const keys = await card(NIGHT, ten);
      await keys.focus('.hl input'); await keys.keyboard.press('Tab'); await keys.keyboard.press('Tab'); await keys.keyboard.press('Enter'); await keys.clock.runFor(500); await keys.keyboard.type('Hook');
      ok('by keyboard, the next pick starts at its reason', (await picks(keys)).MINN.reason == 'Hook', await focus(keys));
      const take = await card(NIGHT);
      await take.focus(`[data-d=n${id('UNC')}] .inb`); await take.keyboard.press('Enter'); await take.clock.runFor(500);
      ok('focus is never off screen after a take', await take.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return document.activeElement != document.body && r.top >= 0 && r.bottom <= innerHeight }), await focus(take));
      await keys.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }));
      await keys.focus('[data-x=copy]'); await keys.keyboard.press('Enter'); await keys.waitForTimeout(100);
      ok('copying leaves the keyboard on Mark all in', (await focus(keys)).includes('mark'), await focus(keys));
      const undo = await card('2026-12-27T17:45Z', { CAR: [2] });
      await undo.click('.hl [data-x=in]'); await undo.clock.runFor(16 * 60e3);
      ok('Undo lasts ten minutes past kickoff', await undo.locator('[data-x=unmark]').count() == 1);
      await undo.clock.runFor(10 * 60e3);
      ok('and no longer', !await undo.locator('[data-x=unmark]').count());
    },
    async splashNumber() {
      for (const options of [{}, phone]) {
        const page = await card(NIGHT, ten, options);
        ok('the number says when it was taken from Splash', /Splash number from about 2 PM ET Thursday/.test(await head(page)), await head(page));
        await page.click('.hl [data-x=in]'); await page.clock.runFor(500);
        const note = page.locator('[data-d=undo]');
        ok('marking it in asks if Splash shows the same', /North Carolina \u22126\.5 is in.*Different on Splash\?/.test((await note.innerText()).replace(/\s+/g, ' ')), await note.innerText());
        await note.locator('[data-x=num][data-u="-0.5"]').click();
        ok('and changes it right there', (await picks(page)).UNC.number == -7 && /\u22127 is in/.test(await note.innerText()), (await picks(page)).UNC);
      }
      const late = await card(SUNDAY, { CAR: [2] });
      ok('the last hour shows the age too', /Splash number from/.test(await head(late)), await head(late));
    },
    async nobodyElsesButton() {
      const mine = page => page.evaluate(() => { const a = document.activeElement; return a.matches('button') && !a.closest('.hl') ? a.dataset.x + ':' + a.dataset.i : 'safe' });
      const swap = await card(NIGHT, { ...nine, CAR: [3] });
      await swap.focus(`[data-d=s${id('KC')}] [data-u="3"]`); await swap.keyboard.press('Enter'); await swap.focus(`[data-d=s${id('KC')}] [data-x=swap]`); await swap.keyboard.press('Enter'); await swap.clock.runFor(1000);
      ok('after Do both, the keyboard is still on that pick', (await focus(swap)).startsWith('s' + id('KC')), await focus(swap));
      const was = JSON.stringify(await picks(swap)); await swap.keyboard.press('Enter');
      ok('and a second Enter changes nothing', JSON.stringify(await picks(swap)) == was);
      const mark = await card(NIGHT, ten);
      await mark.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }));
      await mark.click('[data-x=copy]'); await mark.waitForTimeout(100); await mark.clock.runFor(500); await mark.focus('[data-x=mark]'); await mark.keyboard.press('Enter'); await mark.clock.runFor(1000);
      ok('after Mark all in, the keyboard is on the headline', (await focus(mark)).startsWith('headline'), await focus(mark));
      await mark.keyboard.press('Enter');
      ok('and a second Enter takes nothing out', Object.values(await picks(mark)).every(p => p.number != null));
      // Every button on a line, pressed by keyboard: the focus it leaves behind is never a button that changes another pick.
      for (const [name, q] of [['taking a lean', `[data-d=n${id('CAR')}] .inb`], ['marking in', `[data-d=s${id('UNC')}] [data-x=in]`], ['dropping', `[data-d=s${id('UNC')}] .dx`]]) {
        const page = await card(NIGHT, { UNC: [1], MINN: [1] });
        await page.focus(q); await page.keyboard.press('Enter'); await page.clock.runFor(1000);
        ok(`after ${name}, focus isn't on another pick's button`, await mine(page) == 'safe', await focus(page));
      }
    },
    async undoAll() {
      const page = await card(NIGHT, { ...nine, CAR: [2], KC: [2], GB: [1] }), was = JSON.stringify(await picks(page));
      await page.click(`[data-d=s${id('KC')}] [data-u="3"]`, { force: true }); await page.click('[data-x=swap]'); await page.clock.runFor(500);
      if (Object.keys(await picks(page)).length == 8) ok('that swap dropped a pick', false, await picks(page));
      await page.click('[data-x=back]');
      ok('Undo puts the whole card back', JSON.stringify(await picks(page)) == was, await picks(page));
      const eleven = await card(NIGHT, allIn({ ...nine, KC: [2], GB: [1], DET: [1] })), had = JSON.stringify(await picks(eleven));
      ok("a pick that has to go says so", /^Drop .*Drop it on Splash too/.test(await head(eleven)), await head(eleven));
      await eleven.click('.hl .go'); await eleven.clock.runFor(500); await eleven.click('[data-x=back]');
      ok('and Undo brings back its number', JSON.stringify(await picks(eleven)) == had, await picks(eleven));
    },
    async lastHourSizes() {
      const page = await card(SUNDAY, { ...allIn({ UNC: [1], MINN: [1] }), ATL: [1], NYJ: [1], TEN: [1], KC: [3], CAR: [null] }, phone);
      await page.click('.hl [data-u="3"]', { force: true });
      ok('a grayed size answers where you tapped it', /A 3 on Panthers fits if you make Chiefs a 2/.test(await head(page)), await head(page));
    },
    async badSave() {
      const page = await card(NIGHT, ten);
      await page.evaluate(i => { const k = 'wcfl-week-16', d = JSON.parse(localStorage.getItem(k)); d['pick:' + i] = '<img src=x onerror="window.hit=1">'; localStorage.setItem(k, JSON.stringify(d)) }, id('CAR'));
      await page.reload(); await page.waitForFunction(() => WEEK && !polling);
      for (const v of ['all', 'nfl', 'best', 'pm', 'live', 'review', 'card']) await go(page, v);
      await page.waitForTimeout(100);
      ok('a save with a made-up team never reaches the page', !await page.evaluate(() => window.hit) && !await page.evaluate(() => picked().some(g => g.a.ab == 'CAR')));
    },
    async twoTabs() {
      const page = await card(NIGHT, ten), other = await page.context().newPage(), field = `[data-d=s${id('CAR')}] input`;
      await page.fill(field, 'first'); await page.click('h1');
      await other.clock.install({ time: new Date(NIGHT) }); await other.goto(HOST + '/'); await other.waitForFunction(() => WEEK && !polling); await go(other, 'card');
      await other.fill(field, 'second'); await page.waitForTimeout(200); await page.evaluate(() => draw());
      ok("another tab's reason shows here", await page.inputValue(field) == 'second', await page.inputValue(field));
    },
    async headlines() {
      const spare = await card(NIGHT, { ...ten, GB: [null] });
      ok('a pick with no room never leads', /Next to put in.*North Carolina/.test(await head(spare)) && await spare.locator('.hl .go').count() == 1, await head(spare));
      const done = await card(SUNDAY, { ...allIn(ten), CLE: [null] });
      ok('not even in the last hour', /^All in/.test(await head(done)), await head(done));
      const old = await card(NIGHT, Object.fromEntries(Object.keys(ten).map(ab => [ab, [null]])));
      ok('an old save with no sizes asks for them', /needs a size/.test(await head(old)), await head(old));
      const back = await card(NIGHT, allIn({ ...nine, KC: [1], GB: [1], DET: [1] }));
      const wrong = await card(NIGHT, allIn({ ...nine, CAR: [1], KC: [1], GB: [1], DET: [1] }));
      ok('a pick that is in can come back out to save the card', /Take \w+( \w+)? back out/.test(await head(wrong)), [await head(wrong), await head(back)]);
      await wrong.click('.hl .go'); await wrong.clock.runFor(500);
      ok('and it does', await wrong.evaluate(() => cardNow().state) == 'complete', await head(wrong));
      const eleven = await card(NIGHT, allIn({ ...ten, GB: [1] }));
      ok('eleven units, all in, still has a way back', await eleven.locator('.hl .go').count() == 1 && /back out/.test(await head(eleven)), await eleven.locator('#list').innerText().then(t => t.slice(0, 200)));
      const drop = await card(NIGHT, { ...ten, GB: [1] });
      await drop.click('.hl .go');
      const n = Object.keys(await picks(drop)).length;
      ok('a fix that drops a pick can be undone', n == 8 || await drop.locator('[data-x=back]').count() == 1, await head(drop));
      const five = await card('2026-12-28T20:00Z', { ...allIn({ UNC: [1], MINN: [1], CAR: [1], ATL: [1], NYJ: [1] }), ARIZ: [1] });
      await five.click('.hl .go'); await five.clock.runFor(500);
      ok('the fix never swaps itself for your 5', !/a 5/.test(await head(five)), await head(five));
      const kill = await card('2026-12-27T17:20Z', { ...allIn({ UNLV: [1], GB: [1], BUF: [1], UNC: [1], CIN: [1], MINN: [1] }), CAR: [1] });
      ok('the last hour names the size that keeps the card alive', /Panthers isn't in.*Make Panthers a 2/.test(await head(kill)), await head(kill));
    },
  };
  await Promise.all(Object.entries(tests).map(([name, run]) => run().catch(e => ok(name + ' ran', false, e.message.slice(0, 300)))));
  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
