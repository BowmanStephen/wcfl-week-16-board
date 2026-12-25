// Opening a week: a new week is only a file, picks stay with their week, and a file that won't load can be tried again.
// Run: node tests/week.js
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const HOST = 'http://week.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const NOW = new Date('2026-12-25T05:00:00Z');
const week16 = JSON.parse(fs.readFileSync(path.join(root, 'weeks/16.json')));

// Week 17 is a copy of Week 16 with two of its NFL games, no college games and no Kalshi markets.
const two = week16.games.filter(g => ['CAR', 'SF'].includes(g.a.ab));
const only = o => Object.fromEntries(two.map(g => [g.id, o[g.id]]));
const week17 = {
  ...week16, title: 'Week 17', games: two, history: only(week16.history), kalshi: undefined, kalshiAt: undefined,
  markets: Object.fromEntries(two.map(g => [g.id, { ...week16.markets[g.id], k: undefined }])),
};
const withWeek17 = { 'weeks/index.json': JSON.stringify({ weeks: ['16', '17'] }), 'weeks/17.json': JSON.stringify(week17) };

let failed = 0;
const ok = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };

(async () => {
  const browser = await chromium.launch();
  async function board(files, width = 1280) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url()), name = url.pathname.slice(1) || 'index.html';
      if (url.origin != HOST) return route.abort();
      if (name in files) return files[name] == null ? route.abort() : route.fulfill({ body: files[name], contentType: TYPES[path.extname(name)] });
      const file = path.join(root, name);
      return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(name)] }) : route.fulfill({ status: 404 });
    });
    const page = await context.newPage();
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: NOW });
    const open = async (query = '') => { await page.goto(HOST + '/' + query); await page.waitForSelector('article, .unit, [data-retry]') };
    return { page, open };
  }
  const tabs = page => page.$$eval('#nav button', bs => bs.map(b => b.dataset.f));

  for (const width of [390, 1280]) {
    const { page, open } = await board(withWeek17, width);
    await open();
    ok(`the latest week opens at ${width}`, await page.textContent('h1') == 'WCFL Week 17 board' && await page.title() == 'WCFL Week 17 board', await page.textContent('h1'));
    ok('a week with no college games has no College tab', !(await tabs(page)).includes('cfb'), await tabs(page));
    ok('a week with no Kalshi markets says nothing about Kalshi feeds', !(await page.innerText('#feeds')).includes('Kalshi'), await page.innerText('#feeds'));
    for (const tab of await tabs(page)) {
      await page.click(`[data-f=${tab}]`);
      if (tab == 'all') {
        ok('it has its two games', await page.locator('article').count() == 2);
        for (const row of await page.$$('[data-open]')) await row.click();
      }
    }
    await page.click('[data-f=nfl]');
    await page.click('[data-s=CAR]');
    ok('a pick can be made', /1 picked/.test(await page.innerText('#txt')), await page.innerText('#txt'));

    await open('?week=16');
    ok('an earlier week still opens', await page.textContent('h1') == 'WCFL Week 16 board', await page.textContent('h1'));
    ok("Week 17's pick isn't in Week 16", !/CAR/.test(await page.innerText('#txt')) && await page.evaluate(() => !picked().length));
    await page.click('[data-f=nfl]');
    await page.click('[data-s=KC]');
    await open();
    ok("Week 16's pick isn't in Week 17", await page.evaluate(() => picked().map(g => P['pick:' + g.id]).join()) == 'CAR', await page.innerText('#txt'));
    await open('?week=nope');
    ok('an unknown week opens the latest', await page.textContent('h1') == 'WCFL Week 17 board');
    await page.context().close();
  }

  {
    const { page, open } = await board({});
    await page.addInitScript(() => localStorage.setItem('wcfl-week-16', JSON.stringify({ 'pick:401873144': 'CAR' })));
    await open();
    ok('picks saved before weeks had files still load', /CAR/.test(await page.innerText('#txt')), await page.innerText('#txt'));
  }

  for (const missing of ['weeks/index.json', 'weeks/16.json']) {
    const files = { [missing]: null }, { page, open } = await board(files);
    await open();
    ok(`says so when ${missing} won't load`, /didn’t load/.test(await page.innerText('#list')), await page.innerText('#list'));
    ok('no empty picks bar behind it', !await page.isVisible('#slip'));
    await page.click('[data-retry]');
    await page.waitForSelector('[data-retry]');
    delete files[missing];
    await page.click('[data-retry]');
    await page.waitForSelector('.unit');
    ok('trying again opens the board', await page.locator('.unit').count() == 8);
  }

  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
