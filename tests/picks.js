// My picks, by hand: take a side, change it, remove it, and what stays true at kickoff, after a refresh and in another tab.
// Run: node tests/picks.js            add a folder to save screenshots there
const { chromium } = require('playwright');
const { Moments: { THURSDAY, SUNDAY, PLAYING, OVER }, week, id, number, entry, pick, final, kickoff, line, open } = require('./open.js');

const shots = process.argv[2];
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
const card = { ...entry('UNLV', 1), ...entry('CAR', 2), ...entry('KC', 2), ...entry('TEN', 1) };
const moreOf = async (b, ab) => (await b.saved())['more:' + id(ab)], side = ab => `#g${id(ab)} [data-s=${ab}]`;
const edit = (b, ab) => b.tap(`${line(ab)} .who2`), count = b => b.page.locator('#list li').count();

const TESTS = {
  async 'take, switch and untake'(browser) {
    const b = await open(browser, { now: THURSDAY });
    ok('the board opens on My picks, and it is empty', /^No picks here/.test(await b.text()), await b.text());
    ok('and it does not ask for any', !await b.page.locator('#list button').count(), await b.text()); await b.go('all');
    await b.tap(side('PIT')); let p = await moreOf(b, 'PIT');
    ok('one tap is a pick: one unit, at the number now', p.side == 'PIT' && p.units == 1 && p.number == number('PIT') && p.at > 0, p);
    await b.tap(side('CAR')); p = await moreOf(b, 'CAR');
    ok('the other side switches it, at its own number', p.side == 'CAR' && p.units == 1 && p.number == number('CAR'), p);
    await b.tap(side('CAR')); ok('the same side again removes it', !await moreOf(b, 'CAR'), await b.saved());
    await b.tap(side('CAR')); await b.tap(side('KC')); ok("the board's lean comes with its units", (await moreOf(b, 'KC')).units == 2, await b.saved());
    await b.go('card'); ok('both are listed, and nothing else', await count(b) == 2 && /Panthers −2\.5.*Chiefs \+3\.5/.test(await b.text()), await b.text());
    await b.load(); ok('and still are after a refresh', await count(b) == 2);
    ok('no errors', !b.errors.length, b.errors); await b.close();
  },

  async 'change a pick'(browser) {
    const b = await open(browser, { now: THURSDAY, save: card });
    await edit(b, 'CAR'); await b.tap(`${line('CAR')} [data-u="3"]`); ok('a new size', (await moreOf(b, 'CAR')).units == 3 && /7 of 10 7 to come 3 units left/.test(await b.text()), await b.text());
    ok('every size that keeps you at ten is on', await b.page.locator(`${line('CAR')} [data-u="5"]`).isEnabled() && (await edit(b, 'KC'), await b.page.locator(`${line('KC')} [data-u="5"]`).isEnabled()), await b.text());
    await b.tap(`${line('CAR')} [data-u="5"]`); ok('and then there is no room for more on the others', !await b.page.locator(`${line('KC')} [data-u="5"]`).isEnabled() && await b.page.locator(`${line('KC')} [data-u="3"]`).isEnabled());
    await b.tap(`${line('CAR')} [data-x=num][data-u="0.5"]`); ok('half a point on your number', (await moreOf(b, 'CAR')).number == -2 && /Panthers −2 /.test(await b.text(line('CAR'))), await b.text(line('CAR')));
    await b.load(); ok('it stays after a refresh', /Panthers −2 .*5 units/.test(await b.text(line('CAR'))), await b.text(line('CAR'))); await b.close();
  },

  async 'the number holds when Splash moves'(browser) {
    const moved = { 'weeks/16.json': JSON.stringify({ ...week, games: week.games.map(g => g.id == id('CAR') ? { ...g, cs: 4.5 } : g) }) };
    const b = await open(browser, { now: THURSDAY, save: entry('CAR', 2), files: moved }); ok('yours is the one you took', /Panthers −2\.5/.test(await b.text()), await b.text()); await b.close();
  },

  async 'remove and undo'(browser) {
    const save = { ...card, ...entry('CAR', 3, 'Hook', -2) }, b = await open(browser, { now: THURSDAY, save }), was = await moreOf(b, 'CAR');
    await edit(b, 'CAR'); await b.page.locator(`${line('CAR')} [data-x=drop]`).focus(); await b.page.keyboard.press('Enter');
    ok('it goes, and the keyboard is still on the page', !await b.page.locator(line('CAR')).count() && /Removed Panthers/.test(await b.text()) && await b.page.evaluate(() => document.activeElement != document.body), await b.text());
    await b.tap('[data-x=back]'); ok('Undo puts back everything', JSON.stringify(await moreOf(b, 'CAR')) == JSON.stringify(was), [was, await moreOf(b, 'CAR')]);
    const q = b.page.locator(`${line('CAR')} .who2`); await b.pass(1000); await q.click(); await b.tap(`${line('CAR')} [data-x=drop]`);
    await b.pass(1000); await b.go('watch'); await b.go('card'); ok('Undo goes once you leave the page', !await b.page.locator('[data-x=back]').count()); await b.close();
  },

  async 'a second tap after Review the week'(browser) {
    const b = await open(browser, { now: OVER, save: { ...card, ...final('CAR', 20, 18) } }), button = b.page.locator('[data-f=review]'); await button.scrollIntoViewIfNeeded();
    const at = await button.boundingBox(), x = at.x + 20, y = at.y + 10, here = () => b.page.evaluate(() => f);
    await b.page.mouse.click(x, y);
    // Put a button exactly under the finger, and tap again after the usual wait is over. A redraw moves it away, so do it each time.
    const under = () => b.page.evaluate(([x, y]) => Object.assign(document.querySelector('.bk').style, { position: 'fixed', left: x - 30 + 'px', top: y - 30 + 'px', zIndex: 99 }), [x, y]);
    await b.page.clock.runFor(900); await under(); await b.page.mouse.click(x, y); ok('does nothing, however slow the phone', await here() == 'review', await here());
    await b.page.clock.runFor(1500); await under(); await b.page.mouse.click(x, y); ok('and the same spot works again soon after', await here() == 'card', await here()); await b.close();
  },

  async 'a link of picks'(browser) {
    const link = '#put=16/UNLV-4.5x1,PIT%2B2.5x2,SF-3.5x2,LV-3x1', feeds = { scores: { CAR: [10, 7, 'Q2', '1:10'] } };
    const b = await open(browser, { now: PLAYING, save: { ...entry('CAR', 1), ...entry('NE', 1), ...final('SDSU', 25, 47) }, feeds, link });
    ok('puts in the whole card, after kickoff too', await count(b) == 4 && /4 picks put in from your link/.test(await b.text()) && /1 won 2 live 3 to come/.test(await b.text('.sum')) && /Short by 0\.5/.test(await b.text(line('CAR'))), await b.text());
    ok('and leaves the address', !/put/.test(b.page.url()), b.page.url());
    await b.tap('[data-x=unlink]'); ok('Undo brings back what was there', await count(b) == 2 && /Panthers −2\.5.*Patriots/.test(await b.text()), await b.text());
    await b.load(link); await b.load(); ok('a refresh keeps the picks', await count(b) == 4 && !/from your link/.test(await b.text()), await b.text());
    const was = JSON.stringify(await b.saved()); await b.page.evaluate(h => { location.hash = h }, link); await b.pass(100);
    ok('opening it again changes nothing', /already here/.test(await b.text()) && JSON.stringify(await b.saved()) == was, await b.text());
    for (const bad of ['15/PIT+2.5x2', '16/PIT+2.5x2,XYZ+3x1', '16/PIT+2.5x2,CAR-2.5x1', '16/PIT+2.5x4', '16/PIT+2.5x5,SF-3.5x5,LV-3x1', '16/%', '16/PIT+2.5x2,<b>']) {
      await b.page.evaluate(h => { location.hash = h }, '#put=' + bad); await b.pass(100);
      ok(`one that doesn't fit is refused: ${bad}`, /nothing changed/.test(await b.text()) && JSON.stringify(await b.saved()) == was, await b.text());
    }
    ok('no errors', !b.errors.length, b.errors); await b.close();
  },

  async 'kickoff'(browser) {
    const b = await open(browser, { now: '2026-12-27T17:59:30Z', save: card });
    await edit(b, 'CAR'); await b.page.locator(`${line('CAR')} [data-u="1"]`).focus(); await b.pass(60e3);
    ok('sizes and Remove go at kickoff', !await b.page.locator(`${line('CAR')} .ed`).count());
    ok('and the keyboard is on the pick', await b.page.evaluate(q => !!document.activeElement.closest(q), line('CAR')));
    ok('it moves up to Playing', /Playing.*CAR Panthers.*Open/.test(await b.text()), await b.text());
    ok('later games can still change', (await edit(b, 'KC'), await b.page.locator(`${line('KC')} .ed`).count()) == 1);
    await b.tap(`${line('CAR')} .who2`); ok('tapping a started one opens its game', await b.page.locator(`#g${id('CAR')} .body`).count() == 1); await b.close();
  },

  async 'units'(browser) {
    const feeds = { scores: { CAR: [10, 7, 'Q2', '1:10'] } }, b = await open(browser, { now: PLAYING, save: { ...card, ...final('SDSU', 25, 47) }, feeds });
    ok('open and won, with what is left', /^You 1-0 The board 1-0 6 of 10 1 won 2 live 3 to come 4 units left to use/.test(await b.text('.sum')), await b.text('.sum'));
    ok('a live one says if it covers', /CAR 10, PIT 7.*Covering by 0\.5/.test(await b.text(line('CAR'))), await b.text(line('CAR'))); await b.close();
    const o = await open(browser, { now: OVER, save: { ...card, ...final('SDSU', 25, 47), ...final('CAR', 20, 18), ...final('TEN', 21, 24), ...final('SF', 20, 17) } });
    ok('settled: won, lost and pushed', /^You 2-1-1 The board 2-1-1 6 of 10 3 won 2 lost 1 pushed/.test(await o.text('.sum')), await o.text('.sum'));
    await o.tap('[data-f=review]'); await o.tap('.bk'); ok('Review and back', await o.page.evaluate(() => f) == 'card'); await o.close();
  },

  async 'what the market says'(browser) {
    const b = await open(browser, { now: SUNDAY, save: { ...entry('CAR', 2), ...entry('KC', 2, '', 2.5) }, feeds: { home: { PIT: 2.5 } } });
    ok('a pick says how it stands with the market', /Same number as the market −2\.5 Market/.test(await b.text(line('CAR'))), await b.text(line('CAR')));
    const at = await b.text(line('KC')), chance = n => b.page.evaluate(([i, n]) => [pc(pmCover(byId(i), 'KC', n)), pc(pmCover(byId(i), 'KC'))], [id('KC'), n]), [mine, splash] = await chance(2.5);
    ok('the chances are at your number, not Splash\u2019s', mine != splash && at.includes(`${mine} Polymarket`) && !at.includes(splash), [at, mine, splash]);
    ok('and there is none from the books at a number they were not asked about', /– Books/.test(at) && /Half a point worse than the market/.test(at), at);
    await b.tap(`${line('CAR')} .who2`); await b.tap(`${line('CAR')} [data-u="-0.5"]`); await b.tap(`${line('CAR')} [data-u="-0.5"]`);
    ok('changing your number changes the gap', /1 point worse than the market/.test(await b.text(line('CAR'))), await b.text(line('CAR')));
    ok('prices that are live need no time on the pick', !/(Market|Books|Polymarket), /.test(await b.text()) && /Polymarket live.*Sportsbooks live/.test(await b.text('#feeds')), await b.text('#feeds'));
    b.feeds.down = true; await b.pass(4 * 60e3);
    ok('and say when they are from once the feeds stop', /Books, Sun \d+:\d\d PM/.test(await b.text(line('KC'))) && !/live/.test(await b.text('#feeds')), [await b.text(line('KC')), await b.text('#feeds')]);
    await b.close();
  },

  async 'live prices leave your picks alone'(browser) {
    // What the plain board saved, loaded by this one through kickoff and into the game.
    const save = { ...card, ...final('SDSU', 25, 47), ...kickoff('CAR', .54) }, feeds = { scores: {} }, b = await open(browser, { now: '2026-12-27T18:01:00Z', save, feeds });
    const picks = async () => { const s = await b.saved(); return JSON.stringify(Object.keys(save).sort().map(k => [k, s[k]])) }, was = JSON.stringify(Object.keys(save).sort().map(k => [k, save[k]]));
    ok('nothing saved changes when it loads after kickoff', await picks() == was, [await picks(), was]);
    feeds.scores.CAR = [10, 7, 'Q2', '1:10']; await b.pass(60e3); await b.load();
    ok('or during the game, and after a refresh', await picks() == was && /Covering by 0\.5.*Chance to cover now/.test(await b.text(line('CAR'))), [await picks(), await b.text(line('CAR'))]); await b.close();
  },

  async 'older and damaged saves'(browser) {
    const forgot = pick('NYJ', 1); forgot['more:' + id('NYJ')].forgot = true;
    const save = { ...pick('CAR', 2), ['pick:' + id('KC')]: 'KC', ...forgot, ['pick:' + id('TEN')]: 'DAL', ['pick:' + id('ATL')]: 7, ['more:' + id('ATL')]: 'x' };
    const b = await open(browser, { now: PLAYING, save }), text = await b.text();
    ok('one never marked in counts, at the contest number', /Panthers −2\.5/.test(text) && /Chiefs \+3\.5/.test(text), text);
    ok('one marked as forgotten, a wrong team and a damaged one do not', await count(b) == 2 && !b.errors.length, text); await b.close();
  },

  async 'two tabs'(browser) {
    const b = await open(browser, { now: THURSDAY, save: card });
    await b.page.evaluate(([i, d]) => { localStorage.setItem('wcfl-week-16', JSON.stringify(d)); dispatchEvent(new StorageEvent('storage', { key: 'wcfl-week-16', newValue: JSON.stringify(d) })) }, [0, entry('NYJ', 3)]);
    ok('a change in another tab shows here', await count(b) == 1 && /Jets.*3 units/.test(await b.text()), await b.text()); await b.close();
  },

  async 'all the leans at once'(browser) {
    const b = await open(browser, { now: THURSDAY, save: entry('PIT', 1), view: 'lean' });
    await b.tap('[data-take]'); let s = await b.saved(); ok('your own side stays', s['pick:' + id('CAR')] == 'PIT' && Object.keys(s).filter(k => k.startsWith('pick:')).length == 8, s);
    await b.tap('[data-undo]'); s = await b.saved(); ok('Undo takes back only those', Object.keys(s).filter(k => k.startsWith('pick:')).length == 1 && s['pick:' + id('CAR')] == 'PIT', s); await b.close();
  },

  async 'it fits'(browser) {
    for (const width of [320, 390, 1280]) for (const dark of [false, true]) {
      const b = await open(browser, { now: PLAYING, save: { ...card, ...final('SDSU', 25, 47) }, feeds: { scores: { CAR: [10, 7, 'Q2', '1:10'] } }, width, scale: shots ? 2 : 1 });
      if (dark) await b.page.emulateMedia({ colorScheme: 'dark' });
      await edit(b, 'KC');
      ok(`nothing runs off the side at ${width}${dark ? ', dark' : ''}`, await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (shots) await b.page.screenshot({ path: `${shots}/picks-${width}${dark ? '-dark' : ''}.png`, fullPage: true });
      await b.close();
    }
  },
};

(async () => {
  const browser = await chromium.launch(), queue = Object.entries(TESTS);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let t; (t = queue.shift());) await t[1](browser).catch(e => ok(t[0], false, e.message.split('\n').slice(0, 4))) }));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
