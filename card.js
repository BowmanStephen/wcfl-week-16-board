// My picks: what you have on Splash, how it's going, and what the market says about each one. The board's leans don't belong here, only its record.
// A pick counts from the moment you make it. The words are in GLOSSARY.md, and the rules it follows are in rules.js.
// index.html loads this before its own script, so nothing here may touch the page or the games until it is called.

const editing = new Set(); // picks whose line is open
let gone = null;  // the pick you just removed, while Undo is on offer
let movedAt = 0;  // when a tap last moved what's on the page

let linked = null; // what a link of picks just did, and what was here before it, while Undo is on offer

const byId = id => D.games.find(g => g.id == id), nameOf = (g, s) => E(team(g, s).nm);
const mine = () => D.games.filter(g => myPick(g));
const samePick = (a, b) => JSON.stringify(a) == JSON.stringify(b);
const contestNumber = (g, s) => Rules.numberFor(sideOf(g, s), g.cs);
// The number a side is judged on: yours if you picked it, and Splash's if you didn't.
const numberOn = (g, s) => { const p = myPick(g); return p?.side == s ? p.number : contestNumber(g, s) };

const usedWithout = g => mine().filter(x => x != g).reduce((n, x) => n + (myPick(x).units || 0), 0);
// Splash holds you to the three mixes. Here a size only has to keep you at ten or under, so you can copy a card down in any order.
const fits = (g, u) => u <= myPick(g)?.units || usedWithout(g) + u <= 10;
const startSize = (g, s) => [g.card && leanOf(g) == s ? g.card.u : 1, 1].find(u => fits(g, u)) ?? null;
const openLeans = () => D.games.filter(g => g.card && !shutAt(g) && !myPick(g)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t));

// A new pick locks today's number. One you removed earlier comes back the way it was.
function newPick(g, side, units) {
  const was = dropped.get(g.id + side);
  return was ? { ...was, units: fits(g, was.units) ? was.units : units } : { side, units, number: contestNumber(g, side), at: Date.now(), reason: '' };
}

const sizer = (g, p) => `<div class="sz" role="group" aria-label="Units on ${nameOf(g, p.side)}">${Rules.SIZES.map(u => `<button data-x="size" data-i="${g.id}" data-u="${u}" aria-pressed="${p.units == u}" ${fits(g, u) ? '' : 'disabled'}>${u}</button>`).join('')}</div>`;
function editor(g, p) {
  const nm = nameOf(g, p.side), half = (u, label, says) => `<button data-x="num" data-i="${g.id}" data-u="${u}" aria-label="${says}">${label}</button>`;
  return `<div class="ed"><p>Units</p>${sizer(g, p)}<p>Number</p><div class="nu" role="group" aria-label="Your number on ${nm}">${half(-.5, '−½', 'Half a point lower')}<b class="wide">${sg(p.number)}</b>${half(.5, '+½', 'Half a point higher')}</div>
<div class="acts"><button class="lk" data-jump="${g.id}">See the game</button><button class="lk" data-x="drop" data-i="${g.id}">Remove ${nm}</button></div></div>`;
}

// What the market says about an open pick, at your number. A source's time shows here only when it isn't the one at the foot of the page.
function facts(g, p) {
  const t = p.side, n = homeNumber(g, p), market = t == g.h.ab ? g.mk : -g.mk, x = p.number - market, foot = feeds();
  const cell = (name, value, age) => `<p><b class="v">${value}</b><small>${name}${age && !foot.includes(age) ? `, ${age}` : ''}</small></p>`;
  const chance = v => v == null ? '–' : pc(v);
  return `<div class="fx"><p class="fg"><b>${gapWords(x)}</b>${Parts.gapBar(x)}</p><div class="fc">${cell('Market', sg(market), bookAt(g))}${cell('Books', chance(n == g.cs ? bookCover(g, t) : null), bookAt(g))}${cell('Polymarket', chance(pmCover(g, t, n)), pmAge(g))}${X[g.id].k ? cell('Kalshi', chance(preKx(g, t, n)), kxAge(g)) : ''}</div></div>`;
}

// One pick. Before kickoff the line opens to change it. After that it goes to the game.
function pickLine({ g, p, s, stage }) {
  const shut = shutAt(g), on = !shut && editing.has(g.id), units = p.units ? Parts.count(p.units) : shut ? 'No units' : 'Set units';
  const how = shut && (s || g.off) ? resultMark(g, standing(g, p.side, p.number)) : '';
  const note = s && !g.off ? `${g.a.ab} ${s.a}, ${g.h.ab} ${s.h}${s.end ? '' : `, ${clock(s)}`}` : `${where(g, p.side)}, ${shut && !g.off ? 'started, no score yet' : short(g.t)}`;
  const now = stage == 'live' ? coverNow(g, p.side, homeNumber(g, p)) : '';
  return `<li class="li" data-d="s${g.id}" style="${tone(p.side)}"><button class="who2" ${shut ? `data-jump="${g.id}"` : `data-x="edit" data-i="${g.id}" aria-expanded="${on}"`}>${disc(team(g, p.side))}<span class="tx"><b>${nameOf(g, p.side)} <span class="wide">${sg(p.number)}</span></b><small>${E(note)}</small>${how}</span><b class="un">${units}</b></button>${on ? editor(g, p) : ''}${shut ? now && `<p class="fx sm">${now}</p>` : facts(g, p)}</li>`;
}

// Your picks only. The board's record counts its leans, whichever of them you took.
const yourRecord = L => Rules.record(L.filter(x => x.stage == 'graded').map(x => ({ state: x.state, units: x.p.units })));

// Your record beside the board's, then your ten units: what's settled first, then what's playing, then what's to come.
function summary(L) {
  const sum = is => L.filter(is).reduce((n, x) => n + (x.p.units || 0), 0), used = sum(() => true);
  const parts = [['won', sum(x => x.state == 'won' && x.stage == 'graded')], ['live', sum(x => x.stage == 'live')], ['to come', sum(x => x.stage == 'open')], ['lost', sum(x => x.state == 'lost' && x.stage == 'graded')], ['pushed', sum(x => x.state == 'push' && x.stage == 'graded')], ['void', sum(x => x.state == 'void')]].filter(x => x[1]);
  const { state } = Rules.card(L.map(x => x.p.units).filter(Boolean)), blank = L.filter(x => !x.p.units).length;
  const note = used < 10 ? `${Parts.count(10 - used)} left to use` : used > 10 ? `${Parts.count(used - 10)} over ten` : state != 'complete' ? "Ten units, but these sizes aren't a legal mix" : blank ? 'Ten units used' : '';
  const record = (who, r) => r.won + r.lost + r.push ? `<span class="one">${who} <b class="wide">${r.won}-${r.lost}${r.push ? `-${r.push}` : ''}</b></span>` : '';
  const records = record('You', yourRecord(L)) + record('The board', boardRecord()), order = ['graded', 'live', 'open'];
  const picks = [...L].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage)).map(x => ({ units: x.p.units, tone: tone(x.p.side) }));
  return `<section class="sum" data-d="sum">${records ? `<p class="recs">${records}</p>` : ''}${Parts.meter({ picks, says: parts.map(([n, u]) => `<span><b class="wide v">${u}</b> ${n}</span>`).join(' ') })}${note ? `<p class="mu">${note}</p>` : ''}</section>`;
}

// A link can carry a whole card: #put=16/PIT+2.5x2,LV-3x1 is Steelers +2.5 for two and Raiders -3 for one. It works after kickoff too,
// because the picks were made on Splash. What follows # never leaves the browser. It is all or nothing: one pick that doesn't fit this week and nothing changes.
function readCard(text) {
  const L = text.split(',').map(x => /^(.+?)([+-]\d+(?:\.5)?)x([1235])$/.exec(x)).map(m => m && { g: D.games.find(g => [g.a.ab, g.h.ab].includes(m[1])), side: m[1], number: +m[2], units: +m[3] });
  const right = L.every(x => x?.g && Math.abs(x.number) < 60) && new Set(L.map(x => x.g)).size == L.length && L.reduce((n, x) => n + x.units, 0) <= 10;
  return right ? L : null;
}
function takeLink() {
  const m = /^#put=(\w+)\/(.+)$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let text = ''; try { text = decodeURIComponent(m[2]) } catch { linked = null } // not a link this board made, so it's refused below
  const L = m[1] == WEEK.id ? readCard(text) : null;
  if (!L) { linked = { says: "That link's picks don't fit this week, so nothing changed." }; return true }
  const same = x => { const p = myPick(x.g); return p?.side == x.side && p.number == x.number && p.units == x.units };
  if (mine().length == L.length && L.every(same)) { linked = { says: 'These picks were already here.' }; return true }
  const was = D.games.map(g => ({ g, p: myPick(g), put: null })); // put: what the link leaves there
  gone = null; // the card it was removed from has been replaced
  linked = { says: `${L.length == 1 ? '1 pick' : `${L.length} picks`} put in from your link.`, was };
  pi.state.change(d => {
    for (const { g } of was) if (!L.some(x => x.g == g)) dropPick(d, g);
    for (const x of L) if (!same(x)) setPick(d, x.g, { side: x.side, number: x.number, units: x.units, at: null });
    for (const x of was) Object.assign(x, { put: readPick(d, x.g) });
  });
  return true;
}
// Takes back only what the link did. A pick changed since then, in another tab or on another device, stays as it is.
function undoLink() {
  const { was } = linked; linked = null; movedAt = Date.now();
  pi.state.change(d => { for (const { g, p, put } of was) if (samePick(readPick(d, g), put)) p ? setPick(d, g, p) : dropPick(d, g) });
  $('#nav [aria-current]').focus({ preventScroll: true });
}

function myPicks() {
  const L = entries().sort((a, b) => Date.parse(a.g.t) - Date.parse(b.g.t));
  const list = (title, A) => A.length ? `<h2 data-d="h-${title}">${title}</h2><ul class="sl" data-d="ul-${title}">${A.map(pickLine).join('')}</ul>` : '';
  const undo = gone && !myPick(gone.g) ? `<p class="al" data-d="gone" role="status"><b>Removed ${nameOf(gone.g, gone.p.side)}.</b><button data-x="back" data-i="${gone.g.id}">Undo</button></p>` : '';
  const link = linked ? `<p class="al" data-d="linked" role="status"><b>${linked.says}</b>${linked.was ? '<button data-x="unlink">Undo</button>' : ''}</p>` : '';
  // Review has nothing to say about this week until a pick is settled, but earlier weeks still add up.
  const look = L.some(x => x.stage == 'graded') ? '<button class="lk" data-f="review" data-look="week">Review the week</button>' : WEEKS.length > 1 ? '<button class="lk" data-f="review" data-look="season">See your season</button>' : '';
  if (!L.length) return `${link}${undo}<div class="none"><h2>No picks here</h2><p class="mu">The picks you've put in on Splash show here, with how each one is doing.</p>${noPicks[Sync.state] ? `<p class="mu" data-d="why">${noPicks[Sync.state]}</p>` : ''}</div>${look ? `<p class="foot">${look}</p>` : ''}`;
  return `${link}${summary(L)}${undo}${list('Playing', L.filter(x => x.stage == 'live'))}${list('Open', L.filter(x => x.stage == 'open'))}${list('Settled', L.filter(x => x.stage == 'graded').reverse())}${look ? `
<p class="foot">${look}</p>` : ''}`;
}

// Tapping a side on a game picks it, tapping the other side switches, and tapping your side again removes it.
function tapTeam(g, side) {
  pi.state.change(d => {
    const p = readPick(d, g);
    if (p?.side == side) dropPick(d, g);
    else if (p) setPick(d, g, { side, number: contestNumber(g, side), at: Date.now() });
    else setPick(d, g, newPick(g, side, startSize(g, side)));
  });
}

const ACTIONS = {
  edit(g) { if (!editing.delete(g.id)) editing.add(g.id) },
  size(g, b) { if (fits(g, +b.u)) pi.state.change(d => setPick(d, g, { units: +b.u })) },
  num(g, b) { pi.state.change(d => setPick(d, g, { number: readPick(d, g).number + +b.u })) },
  drop(g) { gone = { g, p: myPick(g) }; editing.delete(g.id); movedAt = Date.now(); pi.state.change(d => dropPick(d, g)) },
  back(g) { if (gone && !myPick(g)) pi.state.change(d => setPick(d, g, gone.p)); gone = null; movedAt = Date.now() },
};
// Things move when a pick is removed or put back, or a button opens another page, so a second tap this soon was meant for what used to be here.
const bounced = () => Date.now() - movedAt < 500;
function cardTap(b) {
  if (b.dataset.x == 'unlink') return undoLink();
  linked = null;
  const { x, i } = b.dataset, g = byId(i);
  if (x != 'back' && (shutAt(g) || !myPick(g))) return draw();
  if (x != 'back') gone = null;
  ACTIONS[x](g, b.dataset); draw();
  if (document.activeElement == document.body) ($(`[data-d="s${i}"] .who2`) || $('[data-x=back]') || $('#nav [aria-current]')).focus({ preventScroll: true });
}
