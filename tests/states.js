// Takes a phone and a desktop picture of each state in docs/flows/card.md, and checks the headline each one opens with.
// Run: node tests/states.js (add --dark for dark), then look in tests/shots/card
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { HOST, serve, go } = require('./serve.js');
const Rules = require('../rules.js');
const week = require('../weeks/16.json');
const out = path.join(__dirname, 'shots/card');
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab);

// {team: [units, number once it's in]}
const leans = { UNC: [1], MINN: [1], CAR: [2], ATL: [1], NYJ: [1], TEN: [1], KC: [2] };
const saturday = { UNC: [1, -6.5], MINN: [1, 3.5] }, thursday = '2026-12-25T05:00Z';
const ten = { ...leans, KC: [3] }, allIn = Object.fromEntries(Object.entries(ten).map(([ab, [u]]) => [ab, [u, game(ab).h.ab == ab ? game(ab).cs : -game(ab).cs]]));
const states = [
  ['01-hour', '2026-12-27T17:20Z', { ...ten, ...saturday, ATL: [1, 3] }, /^Panthers and Jets aren't in on Splash/],
  ['02-missed', '2026-12-27T18:30Z', { ...ten, ...saturday, ATL: [1, 3] }, /^Missed: Panthers −2\.5/],
  ['03-over', thursday, { ...ten, CAR: [3] }, /^Make Panthers a 2/],
  ['04-wrong-mix', thursday, { ...ten, CAR: [1] }, /^Make Panthers a 2/],
  ['05-too-few', '2026-12-28T20:00Z', { ...saturday, CAR: [1, -2.5], ATL: [1, 3], NYJ: [1, 2.5], ARIZ: [1] }, /^Make Arizona a 3 and add a 2/],
  ['06-cant-reach-ten', '2026-12-28T20:00Z', saturday, /^This card can't reach ten/],
  ['07-empty', thursday, {}, /^Start with the board's leans/],
  ['08-under-ten', thursday, { UNC: [1], CAR: [2] }, /^Next lean/],
  ['08-one-short', thursday, leans, /^Finish your card/],
  ['09-ten', thursday, ten, /^Next to put in/],
  ['10-all-in', thursday, allIn, /^All in/],
];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  await Promise.all([['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['desktop', { viewport: { width: 1280, height: 800 } }]].map(async ([size, options]) => {
    for (const [name, time, picks, headline] of states) {
      const save = {};
      for (const [ab, pick] of Object.entries(picks)) Object.assign(save, { ['pick:' + game(ab).id]: ab, ['more:' + game(ab).id]: { side: ab, units: pick[0], reason: '', number: pick[1] ?? null, at: pick[1] == null ? null : Date.parse(game(ab).t) - 9e5 } });
      const context = await browser.newContext({ ...options, colorScheme: process.argv.includes('--dark') ? 'dark' : 'light', reducedMotion: 'reduce', timezoneId: 'America/Chicago' });
      await serve(context);
      await context.addInitScript(s => localStorage.setItem('wcfl-week-16', s), JSON.stringify(save));
      const page = await context.newPage(), problems = [];
      page.on('pageerror', e => problems.push(e.message));
      await page.clock.install({ time: new Date(time) });
      await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling); await go(page, 'card');
      const got = await page.locator('.hl h2').innerText().catch(() => 'no headline');
      if (!headline.test(got)) problems.push('says: ' + got);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('scrolls sideways');
      await page.screenshot({ path: path.join(out, `${name}-${size}.png`) });
      if (problems.length) failed++;
      console.log(problems.length ? 'FAIL' : 'ok  ', name, size, problems.join('; '));
      await context.close();
    }
  }));

  // The whole way through: from an empty card to all in, pressing only the headline's main button.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await serve(context);
  const page = await context.newPage(), check = (name, right, got) => { if (!right) failed++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : JSON.stringify(got)) };
  page.on('pageerror', e => check('no page error', false, e.message));
  await page.clock.install({ time: new Date(thursday) });
  await page.goto(HOST + '/'); await page.waitForFunction(() => WEEK && !polling); await go(page, 'card');
  const seen = [];
  for (let i = 0; i < 40; i++) {
    const title = await page.locator('.hl h2').innerText();
    if (title != seen.at(-1)) seen.push(title);
    const main = page.locator('.le .inb:not(.gh)').first(), next = page.locator('.hl .go');
    if (title == 'All in') break;
    await (await next.count() ? next : main).tap();
    await page.clock.runFor(500); // the board ignores a second tap this soon
  }
  check('one button at a time gets from empty to all in', seen.join(' > ') == "Start with the board's leans > Next lean > Finish your card > Next to put in > All in", seen);
  const kept = await page.evaluate(() => mine().map(myPick));
  check('ten units, every number locked', Rules.card(kept.map(p => p.units)).state == 'complete' && kept.every(p => p.number != null), kept);
  await page.evaluate(() => { for (const g of D.games) g.cs += 2; draw() });
  check('and they stay locked when Splash moves', JSON.stringify(await page.evaluate(() => mine().map(g => yours(g, myPick(g).side)))) == JSON.stringify(kept.map(p => (p.number > 0 ? '+' : '\u2212') + Math.abs(p.number))));

  // Each shared part with nothing handed to it, in a place of its own so a price check can't redraw it away.
  const blank = await page.evaluate(() => { const L = document.querySelector('#list').parentElement.appendChild(document.createElement('div')); L.id = 'blank'; L.innerHTML = `<div class="hl">${Parts.tile()}${Parts.gap()}<div class="cov">${Parts.price()}</div>${Parts.meter()}<p>${Parts.kickoff()}</p></div>`; return L.innerText.replace(/\s+/g, ' ') });
  check('parts read well with nothing in them', !/undefined|NaN|null/.test(blank) && ['No pick yet', 'no line', 'No price yet', '0 of 10', 'Every game has closed.'].every(t => blank.includes(t)), blank);
  await page.locator('#blank .hl').screenshot({ path: path.join(out, 'parts-blank.png') });
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
