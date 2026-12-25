// You pick the Steelers against the board's Panthers, and every place that names or counts your pick has to agree.
// Run: node tests/record.js            passes
//      node tests/record.js --wrong    runs a copy of the board whose record counts the other team, which has to fail
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { HOST, serve, go } = require('./serve.js');
const wrong = process.argv.includes('--wrong');
const board = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const files = {};
if (wrong) {
  const was = 'function entries(games=D.games,d=P,live=N.sc){return games.map(g=>{const p=readPick(d,g);if(!p)return;';
  if (!board.includes(was)) throw Error('--wrong no longer finds where the record reads your picks');
  files['index.html'] = board.replace(was, was.replace('const p=', 'let p=') + "if(p.side=='PIT')p={...p,side:'CAR',number:p.number==null?null:-p.number};");
}

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
  await Promise.all([[27, 20, '1-0, 2 units won', '0-1'], [20, 27, '0-1, 0 units won', '1-0'], [20, 22, '1-0, 2 units won', '0-1']].map(async ([pit, car, yours, theirs]) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await serve(context, files);
    const page = await context.newPage(), text = async q => (await page.locator(q).allInnerTexts()).join(' ').replace(/\s+/g, ' ');
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date('2026-12-27T17:00Z') });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling);
    const id = await page.evaluate(() => D.games.find(g => g.h.ab == 'PIT').id), at = `Steelers ${pit}, Panthers ${car}: `;
    await go(page, 'nfl'); await page.click('.side[data-s=PIT]'); await go(page, 'card');
    await page.click(`[data-d=s${id}] [data-u="2"]`);
    await page.click(`[data-d=s${id}] [data-x=in]`);
    await page.clock.runFor(4 * 3600e3);
    await page.evaluate(([id, a, h]) => { N.sc[id] = { a, h, p: 'FT', c: '', end: true }; draw() }, [id, car, pit]);
    ok(at + 'your record counts the Steelers', (await text('.tally')).includes('You ' + yours), await text('.tally'));
    ok(at + "the board's record counts the Panthers", (await text('.tally')).includes('The board ' + theirs), await text('.tally'));
    ok(at + 'the slip names the Steelers', /Steelers \+2\.5/.test(await text(`[data-d=s${id}]`)), await text(`[data-d=s${id}]`));
    await go(page, 'review');
    ok(at + 'Review names the Steelers', /Steelers \+2\.5/.test(await text('#list')) && !/Panthers −2\.5/.test(await text('#list')), (await text('#list')).slice(0, 300));
  }));
  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
