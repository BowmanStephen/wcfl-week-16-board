// Reaches every state on the maps in docs/flows/card.md, find.md, live.md and review.md, on the real page with made-up feeds.
//   node tests/flows.js          each state shows the words the map says, and each map lists the same states as this file
// `see` is what only that state says. It's tried against the other states in its table too, so a check that would pass anywhere fails here.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { Moments: { THURSDAY, PLAYING, OVER }, week, id, entry, pick, final, kickoff, line, open } = require('./open.js');

// Saturday morning, when Thursday's lines are more than a day old, and Monday before the last three games.
const LATE = '2026-12-26T12:00:00Z', BEFORE_MONDAY = '2026-12-28T15:00:00Z', g = ab => `#g${id(ab)} .row`, a = ab => `#g${id(ab)}`;
const off = { 'weeks/16.json': JSON.stringify({ ...week, games: week.games.map(g => (g.id == id('CAR') ? { ...g, off: 'canceled' } : g)) }) };
const won = (ab, chance) => ({ ...entry(ab, 1), ...(chance && kickoff(ab, chance)) });
const tenUnits = Object.assign({}, entry('UNLV', 2), entry('CAR', 2), ...['UNC', 'KC', 'MINN', 'ATL', 'NYJ', 'TEN'].map(ab => entry(ab, 1)));
const carWins = final('CAR', 20, 3), carLoses = final('CAR', 3, 20), playing = (a, h, ab = 'CAR') => ({ scores: { [ab]: [a, h, 'Q2', '1:10'] } });
const even = Object.fromEntries(week.games.map(x => [x.h.ab, x.cs])), moved = { 'weeks/16.json': JSON.stringify({ ...week, games: week.games.map(x => x.id == id('CAR') ? { ...x, cs: 3.5 } : x) }) };
const slow = { 'weeks/index.json': '{"weeks":["15","16"]}', 'weeks/15.json': null };

// The season needs 30 graded picks before it says anything, so an earlier week lends its games.
const earlier = { ...week, title: 'Week 15', games: week.games.map(x => ({ ...x, t: new Date(new Date(x.t) - 6048e5).toISOString() })) };
const many = Object.assign({}, ...week.games.map(x => ({ ['pick:' + x.id]: x.h.ab, ['more:' + x.id]: { side: x.h.ab, units: 1, reason: '', number: x.cs, at: 1 }, ['final:' + x.id]: [3, 40] })));
const lastWeek = { 'weeks/index.json': '{"weeks":["15","16"]}', 'weeks/15.json': JSON.stringify(earlier) };

const MAPS = {
  card: {
    'Page states': [
      ['No picks yet', { now: THURSDAY, view: 'card' }, /^No picks here The picks you've put in on Splash show here, with how each one is doing\. If your picks are on another device, open your private link here once and they show up\.$/],
      ['Put in from a link', { now: PLAYING, view: 'card', link: '#put=16/PIT+2.5x2,SF-3.5x2' }, /^2 picks put in from your link\. Undo 4 of 10/],
      ['Units left', { now: THURSDAY, view: 'card', save: entry('CAR', 2) }, /^2 of 10 2 to come 8 units left to use/],
      ['Ten used', { now: THURSDAY, view: 'card', save: tenUnits }, /^10 of 10 10 to come Open/],
      ['Ten, not a legal mix', { now: THURSDAY, view: 'card', save: { ...entry('CAR', 5), ...entry('KC', 5) } }, /Ten units, but these sizes aren't a legal mix/],
      ['Over ten', { now: THURSDAY, view: 'card', save: { ...tenUnits, ...entry('DET', 2) } }, /2 units over ten/],
      ['Just removed', { now: THURSDAY, view: 'card', save: entry('CAR', 2), tap: `${line('CAR')} .who2`, then: '[data-x=drop]' }, /^Removed Panthers\. Undo/],
      ['Some settled', { now: OVER, view: 'card', save: { ...entry('CAR', 2), ...carWins } }, /^You 1-0 The board \S+ 2 of 10 2 won.*Settled.*Review the week/],
    ],
    "One pick's states": [
      ['Open', { now: THURSDAY, view: 'card', save: entry('CAR', 2), at: line('CAR') }, /^CAR Panthers −2\.5 at Steelers, Sun 1 PM 2 units Half a point better than the market −3 Market 5\d\.\d% Books 5\d\.\d% Polymarket 5\d\.\d% Kalshi$/],
      ['Open, no units', { now: THURSDAY, view: 'card', save: entry('CAR', null), at: line('CAR') }, /Sun 1 PM Set units Half/],
      ['Being changed', { now: THURSDAY, view: 'card', save: entry('CAR', 2), tap: `${line('CAR')} .who2`, at: line('CAR') }, /Units 1 2 3 5 Number −½ −2\.5 \+½ See the game Remove Panthers/],
      ['Playing', { now: PLAYING, view: 'card', save: entry('CAR', 2), feeds: playing(10, 7), at: line('CAR') }, /CAR 10, PIT 7, Q2 1:10 Covering by 0\.5 2 units Chance to cover now: Polymarket \d+\.\d%$/],
      ['Playing, no score yet', { now: PLAYING, view: 'card', save: entry('CAR', 2), at: line('CAR') }, /started, no score yet/],
      ['Won, lost or pushed', { now: OVER, view: 'card', save: { ...entry('CAR', 2), ...carWins }, at: line('CAR') }, /CAR 20, PIT 3 Won 2 units/],
      ['Called off', { now: PLAYING, view: 'card', save: entry('CAR', 2), files: off, at: line('CAR') }, /Canceled 2 units/],
    ],
  },
  find: {
    'Page states': [
      ['Loading', { stuck: 'hang' }, /Loading the games/],
      ["Didn't load", { stuck: 'fail' }, /The games didn’t load.*Try again/],
      ['Edges, with some', { now: THURSDAY, view: 'best' }, /Your number beats the market.*of edge/],
      ['Edges, none', { now: LATE, view: 'best', feeds: { home: even } }, /Nothing is off the market right now/],
      ['Edges, old lines', { now: LATE, view: 'best', feeds: { down: true } }, /more than a day old, so they don't count/],
      ['Edges, closed', { now: OVER, view: 'best' }, /Every game has closed/, 'Markets, closed'],
      ['Markets', { now: THURSDAY, view: 'pm' }, /Gap is Polymarket against Kalshi/],
      ['Markets, closed', { now: OVER, view: 'pm' }, /Every game has closed/, 'Edges, closed'],
      ['What works', { now: THURSDAY, view: 'how' }, /Take numbers the market has left behind/],
    ],
    "One game's states": [
      ["The board's lean", { now: THURSDAY, view: 'nfl', at: g('CAR') }, /Lean CAR [\d.]+% to cover/, 'A lean the books turned on'],
      ['A lean the books turned on', { now: THURSDAY, view: 'nfl', feeds: { home: { PIT: -3 } }, tap: g('CAR'), at: `#g${id('CAR')}` }, /Lean: CAR −2\.5, 2 units, books like PIT now/],
      ['Your side, with the board', { now: THURSDAY, view: 'nfl', save: pick('CAR', 1), at: g('CAR') }, /Your CAR [\d.]+% to cover/, 'Your number, frozen'],
      ['Your side, against the board', { now: THURSDAY, view: 'nfl', save: pick('PIT', 1), at: g('CAR') }, /Your PIT [\d.]+%, board leans CAR/],
      ['Your number, frozen', { now: THURSDAY, view: 'nfl', save: entry('CAR', 1), files: moved, tap: g('CAR'), at: `#g${id('CAR')}` }, /Panthers −2\.5, market .*Splash has moved to −3\.5/],
      ['Closed', { now: PLAYING, view: 'nfl', at: g('CAR') }, /1:00 PM ET closed/],
    ],
  },
  live: {
    'Page states': [
      ['Nothing yet', { now: THURSDAY, view: 'live' }, /^Nothing is playing\. Wyoming at Tulane is next[^%]*$/],
      ['Others playing', { now: PLAYING, view: 'live' }, /Playing now/],
      ['Yours playing', { now: PLAYING, view: 'live', save: entry('CAR', 2), feeds: playing(10, 7) }, /Your picks, playing now.*Other live games/],
      ['Between games', { now: BEFORE_MONDAY, view: 'live' }, /Nothing is playing\. Army at Virginia Tech is next.*Finished/],
      ['All over', { now: OVER, view: 'live', save: { ...entry('CAR', 2), ...carWins } }, /Every game is over/],
    ],
    "One game's states": [
      ['Closed, no score', { now: PLAYING, view: 'live', at: g('CAR') }, /^1:00 PM ET closed$/],
      ['Covering', { now: PLAYING, view: 'live', save: entry('CAR', 2), feeds: playing(10, 7), at: a('CAR') }, /Your pick .*Covering by 0\.5/],
      ['Short', { now: PLAYING, view: 'live', save: entry('CAR', 2), feeds: playing(7, 10), at: a('CAR') }, /Your pick .*Short by 5\.5/],
      ['On the number', { now: PLAYING, view: 'live', save: entry('ATL', 1), feeds: playing(10, 7, 'TB'), at: a('ATL') }, /Your pick .*On the number/],
      ['Old score', { now: PLAYING, view: 'live', save: entry('CAR', 2), feeds: playing(10, 7), cut: 3, at: a('CAR') }, /CAR 10, PIT 7.*Score from 2:\d\d PM ET$/],
      ['Final', { now: PLAYING, view: 'live', save: { ...entry('CAR', 2), ...carWins }, at: g('CAR') }, /CAR 20, PIT 3 Your CAR −2\.5 Won/],
      ['Called off', { now: PLAYING, view: 'live', files: off, at: g('CAR') }, /CAR at PIT Canceled/],
      ['Over, no score', { now: OVER, view: 'live', at: g('CAR') }, /CAR at PIT No score/],
    ],
  },
  review: {
    'This week': [
      ['No picks', { now: THURSDAY, view: 'review' }, /No picks this week/],
      ['Nothing finished', { now: PLAYING, view: 'review', save: entry('CAR', 2), feeds: playing(10, 7) }, /Nothing has finished yet\. 1 pick is still to finish/],
      ['Partly finished', { now: OVER, view: 'review', save: { ...won('CAR', .55), ...carWins, ...entry('KC', 1) } }, /1 of 1 number was better.*You went 1-0.*1 pick is still to finish/],
      ['Finished', { now: OVER, view: 'review', save: { ...won('CAR', .55), ...carWins, ...won('NYJ', .55), ...final('NE', 3, 30), ...won('TEN', .45), ...final('TEN', 3, 30) } }, /2 of 3 numbers were better than even at kickoff\. You went 2-1.*Good numbers, and they got home/],
      ['Finished, no kickoff prices', { now: OVER, view: 'review', save: { ...won('CAR'), ...carWins } }, /1 unit won\. You went 1-0.*only the result to go on/],
      ['Only void', { now: OVER, view: 'review', save: entry('CAR', 2), files: off }, /Nothing to grade\. Your pick was called off/],
      ['Only pushes', { now: OVER, view: 'review', save: { ...won('ATL', .52), ...final('TB', 20, 17) } }, /You went 0-0-1(?!.*Saves as you type)/],
    ],
    "One pick's groups": [
      ['Good number, won', { now: OVER, view: 'review', save: { ...won('CAR', .55), ...carWins }, at: '.rvs' }, /Good number, won.*Panthers .*55\.0% at kickoff −2\.5 1 unit Won by 14\.5/],
      ['Good number, lost', { now: OVER, view: 'review', save: { ...won('CAR', .55), ...carLoses }, at: '.rvs' }, /Good number, lost.*Lost by 19\.5/],
      ['Lucky', { now: OVER, view: 'review', save: { ...won('CAR', .5), ...carWins }, at: '.rvs' }, /Lucky.*50\.0% at kickoff.*Won by 14\.5/],
      ['Wrong', { now: OVER, view: 'review', save: { ...won('CAR', .45), ...carLoses }, at: '.rvs' }, /Wrong.*Lost by 19\.5/],
      ['Push', { now: OVER, view: 'review', save: { ...won('ATL', .52), ...final('TB', 20, 17) }, at: '.rvs' }, /Push 1.*Falcons .*\+3 1 unit Push/],
      ['No kickoff price', { now: OVER, view: 'review', save: { ...won('CAR'), ...carWins }, at: '.rvs' }, /^No kickoff price 1/],
      ['Void', { now: OVER, view: 'review', save: entry('CAR', 2), files: off, at: '.rvs' }, /^Void 1.*Panthers .*Canceled/],
      ['Still to finish', { now: OVER, view: 'review', save: won('CAR', .55), at: '.rvs' }, /Still to finish 1.*No score yet/],
    ],
    Season: [
      ['Season, loading', { now: OVER, view: 'review', span: true, hang: true, files: lastWeek }, /Loading the season/],
      ["Season, didn't load", { now: OVER, view: 'review', span: true, files: slow }, /The earlier weeks didn’t load.*Try again/],
      ['Season, nothing finished', { now: OVER, view: 'review', span: true, save: { ...carWins, 'pick:401873155': 'DET' } }, /0-0 No finished picks yet.*The board 1-0/],
      ['Season, no picks in this browser', { now: OVER, view: 'review', span: true, save: carWins }, /No picks here If your picks are on another device, open your private link here once.*The board 1-0/],
      ['Season, too few', { now: OVER, view: 'review', span: true, save: { ...won('CAR', .55), ...carWins } }, /1 graded pick is too few to judge/],
      ['Season, enough', { now: OVER, view: 'review', span: true, save: many, last: many, files: lastWeek }, /^(?!.*too few).*50-0/],
    ],
  },
};

async function reach(browser, { stuck, cut, tap, then, span, hang, at = '#list', last, ...o }) {
  if (stuck) {
    const page = await browser.newPage();
    await page.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(__dirname, '..', u.pathname.slice(1) || 'index.html');
      if (u.pathname.startsWith('/weeks/')) return stuck == 'fail' ? r.abort() : null;
      return u.host == 'board.test' && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort() });
    await page.goto('http://board.test/');
    if (stuck == 'fail') await page.waitForSelector('.noload');
    const text = (await page.locator('#list').innerText()).replace(/\s+/g, ' ');
    await page.close();
    return { text, errors: [] };
  }
  const b = await open(browser, { ...o, view: undefined });
  try {
    if (last) { await b.page.evaluate(s => localStorage.setItem('wcfl-week-15', s), JSON.stringify(last)); await b.load() }
    if (hang) await b.page.route('**/weeks/15.json', () => {});
    await b.go(o.view);
    if (cut) { b.feeds.down = true; await b.pass(cut * 60e3) }
    if (tap) await b.tap(tap);
    if (then) await b.tap(then);
    if (span) { await b.tap('[data-span=season]'); if (!hang) await b.page.waitForFunction(() => past || pastBad) }
    return { text: (await b.text(at)).trim(), errors: b.errors };
  } finally { await b.close() }
}

(async () => {
  const browser = await chromium.launch(), got = {};
  const all = Object.entries(MAPS).flatMap(([map, tables]) => Object.entries(tables).flatMap(([table, L]) => L.map(([name, how, see, twin]) => ({ map, table, name, how, see, twin }))));
  const queue = [...all];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let s; (s = queue.shift());) got[s.map + s.name] = await reach(browser, s.how).catch(e => ({ text: '', errors: [e.message.split('\n')[0]] })) }));
  await browser.close();

  let bad = 0;
  const ok = (name, right, why) => { if (!right) bad++; console.log(right ? 'ok  ' : 'FAIL', name, right ? '' : why) };
  for (const s of all) {
    const { text, errors } = got[s.map + s.name];
    const also = all.filter(x => x != s && x.map == s.map && x.table == s.table && x.name != s.twin && s.see.test(got[x.map + x.name].text)).map(x => x.name);
    ok(`${s.map}: ${s.name}`, s.see.test(text) && !errors.length && !also.length, also.length ? `the same words show in: ${also}` : errors.join() || text.slice(0, 300));
  }
  for (const map in MAPS) {
    const doc = fs.readFileSync(path.join(__dirname, `../docs/flows/${map}.md`), 'utf8');
    const rows = [...doc.matchAll(/^\| (?!State \|)([^|-][^|]*?) \|/gm)].map(m => m[1]), here = all.filter(s => s.map == map).map(s => s.name);
    ok(`docs/flows/${map}.md lists the same states`, String(rows) == String(here), `only on the map: ${rows.filter(r => !here.includes(r))}. Only here: ${here.filter(r => !rows.includes(r))}`);
  }
  console.log(bad ? `${bad} failed` : 'All right');
  process.exitCode = bad ? 1 : 0;
})();
