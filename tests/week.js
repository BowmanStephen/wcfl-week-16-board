// Opening a week: a new week is only a file, picks stay with their week, and a file that won't load can be tried again.
// Run: node tests/week.js
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { HOST, serve, go } = require('./serve.js');

const root = path.join(__dirname, '..');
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
    await serve(context, files);
    const page = await context.newPage();
    page.on('pageerror', e => ok('no page error', false, e.message));
    await page.clock.install({ time: NOW });
    const open = async (query = '') => { await page.goto(HOST + '/' + query); await page.waitForSelector('article, .li, .none, [data-retry]') };
    return { page, open };
  }
  const tabs = async page => (await go(page, 'all'), page.$$eval('#sub button', bs => bs.map(b => b.dataset.f)));

  for (const width of [390, 1280]) {
    const { page, open } = await board(withWeek17, width);
    await open();
    ok(`the latest week opens at ${width}`, await page.textContent('h1') == 'WCFL Week 17 board' && await page.title() == 'WCFL Week 17 board', await page.textContent('h1'));
    ok('a week with no college games has no College tab', !(await tabs(page)).includes('cfb'), await tabs(page));
    ok('a week with no Kalshi markets says nothing about Kalshi feeds', !(await page.innerText('#feeds')).includes('Kalshi'), await page.innerText('#feeds'));
    for (const tab of await tabs(page)) {
      await go(page, tab);
      if (tab == 'all') {
        ok('it has its two games', await page.locator('article').count() == 2);
        for (const row of await page.$$('[data-open]')) await row.click();
      }
    }
    await go(page, 'nfl');
    await page.click('[data-s=CAR]');
    ok('a pick can be made', await page.evaluate(() => mine().length) == 1);

    await open('?week=16');
    ok('an earlier week still opens', await page.textContent('h1') == 'WCFL Week 16 board', await page.textContent('h1'));
    ok("Week 17's pick isn't in Week 16", /No picks here/.test(await page.innerText('#list')), await page.innerText('#list'));
    await go(page, 'nfl');
    await page.click('[data-s=KC]');
    await open();
    ok("Week 16's pick isn't in Week 17", /Panthers/.test(await page.innerText('#list')) && !/Chiefs/.test(await page.innerText('#list')), await page.innerText('#list'));
    await open('?week=nope');
    ok('an unknown week opens the latest', await page.textContent('h1') == 'WCFL Week 17 board');
    await page.context().close();
  }

  {
    const { page, open } = await board({});
    await page.addInitScript(() => localStorage.setItem('wcfl-week-16', JSON.stringify({ 'pick:401873144': 'CAR' })));
    await open();
    ok('picks saved before weeks had files still load', /Panthers −2\.5/.test(await page.innerText('#list')), await page.innerText('#list'));
  }

  for (const missing of ['weeks/index.json', 'weeks/16.json']) {
    const files = { [missing]: null }, { page, open } = await board(files);
    await open();
    ok(`says so when ${missing} won't load`, /didn’t load/.test(await page.innerText('#list')), await page.innerText('#list'));
    await page.click('[data-retry]');
    await page.waitForSelector('[data-retry]');
    delete files[missing];
    await page.click('[data-retry]');
    await page.waitForSelector('.none');
    await go(page, 'all'); ok('trying again opens the board', await page.locator('article').count() > 8);
  }

  // Just after a merge a browser can still hold an older card.js. This needs a real server, because a routed page has no cache to go stale.
  const offline = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
  await Promise.all([true, false].map(async fixed => {
    let asked = 0, loads = 0, cut = 0;
    const server = http.createServer((q, r) => {
      const name = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html', file = path.join(root, name), old = name == 'card.js' && (!asked++ || !fixed);
      if (!fs.existsSync(file)) return r.writeHead(404).end();
      const body = fs.readFileSync(file);
      r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }[path.extname(name)] || 'font/woff2', 'cache-control': 'max-age=600' });
      const send = old ? Buffer.from(String(body).replace('function takeLink', 'function notThereYet')) : body;
      if (name != 'card.js' || asked < 2) return r.end(send);
      // The new copy arrives slowly: its start now, the rest later.
      r.on('close', () => { if (!r.writableFinished) cut++ });
      r.write(send.subarray(0, 1000));
      return setTimeout(() => r.end(send.subarray(1000)), 700);
    });
    await new Promise(done => server.listen(0, '127.0.0.1', () => done()));
    const page = await offline.newPage(); page.on('load', () => loads++); page.setDefaultTimeout(8000);
    await page.clock.install({ time: NOW });
    await page.goto(`http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/?week=16#put=16/PIT+2.5x2,SF-3.5x2`);
    await page.waitForSelector(fixed ? '.li' : '.noload').catch(() => 0);
    const text = await page.innerText('#list');
    if (fixed) ok('an old script beside a new page is fetched again, and the link still works', /2 picks put in from your link/.test(text) && loads == 2 && !cut, [loads, asked, cut, text]);
    else ok('if that does not help it says so, after one try', /The board didn’t load/.test(text) && loads == 2, [loads, asked, text]);
    await page.close(); server.closeAllConnections(); server.close();
  }));
  await offline.close();

  await browser.close();
  console.log(failed ? failed + ' failed' : 'All right');
  process.exitCode = failed ? 1 : 0;
})();
