// Did the plan make it onto the board? One check for each thing the workflow page and the ticket board promised, on the real page with made-up feeds.
//   node tests/plan.js                 every promise. Exits 1 if one the board kept has broken, or a gap has been closed and this list is out of date
//   node tests/plan.js --break         breaks a copy of the board once for each promise, and exits 1 if any check misses it
//   node tests/plan.js --shots <dir>   also saves what each check was looking at, and results.json
// `is` says where a promise stands: made, changed (built another way on purpose), partly, missing or waiting (built, but not switched on).
// `see` has to be true for all of them. `gap` is the part that isn't there, and has to stay false until someone builds it.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { HOST, serve, go, settle } = require('./serve.js');
const Rules = require('../rules.js');
const week = require('../weeks/16.json');

const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const breaking = process.argv.includes('--break'), at = process.argv.indexOf('--shots'), shots = at > 0 && process.argv[at + 1];
const game = ab => week.games.find(g => g.a.ab == ab || g.h.ab == ab), id = ab => game(ab).id;
const number = ab => ab == game(ab).h.ab ? game(ab).cs : -game(ab).cs;

// Thursday before the first game, Sunday an hour before the 1 PM games, and the night after the last one.
const THURSDAY = '2026-12-24T19:00:00Z', SUNDAY = '2026-12-27T17:00:00Z', PLAYING = '2026-12-27T19:20:00Z', OVER = '2026-12-29T06:30:00Z';
const entry = (ab, units, reason = '', n = number(ab)) => ({ ['pick:' + id(ab)]: ab, ['more:' + id(ab)]: { side: ab, units, reason, number: n, at: 1 } });
const pick = (ab, units, reason = '') => ({ ['pick:' + id(ab)]: ab, ['more:' + id(ab)]: { side: ab, units, reason, number: null, at: null } });
const final = (ab, away, home) => ({ ['final:' + id(ab)]: [away, home] });
const kickoff = (ab, chance) => { const home = ab == game(ab).h.ab; return { ['kick:' + id(ab)]: { number: home ? number(ab) : -number(ab), home: home ? chance : 1 - chance, at: Date.parse(game(ab).t) - 30000 } } };
const line = ab => `[data-d=s${id(ab)}]`;

// Opens the board. `feeds.home` moves a home team's market line, `feeds.scores` is [away, home, period, clock] by away team, and `feeds.down` cuts everything.
async function open(browser, { now, save = {}, feeds = {}, files = {}, width = 390, link = '', view }) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', deviceScaleFactor: shots ? 2 : 1 });
  await serve(context, files);
  const head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const feed = (url, make) => context.route(url, route => feeds.down ? route.abort() : route.request().method() == 'OPTIONS' ? route.fulfill({ status: 204, headers: head }) : route.fulfill({ headers: head, json: make(new URL(route.request().url())) }));
  await feed('https://clob.polymarket.com/**', () => Object.fromEntries(week.games.flatMap(g => {
    const m = week.markets[g.id], h = week.history[g.id];
    return [[m.w, String(h.h.at(-1)[1] / 1000)], ...m.c.map(([spread, token, home]) => { const p = (h.c.find(r => r[0] == spread)?.[1] ?? 500) / 1000; return [token, String(home ? p : 1 - p)] })];
  })));
  await feed('https://gamma-api.polymarket.com/**', url => ({ events: url.searchParams.getAll('slug').flatMap(slug => {
    const g = week.games.find(g => week.markets[g.id].s == slug), s = g && feeds.scores?.[g.a.ab];
    return s ? [{ slug, score: `${s[0]}-${s[1]}`, period: s[2] || 'FT', elapsed: s[3] || '', live: !!s[2], ended: !s[2] }] : [];
  }) }));
  await feed('https://api.actionnetwork.com/**', url => ({ games: week.games.filter(g => week.bookTeams[g.h.ab] && (g.lg == 'NFL') == url.pathname.endsWith('/nfl')).map(g => {
    const n = feeds.home?.[g.h.ab] ?? g.mk, side = (side, value) => ({ side, value, odds: -110 });
    return { home_team_id: week.bookTeams[g.h.ab], start_time: g.t, markets: Object.fromEntries([68, 69, 71, 75, 79, 123].map(b => [b, { event: { spread: [side('home', n), side('away', -n)] } }])) };
  }) }));
  await context.addInitScript(s => { if (!localStorage.getItem('set')) { localStorage.setItem('set', 1); localStorage.setItem('wcfl-week-16', s) } Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }) }, JSON.stringify(save));
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date(now) });
  const ready = () => page.waitForFunction(() => WEEK && !polling && !News.busy);
  const b = {
    page, feeds, errors,
    load: async (link = '') => { await page.goto(HOST + '/' + link); await ready() },
    pass: async ms => { await page.clock.runFor(ms); await ready() },
    tap: async q => { await settle(page); await page.locator(q).first().click() },
    text: async (q = '#list') => (await page.locator(q).allInnerTexts()).join(' ').replace(/\s+/g, ' '),
    go: view => go(page, view),
    saved: () => page.evaluate(() => JSON.parse(localStorage.getItem('wcfl-week-16'))),
    // Whether something is on the screen without scrolling to it.
    inView: q => page.locator(q).first().evaluate(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 }),
    close: () => context.close(),
  };
  await b.load(link);
  if (view) await b.go(view);
  return b;
}

const week17 = () => {
  const g = { ...game('CAR'), id: '17-CAR', t: '2027-01-03T18:00Z' }, one = o => ({ '17-CAR': o[id('CAR')] });
  return { 'weeks/index.json': '{"weeks":["16","17"]}', 'weeks/17.json': JSON.stringify({ ...week, title: 'Week 17', games: [g], history: one(week.history), markets: one(week.markets), kalshi: {} }) };
};
const losing = { ...entry('CAR', 2, 'Right side of the 3'), ...kickoff('CAR', .553), ...final('CAR', 18, 20), ...entry('TEN', 1), ...kickoff('TEN', .56), ...final('TEN', 14, 28), ...entry('NYJ', 1, 'Home number'), ...kickoff('NYJ', .47), ...final('NYJ', 17, 24), ...pick('KC', 2), ...final('SF', 27, 20) };
const ten = { ...pick('UNLV', 2), ...pick('CAR', 2), ...pick('UNC', 1), ...pick('KC', 1), ...pick('MINN', 1), ...pick('ATL', 1), ...pick('NYJ', 1), ...pick('TEN', 1) };

const PROMISES = [
  // --- One pick, start to finish
  { id: 'lean', part: 'A pick\u2019s week', says: 'A lean belongs to the board until you take it, and it comes with a reason', tickets: ['leans'], is: 'made',
    open: { now: THURSDAY, view: 'card' }, shot: `[data-d=n${id('CAR')}]`, shotFirst: true, broken: ['card.js', "pi.state.change(d=>setPick(d,g,newPick(g,b.t)))},", '0},'],
    see: async b => { const row = `[data-d=n${id('CAR')}]`, was = await b.text(); await b.snap(row); const reason = await b.text(row); await b.tap(`${row} [data-x=take]`); return /The board leans/.test(was) && /better than the market/.test(reason) && /Panthers/.test(await b.text(line('CAR'))) } },
  { id: 'lean-moves', part: 'A pick\u2019s week', says: 'A lean can change with the market', tickets: [], is: 'missing', note: 'Leans are written into the week file on Thursday. When the market swings the other way, the board keeps leaning the old way.',
    open: { now: THURSDAY, feeds: { home: { PIT: -3 } }, view: 'nfl' }, shot: `#g${id('CAR')}`,
    see: async b => /past your number on PIT \+2\.5/.test(await b.text(`#g${id('CAR')}`)), gap: async b => !/Lean:? CAR/.test(await b.text(`#g${id('CAR')}`)) },
  { id: 'pick', part: 'A pick\u2019s week', says: 'A pick has your units and your reason, and both are still there after a refresh', tickets: ['save', 'reason', 'units'], is: 'made',
    open: { now: THURSDAY, view: 'nfl' }, shot: line('CAR'), broken: ['card.js', 'size(g,b){', 'size(g,b){return;'],
    see: async b => { await b.tap(`#g${id('CAR')} [data-s=CAR]`); await b.go('card'); await b.tap(`${line('CAR')} [data-u="3"]`); await b.page.locator(`${line('CAR')} [data-r]`).fill('Right side of the 3'); await b.pass(1000); await b.load(); await b.go('card');
      return await b.page.locator(`${line('CAR')} [data-u="3"][aria-pressed=true]`).count() == 1 && await b.page.locator(`${line('CAR')} [data-r]`).inputValue() == 'Right side of the 3' } },
  { id: 'entered', part: 'A pick\u2019s week', says: 'Marking a pick in on Splash locks your number, even if Splash moves later', tickets: ['enter'], is: 'made',
    open: { now: THURSDAY, save: pick('CAR', 2), view: 'card', files: {} }, shot: line('CAR'), broken: ['card.js', 'setPick(d,g,{number:contestNumber(g,p.side),', 'setPick(d,g,{number:null,'],
    see: async b => { await b.tap(`${line('CAR')} [data-x=in]`); const moved = structuredClone(week); moved.games.find(g => g.id == id('CAR')).cs = 4.5; b.files['weeks/16.json'] = JSON.stringify(moved); await b.load(); await b.go('card'); const t = await b.text(line('CAR')); return /Panthers −2\.5/.test(t) && /✓ In/.test(t) } },
  { id: 'live-pick', part: 'A pick\u2019s week', says: 'Once it kicks off, a pick shows the score and whether it\u2019s covering', tickets: ['tiles'], is: 'made',
    open: { now: PLAYING, save: entry('CAR', 2), feeds: { scores: { CAR: [10, 7, 'Q2', '1:10'] } }, view: 'card' }, shot: line('CAR'), broken: ['index.html', 'covering:n=>`Covering by', 'covering:n=>`Up by'],
    see: async b => /10.7, Q2 1:10.*Covering by 0\.5/.test(await b.text(line('CAR'))) },
  { id: 'graded', part: 'A pick\u2019s week', says: 'When the game ends, it\u2019s graded on your number', tickets: ['rules'], is: 'made',
    open: { now: OVER, save: entry('CAR', 2), feeds: { scores: { CAR: [20, 18] } }, view: 'card' }, shot: line('CAR'), broken: ['index.html', "lost:'Lost'", "lost:'Won'"],
    see: async b => /Final.*Lost/.test(await b.text(line('CAR'))) },
  { id: 'missed', part: 'A pick\u2019s week', says: 'A pick you never marked in is missed. It\u2019s not a loss, and you can settle it either way', tickets: ['warn', 'forgot'], is: 'made',
    open: { now: '2026-12-27T17:20:00Z', save: pick('CAR', 2), view: 'card' }, shot: '.hl', shotFirst: true, broken: ['rules.js', "'missed'", "'graded'"],
    see: async b => { const before = await b.text('.hl'); await b.pass(41 * 60e3); await b.snap('.hl'); const after = await b.text('.hl'); await b.tap('[data-x=forgot]'); await b.load(); await b.go('card'); return /isn't in on Splash.*kicks off in \d+ minutes/.test(before) && /Missed: Panthers.*It was in.*I forgot it/.test(after) && /You forgot it/.test(await b.text()) && !/You \d-\d/.test(await b.text('.tally')) } },

  // --- What the plan said was wrong
  { id: 'pick-word', part: 'What the plan said was wrong', says: '\u201cPick\u201d only ever means a side you took', tickets: ['leans'], is: 'made',
    open: { now: THURSDAY, view: 'nfl' }, shot: `#g${id('CAR')}`, broken: ['index.html', '"the board\'s lean"', '"your pick"'],
    see: async b => { const g = `#g${id('CAR')}`; await b.tap(`${g} .row`); const words = () => b.page.locator(`${g} .pm`).first().evaluate(e => e.textContent); const before = await words(); await b.tap(`${g} [data-s=PIT]`); const after = await words(); return /the board's lean/.test(before) && !/your pick/.test(before) && /your pick/.test(after) } },
  { id: 'record', part: 'What the plan said was wrong', says: 'Take Steelers +2.5, lose 24-10, and your record says 0-1 while the board\u2019s says 1-0', tickets: ['record'], is: 'made',
    open: { now: OVER, save: entry('PIT', 1), feeds: { scores: { CAR: [24, 10] } }, view: 'card' }, shot: '.tally', broken: ['index.html', 'state:x.state,units:x.p.units})));\nconst boardRecord', "state:x.state=='lost'?'won':x.state,units:x.p.units})));\nconst boardRecord"],
    see: async b => /You 0-1, 0 units won The board 1-0/.test(await b.text('.tally')) },
  { id: 'two-taps', part: 'What the plan said was wrong', says: 'The board\u2019s whole card goes to your clipboard in two taps', tickets: ['use', 'mix'], is: 'made',
    open: { now: THURSDAY, view: 'card' }, shot: '.tools', broken: ['card.js', '`${g.a.nm} at ${g.h.nm}: ${p.side} ${line(g,p.side)}, ${unitsOf(p.units)}`', '`${g.a.nm} at ${g.h.nm}: ${opp(g,p.side).ab} ${line(g,p.side)}, ${unitsOf(p.units)}`'],
    see: async b => { await b.tap('[data-take]'); await b.tap('[data-x=copy]'); const t = await b.page.evaluate(() => window.copied || ''); return t.split('\n').length == 8 && /CAR -2\.5, 2 units/.test(t) } },
  { id: 'copy-open', part: 'What the plan said was wrong', says: 'Games that have started drop out of the copy', tickets: ['copy'], is: 'made',
    open: { now: SUNDAY, save: { ...pick('UNLV', 1), ...pick('CAR', 2), ...pick('KC', 1) }, view: 'card' }, shot: '.tools', broken: ['card.js', 'const readyToMark=()=>', 'const readyToMark=()=>onCard().concat(mine().filter(shutAt))||'],
    see: async b => { await b.tap('[data-x=copy]'); const t = await b.page.evaluate(() => window.copied || ''); return t.split('\n').length == 2 && !/UNLV/.test(t) } },
  { id: 'best-rule', part: 'What the plan said was wrong', says: 'Your best rule sits on the games it fits, with the evidence one tap away', tickets: ['proof'], is: 'made',
    open: { now: THURSDAY, view: 'best' }, shot: `#g${id('UNLV')}`, broken: ['index.html', "if(x<1)return'';const [size", "if(x<9)return'';const [size"],
    see: async b => { const g = `#g${id('UNLV')}`; await b.tap(`${g} [data-proof]`); return /2 points past your number on UNLV.*3218-2715.*54\.2%.*opening lines, not contest lines/.test(await b.text(g)) && !await b.page.locator(`#g${id('KC')} [data-proof]`).count() } },
  { id: 'next-week', part: 'What the plan said was wrong', says: 'Next week is a new file, with no new code, and Week 16 picks stay in Week 16', tickets: ['week'], is: 'made',
    open: { now: '2027-01-02T18:00:00Z', save: entry('CAR', 2), files: week17(), view: 'card' }, shot: 'header', broken: ['index.html', "K='wcfl-week-'+week", "K='wcfl-week-16'"],
    see: async b => /Week 17/.test(await b.text('header')) && !await b.page.locator(line('CAR')).count() && await b.page.evaluate(() => Object.keys(P).length == 0) },
  { id: 'results', part: 'What the plan said was wrong', says: 'A win looks different from a loss', tickets: ['tiles'], is: 'made',
    open: { now: OVER, feeds: { scores: { SDSU: [25, 47], ILL: [24, 27], TB: [20, 17] } }, view: 'card' }, shot: '.units', broken: ['index.html', '<span class="mk ${s?s.state:\'\'}">', '<span class="mk">'],
    see: async b => await b.page.locator('.units .mk.won svg').count() == 1 && await b.page.locator('.units .mk.lost svg').count() == 1 && await b.page.locator('.units .mk.push svg').count() == 1 && /47.25/.test(await b.text(`[data-d=l${id('UNLV')}]`)) },
  { id: 'price-age', part: 'What the plan said was wrong', says: 'Every price shows how old it is', tickets: ['age'], is: 'partly', note: 'Every price in a game has its time. On Watch, an old sportsbook cover chance has none of its own. The time is on the market line beside it.',
    open: { now: SUNDAY, feeds: { down: true }, view: 'nfl' }, shot: `#g${id('CAR')} .cov`, shotFirst: true, broken: ['parts.js', "age ? `<small>", "0 ? `<small>"],
    see: async b => { const g = `#g${id('CAR')}`; await b.tap(`${g} .row`); await b.snap(`${g} .cov`); return (await b.page.locator(`${g} .cov`).first().locator('p').allInnerTexts()).every(t => /(Wed|Thu) \d+:\d\d/.test(t)) },
    gap: async b => { await b.go('watch'); return (await b.page.locator(`[data-d=w${id('CAR')}] .wc p`).allInnerTexts()).every(t => /(Wed|Thu) \d+:\d\d/.test(t)) } },
  { id: 'models', part: 'What the plan said was wrong', says: 'The market gap leads, and the models wait behind a tap', tickets: ['lead'], is: 'made',
    open: { now: THURSDAY, view: 'cfb' }, shot: `#g${id('UNC')}`, broken: ['index.html', "<summary>Injuries, models, form and takes</summary>", "</details><details open><summary>Injuries, models, form and takes</summary>"],
    see: async b => { const g = `#g${id('UNC')}`; await b.tap(`${g} .row`); const body = await b.text(`${g} .body`); return /Half a point better than the market/.test(body) && body.indexOf('Half a point') < body.indexOf('Sportsbooks') && !await b.page.locator(`${g} .ml`).isVisible() } },

  // --- Words and rules
  { id: 'words', part: 'Words and rules', says: 'Ten words, each with one meaning', tickets: ['words'], is: 'partly', note: '\u201cTake\u201d went the other way. The plan used it for what a writer or model says. The glossary now uses it for making a side your pick, while the game detail still says \u201ctakes\u201d for the writers.',
    see: () => ['Slate', 'Number', 'Market', 'Gap', 'Lean', 'Pick', 'Entry', 'Legal card', 'Take', 'Grade'].every(w => read('GLOSSARY.md').includes(`**${w}**`)) && /GLOSSARY\.md/.test(read('AGENTS.md')) && read('AGENTS.md').split('\n').length < 100,
    gap: () => !/form and takes/.test(read('index.html')) || /\*\*Take\*\*: [^\n]*(writer|model)/.test(read('GLOSSARY.md')) },
  { id: 'ten', part: 'Words and rules', says: 'A card is done only at exactly ten, in one of the three mixes, and never goes over', tickets: ['units', 'mix', 'bigger'], is: 'made',
    open: { now: THURSDAY, save: ten, view: 'card' }, shot: '.meter', broken: ['rules.js', '[2, 2, 1, 1, 1, 1, 1, 1]', '[2, 2, 2, 1, 1, 1, 1]'],
    see: async b => { const full = await b.text('.meter'), big = `${line('KC')} [data-u="3"]`; const shut = await b.page.locator(big).getAttribute('aria-disabled') == 'true'; await settle(b.page); await b.page.locator(big).click({ force: true }); return /10 of 10.*Your card is legal/.test(full) && shut && /10 of 10/.test(await b.text('.meter')) && [[2, 2, 1, 1, 1, 1, 1, 1], [3, 2, 1, 1, 1, 1, 1], [5, 1, 1, 1, 1, 1]].every(m => Rules.card(m).state == 'complete') && [[3, 3, 2, 2], Array(10).fill(1)].every(m => Rules.card(m).state != 'complete') } },
  { id: 'five', part: 'Words and rules', says: 'The 5 goes on once a season', tickets: ['units'], is: 'made',
    open: { now: THURSDAY, save: pick('CAR', 1), view: 'card' }, shot: line('CAR'), broken: ['card.js', 'if(d.super)delete d.super;else d.super=1', ''],
    see: async b => { const five = b.page.locator(`${line('CAR')} [data-u="5"]`), before = await five.getAttribute('aria-disabled'); await b.tap('[data-x=super]'); return before == null && await five.getAttribute('aria-disabled') == 'true' } },
  { id: 'undo', part: 'Words and rules', says: 'You can take a pick back out until its game kicks off', tickets: ['edit', 'left'], is: 'made',
    open: { now: SUNDAY, save: entry('CAR', 2), view: 'card' }, shot: line('CAR'), shotFirst: true, broken: ['card.js', 'out(g){if(canEdit(g))', 'out(g){if(0)'],
    see: async b => { await b.snap(line('CAR')); await b.tap(`${line('CAR')} [data-x=out]`); return (await b.saved())['more:' + id('CAR')].number === null && /Not in yet/.test(await b.text()) } },

  // --- The places
  { id: 'places', part: 'The places', says: 'Eight tabs become four places', tickets: ['tabs'], is: 'changed', note: 'There are five. You asked for a board that watches prices and news, so Watch went in front.',
    open: { now: THURSDAY }, shot: 'nav', broken: ['index.html', "['how']", '[]'], brokenAs: ["'pm','how']", "'pm']"],
    see: async b => { const nav = await b.text('nav'); await b.go('all'); const sub = await b.text('#sub'); return /^Watch Find Card Live( \S+)? Review$/.test(nav.trim()) && ['Edges', 'All', 'NFL', 'College', 'Live markets', 'What works'].every(t => sub.includes(t)) } },
  { id: 'opens', part: 'The places', says: 'Before kickoff, it opens on Find, then on Card once you have picks', tickets: ['tabs'], is: 'changed', note: 'It opens on Watch before kickoff, with your card\u2019s games listed first.',
    open: { now: THURSDAY, save: pick('CAR', 2) }, shot: '#list', broken: ['index.html', "?'card':'watch'", "?'card':'card'"],
    see: async b => await b.page.evaluate(() => f) == 'watch' && (await b.text()).indexOf('Panthers') < (await b.text()).indexOf('Eagles') },
  { id: 'opens-live', part: 'The places', says: 'It opens on Live while one of your games is on, and on Review after your last one', tickets: ['tabs'], is: 'made',
    open: { now: PLAYING, save: entry('CAR', 2), feeds: { scores: { CAR: [10, 7, 'Q2', '1:10'] } } }, shot: '#list', shotFirst: true, broken: ['index.html', "==2)?'review'", "==2)?'card'"],
    see: async b => { const live = await b.page.evaluate(() => f); await b.snap('#list'); b.feeds.scores.CAR = [24, 10]; await b.pass(10000); await b.load(); return live == 'live' && await b.page.evaluate(() => f) == 'review' } },
  { id: 'links', part: 'The places', says: 'Every place and game has its own link, and Back works', tickets: ['link'], is: 'made',
    open: { now: THURSDAY, link: '#find/nfl/CAR-PIT' }, shot: `#g${id('CAR')} .row`, broken: ['index.html', 'function readLink(){', 'function readLink(){return null;'],
    see: async b => { const opened = await b.page.locator(`#g${id('CAR')} .body`).count(); await b.go('card'); await b.page.goBack(); return opened == 1 && await b.page.evaluate(() => f) == 'nfl' } },

  { id: 'rank', part: 'Find', says: 'Games are ranked by how far the market has moved past your number', tickets: ['rank', 'rows'], is: 'made',
    open: { now: THURSDAY, view: 'best' }, shot: '#list', broken: ['index.html', 'x:Math.abs(x)}', 'x:9-Math.abs(x)}'],
    see: async b => { const L = await b.page.evaluate(() => [...document.querySelectorAll('#list article')].map(a => edgeOf(D.games.find(g => 'g' + g.id == a.id)).x)); return /Your number beats the market/.test(await b.text()) && await b.page.locator('#list article').first().getAttribute('id') == 'g' + id('UNLV') && L[0] > L.at(-1) && L.every((x, i) => !i || x <= L[i - 1]) } },
  { id: 'league', part: 'Find', says: 'League is a filter', tickets: ['tabs'], is: 'made',
    open: { now: THURSDAY, view: 'cfb' }, shot: '#sub', broken: ['index.html', "g=>g.lg=='CFB'", '()=>1'],
    see: async b => await b.page.evaluate(() => [...document.querySelectorAll('#list article')].every(a => D.games.find(g => 'g' + g.id == a.id).lg == 'CFB')) && await b.page.locator('#list article').count() > 3 },
  { id: 'fresh-lines', part: 'Find', says: 'Sportsbook lines refresh by themselves', tickets: ['fresh', 'lines'], is: 'made',
    open: { now: THURSDAY, view: 'nfl' }, shot: `#g${id('CAR')} .body`, broken: ['index.html', 'g.mk=tied.includes(g.mk)?g.mk:', 'tied.includes(g.mk)?g.mk:'],
    see: async b => { const g = `#g${id('CAR')}`; await b.tap(`${g} .row`); const was = await b.text(`${g} .gap`); b.feeds.home = { PIT: 3.5 }; await b.pass(70000); return /Half a point better.*market −3/.test(was) && /1 point better.*market −3\.5/.test(await b.text(`${g} .gap`)) } },

  { id: 'one-thing', part: 'Card', says: 'One headline says what to do next', tickets: ['headline'], is: 'made',
    open: { now: '2026-12-27T17:20:00Z', save: { ...pick('CAR', 2), ...pick('UNC', 1) }, view: 'card' }, shot: '.hl', broken: ['rules.js', "return 'hour'", "return 'ten'"],
    see: async b => await b.page.locator('.hl').count() == 1 && await b.page.locator('.hl .go').count() == 1 && /Panthers isn't in on Splash|Panthers aren't in on Splash/.test(await b.text('.hl')) },
  { id: 'in-view', part: 'Card', says: 'Units left and the next kickoff stay in view while you choose', tickets: ['warn'], is: 'partly', note: 'Both are at the top of Card, and neither stays put. Scroll down on a phone and they\u2019re gone.',
    open: { now: THURSDAY, save: pick('CAR', 2), view: 'card' }, shot: null, shotFirst: true, broken: ['index.html', "`Put ${nameOf", "`Get ${nameOf"],
    see: async b => { const top = await b.text('#next'), units = await b.text('.meter'); await b.page.evaluate(() => scrollTo(0, 900)); await b.snap(null); return /Put Panthers in within/.test(top) && /8 units left/.test(units) },
    gap: async b => await b.inView('#next') && await b.inView('.meter') },

  { id: 'danger', part: 'Live', says: 'Your entries come first, with the closest to flipping on top', tickets: ['danger', 'order'], is: 'made',
    open: { now: PLAYING, save: { ...entry('ATL', 1), ...entry('CAR', 2), ...pick('NO', 1) }, feeds: { scores: { CAR: [10, 7, 'Q2', '1:10'], TB: [3, 17, 'Q2', '2:00'], ARI: [0, 1, 'Q2', '4:02'] } }, view: 'live' }, shot: '#list', broken: ['index.html', 'mine?s?.m==null?99:Math.abs(s.m):0', 'mine?s?.m==null?99:-Math.abs(s.m):0'],
    see: async b => JSON.stringify(await b.page.$$eval('#list article', L => L.slice(0, 2).map(a => a.id.slice(1)))) == JSON.stringify([id('CAR'), id('ATL')]) },
  { id: 'stakes', part: 'Live', says: 'Units won, live and still to come', tickets: ['play'], is: 'made',
    open: { now: PLAYING, save: { ...entry('UNLV', 1), ...entry('CAR', 2), ...entry('KC', 2) }, feeds: { scores: { SDSU: [25, 47], CAR: [10, 7, 'Q2', '1:10'] } }, view: 'live' }, shot: '.stakes', broken: ['rules.js', 'toCome', 'later'],
    see: async b => /1 won 2 live 2 to come/.test(await b.text('.stakes')) },
  { id: 'stale', part: 'Live', says: 'A score that stops updating says so', tickets: ['stale'], is: 'made',
    open: { now: PLAYING, save: entry('CAR', 2), feeds: { scores: { CAR: [10, 7, 'Q2', '1:10'] } }, view: 'live' }, shot: `#g${id('CAR')}`, broken: ['index.html', 'Date.now()-s.at>12e4', 'Date.now()-s.at>12e9'],
    see: async b => { const before = await b.text(`#g${id('CAR')}`); b.feeds.down = true; for (let i = 0; i < 3; i++) await b.pass(60000); const t = await b.text(`#g${id('CAR')}`); return /Covering by 0\.5/.test(before) && /Score from 2:\d\d PM ET/.test(t) && !/Covering/.test(t) } },

  { id: 'two-grades', part: 'Review', says: 'Each entry gets two grades: the result, and whether your number was good at kickoff', tickets: ['grade', 'kick'], is: 'made',
    open: { now: OVER, save: losing, view: 'review' }, shot: '[data-d=rvs-goodLost]', broken: ['rules.js', 'Math.round(kick * 1000) > 500', 'Math.round(kick * 1000) < 500'],
    see: async b => /Panthers.*Titans/.test(await b.text('[data-d=rvs-goodLost]')) && /Jets/.test(await b.text('[data-d=rvs-lucky]')) && /Chiefs/.test(await b.text('[data-d=rvs-missed]')) },
  { id: 'kick-price', part: 'Review', says: 'The board keeps the price from kickoff', tickets: ['kick'], is: 'made',
    open: { now: '2026-12-27T17:50:00Z', save: entry('CAR', 2), view: 'review' }, shot: null, broken: ['index.html', "if(seen.length)d['kick:'", "if(0)d['kick:'"],
    see: async b => { await b.pass(11 * 60e3); const was = JSON.stringify((await b.saved())['kick:' + id('CAR')]); await b.load(); await b.pass(60000); return !!was && was != 'undefined' && was == JSON.stringify((await b.saved())['kick:' + id('CAR')]) } },
  { id: 'big-number', part: 'Review', says: 'One big number, then a sentence that says what it means', tickets: ['page'], is: 'made',
    open: { now: OVER, save: losing, view: 'review' }, shot: '.big1', broken: ['index.html', '${good} of ${judged.length}`', '${judged.length}`'],
    see: async b => /^2 of 3 numbers were better than even at kickoff\. You went 1-2 and won 1 unit\. Good numbers, bad bounces/.test(await b.text('.big1')) },
  { id: 'question', part: 'Review', says: 'One question about the pick that surprised you most, and your answer is kept', tickets: ['page'], is: 'made',
    open: { now: OVER, save: losing, view: 'review' }, shot: '.ask', broken: ['index.html', "d['answer:'+i]=e.target.value", '0'],
    see: async b => { const q = await b.text('.ask label'); await b.page.fill('#ans', 'Same number, every time'); await b.load(); await b.go('review'); return /Titans.*Would you take that number again\?/.test(q) && await b.page.inputValue('#ans') == 'Same number, every time' } },
  { id: 'starters', part: 'Review', says: 'The question comes with sentence starters', tickets: [], is: 'missing', note: 'The plan borrowed this from 5 Minute Journal. The question is there, and the answer box is blank.',
    open: { now: OVER, save: losing, view: 'review' }, shot: '.ask', see: async b => await b.page.locator('#ans').count() == 1, gap: async b => await b.page.locator('.ask button').count() > 0 || !!await b.page.locator('#ans').getAttribute('placeholder') },
  { id: 'what-works', part: 'Review', says: 'What works moves into Review', tickets: [], is: 'changed', note: 'It\u2019s a filter in Find, next to the games it applies to. Each label on a game links to it.',
    open: { now: THURSDAY, view: 'how' }, shot: '#list', broken: ['index.html', "'pm','how']", "'pm']"], see: async b => /Take numbers the market has left behind/.test(await b.text()) },
  { id: 'season', part: 'Review', says: 'Weeks add up into a season, yours beside the board\u2019s', tickets: ['season', 'who'], is: 'waiting', note: 'It adds up on one device. Sharing picks between your phone and laptop is built and tested, but not switched on. It needs the deploy from your Mac.',
    open: { now: OVER, save: losing, feeds: { scores: {} }, view: 'review' }, shot: '#list', broken: ['index.html', 'you:L.map(', 'you:[].map('],
    see: async b => { await b.tap('[data-span=season]'); await b.page.waitForSelector('.ssn'); const t = await b.text(); return /You 1-2 1 2 of 3/.test(t) && /The board \d-\d/.test(t) && /too few to judge/.test(t) && /only on this device/.test(t) } },

  // --- Shared parts
  { id: 'parts', part: 'Shared parts', says: 'Five shared parts, each drawn the same way in every place', tickets: [], is: 'partly', note: 'All five exist and read well empty. Card uses all of them. Live, Review and Watch still draw a pick their own way.',
    open: { now: THURSDAY, save: pick('CAR', 2), view: 'card' }, shot: '.hl', broken: ['parts.js', 'No pick yet', ''],
    see: async b => await b.page.evaluate(() => /No pick yet/.test(Parts.tile()) && /no line/.test(Parts.gap()) && /No price yet/.test(Parts.price()) && /0<small> of 10/.test(Parts.meter()) && /Every game has closed/.test(Parts.kickoff())),
    gap: async b => { for (const v of ['watch', 'live', 'review']) { await b.go(v); if (!await b.page.locator('#list .pt').count()) return false } return true } },

  // --- The small fixes
  { id: 'narrow', part: 'Small fixes', says: 'Nothing scrolls sideways on a 320-wide phone', tickets: ['narrow'], is: 'made',
    open: { now: THURSDAY, save: ten, width: 320 }, shot: null, broken: ['index.html', '</style></head>', '#list{min-width:500px}</style></head>'],
    see: async b => { for (const v of ['watch', 'best', 'all', 'pm', 'how', 'card', 'live', 'review']) { await b.go(v); if (await b.page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) return false } return true } },
  { id: 'bar', part: 'Small fixes', says: 'The picks bar stays away until you have a pick', tickets: ['bar'], is: 'made',
    open: { now: THURSDAY, view: 'nfl' }, shot: null, broken: ['index.html', '<div id="slip" hidden>', '<div id="slip" style="display:block!important">'],
    see: async b => { const before = await b.page.locator('#slip').isVisible(); await b.tap(`#g${id('CAR')} [data-s=CAR]`); return !before && await b.page.locator('#slip').isVisible() } },
  { id: 'keys', part: 'Small fixes', says: 'Charts read out from the keyboard', tickets: ['keys'], is: 'made',
    open: { now: THURSDAY, view: 'nfl' }, shot: '.ch', broken: ['index.html', 'ArrowLeft:i-1', 'ArrowLeft:i'],
    see: async b => { const g = `#g${id('CAR')}`; await b.tap(`${g} .row`); await b.tap(`${g} summary`); const c = b.page.locator(`${g} .ch`); await c.focus(); const was = await c.getAttribute('aria-valuetext'); await b.page.keyboard.press('ArrowLeft'); const now = await c.getAttribute('aria-valuetext'); return was != now && /% to win/.test(now) } },
  { id: 'minus', part: 'Small fixes', says: 'Every negative number on the page uses the same minus', tickets: ['type'], is: 'made',
    open: { now: THURSDAY, view: 'all' }, shot: `#g${id('CAR')}`, shotFirst: true, broken: ['index.html', "'$1−')", "'$1-')"],
    see: async b => { await b.snap(`#g${id('CAR')}`); for (const v of ['all', 'card', 'watch', 'pm']) { await b.go(v); if (/(^|\s)-\d/.test(await b.text())) return false } return /−2\.5/.test(await b.text()) } },
  { id: 'icon', part: 'Small fixes', says: 'A tab icon and a link preview', tickets: ['icon'], is: 'waiting', note: 'Both are in. The last step is yours: paste the link into a chat and see if the preview looks right.',
    see: () => { const h = read('index.html'); return /rel="icon"[^>]*icon\.svg/.test(h) && /og:title/.test(h) && fs.existsSync(path.join(root, 'icon.svg')) } },

  // --- Behind the page
  { id: 'relay', part: 'Behind the page', says: 'Kalshi prices follow the week file', tickets: ['relay'], is: 'waiting', note: 'Merged and tested, but not deployed. Week 16 prices still work. Week 17 won\u2019t have Kalshi prices until it\u2019s deployed from your Mac.',
    see: () => spawnSync('node', ['--test', 'tests/relay.test.js'], { cwd: root }).status == 0 },
  { id: 'practice', part: 'Behind the page', says: 'A practice Sunday, scoring rules with tests, and a check that breaks the board on purpose', tickets: ['practice', 'rules', 'break'], is: 'made',
    see: () => spawnSync('node', ['--test', 'tests/rules.test.js'], { cwd: root }).status == 0 && /practice/.test(read('package.json')) && fs.existsSync(path.join(root, 'tests/practice/run.js')) && /planted/.test(read('tests/record.js')) },
  { id: 'workflow', part: 'Behind the page', says: 'Each place goes through all eight steps of the workflow', tickets: ['life', 'three'], is: 'partly', note: 'Only Card did. Find, Live and Review were built and tested straight from tickets, so they have no state map and no three-agent check.',
    see: () => fs.existsSync(path.join(root, 'docs/flows/card.md')) && fs.existsSync(path.join(root, 'docs/check.md')), gap: () => ['find', 'live', 'review'].every(p => fs.existsSync(path.join(root, `docs/flows/${p}.md`))) },
];

// Runs one promise against the board, or against a copy with one thing broken.
async function check(browser, p, wrong) {
  let files = { ...(p.open?.files || {}) }, b;
  if (wrong) { const [name, was, now] = p.brokenAs ? [p.broken[0], ...p.brokenAs] : p.broken, body = read(name); if (!body.includes(was)) return { stale: true }; files[name] = body.replaceAll(was, now) }
  const picture = async q => { if (!shots || wrong) return; const type = { path: path.join(shots, p.id + '.jpg'), type: 'jpeg', quality: 82, animations: 'disabled' };
    if (!q) return b.page.screenshot(type);
    const e = b.page.locator(q).first(); await e.evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 90)); const r = await e.boundingBox();
    await b.page.screenshot({ ...type, clip: { x: 0, y: Math.max(0, r.y - 10), width: b.page.viewportSize().width, height: Math.min(r.height + 20, 844 - Math.max(0, r.y - 10)) } }) };
  try {
    if (p.open) { b = await open(browser, { ...p.open, feeds: structuredClone(p.open.feeds || {}), files }); b.files = files; b.snap = picture }
    const see = !!await p.see(b);
    if (p.open && !p.shotFirst) await picture(p.shot);
    const gap = p.gap && !wrong ? !!await p.gap(b) : false;
    return { see: see && !b?.errors.length, gap, dead: b?.errors.length > 0, errors: b?.errors };
  } catch (e) { return { see: false, gap: false, dead: !b || b.errors.length > 0, errors: [...(b?.errors || []), e.message.split('\n')[0]] } } finally { await b?.close() }
}

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch(), queue = PROMISES.filter(p => !breaking || p.broken), results = {};
  await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = queue.shift());) results[p.id] = await check(browser, p, breaking) }));
  await browser.close();
  let bad = 0;
  for (const p of PROMISES) { const r = results[p.id]; if (!r) continue;
    const right = breaking ? !r.stale && !r.dead && !r.see : r.see && !r.gap; if (!right) bad++;
    console.log(right ? 'ok  ' : 'FAIL', breaking ? `notices when it breaks: ${p.id}` : `${p.is.padEnd(8)}${p.says}`, right ? '' : r.stale ? 'the line it breaks has changed' : breaking && r.dead ? 'the copy did not run at all, so this proves nothing: ' + r.errors : breaking ? 'it did not notice' : r.gap ? 'this gap is closed, so move it to made' : JSON.stringify(r.errors || '')) }
  if (!breaking) {
    const count = PROMISES.reduce((n, p) => ({ ...n, [p.is]: (n[p.is] || 0) + 1 }), {});
    console.log(Object.entries(count).map(([k, n]) => `${n} ${k}`).join(', '));
    if (shots) fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(PROMISES.map(({ id, part, says, tickets, is, note }) => ({ id, part, says, tickets, is, note, ...results[id] })), null, 1));
  }
  console.log(bad ? `${bad} failed` : 'All right');
  process.exitCode = bad ? 1 : 0;
})();
