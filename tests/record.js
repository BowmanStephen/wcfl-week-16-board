// You pick the Steelers against the board's Panthers, and every place that names or counts your pick has to agree.
// Then the same check runs on a copy of the board whose record counts the Panthers, and it has to fail there, or it proves nothing.
// Run: node tests/record.js            both
//      node tests/record.js --wrong    only the wrong copy, showing what the check catches
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { HOST, serve, go } = require('./serve.js');
const wrong = process.argv.includes('--wrong');
const board = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const was = 'function entries(games=D.games,d=P,live=N.sc){return games.map(g=>{const p=readPick(d,g);if(!p)return;';
if (!board.includes(was)) throw Error('--wrong no longer finds where the record reads your picks');
const planted = { 'index.html': board.replace(was, was.replace('const p=', 'let p=') + "if(p.side=='PIT')p={...p,side:'CAR',number:p.number==null?null:-p.number};") };

async function check(browser, files, show) {
  let failed = 0;
  const ok = (name, right, got) => { if (!right) failed++; if (show) console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
  await Promise.all([[27, 20, '2 won', '0-1'], [20, 27, '2 lost', '1-0'], [20, 22, '2 won', '0-1']].map(async ([pit, car, yours, theirs]) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await serve(context, files);
    const page = await context.newPage(), text = async q => (await page.locator(q).allInnerTexts()).join(' ').replace(/\s+/g, ' ');
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date('2026-12-27T17:00Z') });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling);
    const id = await page.evaluate(() => D.games.find(g => g.h.ab == 'PIT').id), at = `Steelers ${pit}, Panthers ${car}: `;
    await go(page, 'nfl'); await page.click('.side[data-s=PIT]'); await go(page, 'card');
    await page.click(`[data-d=s${id}] .who2`); await page.click(`[data-d=s${id}] [data-u="2"]`);
    await page.clock.fastForward(4 * 3600e3);
    await page.evaluate(([id, a, h]) => { N.sc[id] = { a, h, p: 'FT', c: '', end: true }; draw() }, [id, car, pit]);
    ok(at + 'your units count the Steelers', (await text('.sum')).includes(yours), await text('.sum'));
    ok(at + 'the slip names the Steelers', /Steelers \+2\.5/.test(await text(`[data-d=s${id}]`)), await text(`[data-d=s${id}]`));
    ok(at + 'your record is yours and the board has its own', new RegExp(`You ${yours[2] == 'w' ? '1-0' : '0-1'} The board ${theirs}`).test(await text('.sum')), await text('.sum'));
    await go(page, 'lean');
    ok(at + "the board's record counts the Panthers", (await text('#list')).includes('the board is ' + theirs), await text('#list'));
    await go(page, 'review');
    ok(at + 'Review names the Steelers', /Steelers \+2\.5/.test(await text('#list')) && !/Panthers −2\.5/.test(await text('#list')), (await text('#list')).slice(0, 300));
    await context.close();
  }));
  return failed;
}

(async () => {
  const browser = await chromium.launch();
  let failed = await check(browser, wrong ? planted : {}, true);
  if (!wrong) {
    const caught = await check(browser, planted, false);
    console.log(caught ? 'ok  ' : 'FAIL', `the check catches a record that counts the wrong team (${caught} ways)`);
    if (!caught) failed++;
  }
  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
