// The small fixes: the picks bar, tiny screens, the keyboard, and minus signs.
// Run: node tests/small.js
const { chromium } = require('playwright');
const { HOST, serve, go } = require('./serve.js');
const week = require('../weeks/16.json');

const id = Object.fromEntries(week.games.flatMap(g => [[g.a.ab, g.id], [g.h.ab, g.id]]));
let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

(async () => {
  const browser = await chromium.launch();
  async function board(width, scheme = 'light') {
    const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', colorScheme: scheme });
    await serve(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }));
    const page = await context.newPage();
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: new Date('2026-12-25T05:00:00Z') });
    await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling);
    return page;
  }
  await Promise.all([320, 390].map(async width => {
    const page = await board(width);
    for (const view of ['card', 'best', 'all', 'nfl', 'cfb', 'pm', 'how', 'live', 'review']) {
      await go(page, view);
      const row = page.locator('[data-open][aria-expanded=false]').first();
      if (await row.count()) await row.click();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(`no sideways scroll on ${view} at ${width}`, wide <= width, wide);
    }
  }));

  const page = await board(1280);
  ok('no bar before the first pick', !await page.locator('#slip').isVisible());
  await go(page, 'nfl');
  const side = page.locator('[data-s=CAR]');
  await side.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const y = (await side.boundingBox()).y;
  await side.click();
  ok('the first pick brings it in without a shift', await page.locator('#slip').isVisible() && (await side.boundingBox()).y == y);
  ok('the page uses a true minus', /CAR −2\.5/.test(await page.innerText('#txt')), await page.innerText('#txt'));
  await page.click('#cp');
  ok('copied picks use a plain hyphen', /CAR -2\.5, 2 units$/.test(await page.evaluate(() => window.copied)), await page.evaluate(() => window.copied));

  await go(page, 'card');
  await page.focus(`[data-jump="${id.KC}"]`); await page.keyboard.press('Enter');
  ok('opening a tile moves focus to its game', await page.evaluate(() => document.activeElement.dataset.open) == id.KC);
  await page.locator(`details[data-d="${id.KC}-pm"] summary`).click();
  const chart = page.locator(`.ch[data-ch="${id.KC}"]`), says = () => chart.getAttribute('aria-valuetext');
  await chart.focus();
  const now = await says(); await page.keyboard.press('ArrowLeft'); const before = await says();
  await page.clock.runFor(65000);
  ok('arrow keys step through the chart, and an update leaves it there', before != now && await says() == before, [now, before, await says()]);

  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
