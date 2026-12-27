// The Watch tab: what the prices and the news are doing on the games you care about. Nothing here changes a pick.
// index.html loads this before its own script, so nothing here may touch the page or the games until it is called.

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/';
const LEAGUE = { NFL: 'nfl', CFB: 'college-football' };
const DAY = 864e5, HOUR = 36e5;
// Your picks and the board's leans get their news first.
const carded = g => +!!(myPick(g) || g.card);
const upcoming = () => D.games.filter(g => !shutAt(g)).sort((a, b) => Date.parse(a.t) - Date.parse(b.t));

// News. Each item is {id, at, team, game, kind, text, href}, and the same story asked for twice is kept once.
const News = { items: new Map(), at: 0, bad: false, due: {}, team: {}, busy: false };
let newsFor = '', newsAll = false; // until you choose, it's your picks if you have any
const newsOf = () => newsFor || (picked().length ? 'card' : 'all');

// ESPN tags a story with every team in it. One about more than two is a roundup, and says nothing about a line.
const teamsIn = a => new Map((a.categories || []).filter(c => c.type == 'team' && c.teamId).map(c => [String(c.teamId), c.team?.abbreviation]));
// College logos carry ESPN's team id. The NFL's carry the abbreviation, which its stories have too.
const isTeam = (g, t, id, ab) => g.lg == 'NFL' ? ab == t.ab : t.logo.endsWith(`/${id}.png`);
const safeLink = u => { try { const x = new URL(u); return /(^|\.)espn\.com$/.test(x.hostname) ? 'https://' + x.host + x.pathname + x.search : null } catch { return null } };
function readStories(lg, articles) {
  for (const a of articles || []) {
    const at = Date.parse(a.published), teams = teamsIn(a), href = safeLink(a.links?.web?.href);
    if (!['HeadlineNews', 'Story', 'Preview'].includes(a.type) || !href || !a.headline || !(Date.now() - at < 4 * DAY) || !teams.size || teams.size > 2 || /fantasy/i.test(a.headline)) continue;
    for (const g of D.games) {
      if (g.lg != lg) continue;
      const hit = [g.a, g.h].filter(t => [...teams].some(([id, ab]) => isTeam(g, t, id, ab)));
      if (hit.length) News.items.set(`${g.id}:${a.id}`, { id: `${g.id}:${a.id}`, at, game: g.id, team: hit.length == 1 ? hit[0].ab : '', kind: a.type == 'Preview' ? 'Preview' : 'News', text: a.headline, href });
    }
  }
}
// A player stays listed while he's in doubt. Injured reserve is only news for a few days.
function readInjuries(g, teams) {
  for (const [k, x] of News.items) if (x.game == g.id && x.kind == 'Injury') News.items.delete(k);
  for (const t of teams || []) for (const i of t.injuries || []) {
    const at = Date.parse(i.date), ab = t.team?.abbreviation, name = i.athlete?.displayName;
    if (![g.a.ab, g.h.ab].includes(ab) || !name || !i.status || !at || i.status == 'Injured Reserve' && Date.now() - at > 4 * DAY) continue;
    const id = `${g.id}:i:${i.athlete.id || name}`, what = i.details?.type;
    News.items.set(id, { id, at, game: g.id, team: ab, kind: 'Injury', text: `${name}${i.athlete.position?.abbreviation ? `, ${i.athlete.position.abbreviation}` : ''}: ${i.status.toLowerCase()}${what ? ` (${what.toLowerCase()})` : ''}`, href: safeLink(i.athlete.links?.[0]?.href) });
  }
}
// Polymarket's hourly prices for the past week, so the charts don't stop where the week file does.
function readHistory(g, data) {
  const h = (data || []).filter(p => p.price >= 0 && p.price <= 1 && p.timestamp * 1000 <= Date.now()).map(p => [(p.timestamp - M.base) / 3600, Math.round(p.price * 1000)]);
  if (h.length > 1 && !shutAt(g)) M.g[g.id].h = h;
}
// Asks each feed only as often as it changes, four at a time. One that fails is asked again a minute later.
async function pollNews() {
  if (News.busy) return; News.busy = true;
  const seen = { ok: 0, bad: 0 };
  const run = async jobs => {
    const now = Date.now(), L = jobs.filter(([k]) => !(News.due[k] > now));
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let j; (j = L.shift());) {
        const [k, every, url, use] = j;
        try { const r = await get(url); use(r); News.due[k] = now + every; if (k[0] != 'h') seen.ok++ }
        catch { News.due[k] = now + 6e4; if (k[0] != 'h') seen.bad++ }
      }
    }));
  };
  try {
    const on = D.games.filter(g => phase(g) != 2), open = on.filter(g => !shutAt(g)), first = [...on].sort((a, b) => carded(b) - carded(a));
    await run([...new Set(on.map(g => g.lg))].map(lg => ['l' + lg, 3e5, `${ESPN}${LEAGUE[lg]}/news?limit=50`, r => readStories(lg, r.articles)]));
    if (seen.ok) News.at = Date.now(); draw();
    await run([...first.filter(g => g.lg == 'NFL').map(g => ['g' + g.id, 12e5, `${ESPN}nfl/summary?event=${g.id}`, r => {
      readInjuries(g, r.injuries);
      for (const c of r.header?.competitions?.[0]?.competitors || []) News.team[c.team?.abbreviation] = c.team?.id;
    }]), ...open.map(g => ['h' + g.id, 9e5, `https://data-api.polymarket.com/v2/prices-history?token_id=${X[g.id].w}&interval=1w&bucket_seconds=3600`, r => readHistory(g, r.data)])]);
    await run(on.filter(carded).flatMap(g => [g.a, g.h].map(t => [g, g.lg == 'NFL' ? News.team[t.ab] : /\/(\d+)\.png$/.exec(t.logo)?.[1]])).filter(([, id]) => /^\d+$/.test(id))
      .map(([g, id]) => ['t' + g.lg + id, 12e5, `${ESPN}${LEAGUE[g.lg]}/news?team=${id}&limit=15`, r => readStories(g.lg, r.articles)]));
    if (seen.ok) News.at = Date.now();
    if (seen.ok || seen.bad) News.bad = !seen.ok;
  } finally { News.busy = false }
  draw();
}

// What you saw last time. `last` is kept up to date while you look. After half an hour away it becomes `base`, and moves are counted from there.
const Seen = { week: null, base: null, last: null };
const seenKey = () => 'wcfl-watch-' + WEEK.id;
function openSeen() {
  if (Seen.week == WEEK.id) return; Seen.week = WEEK.id; Seen.base = Seen.last = null;
  const good = s => s && Number.isFinite(s.at) && s.g && typeof s.g == 'object' ? s : null;
  try { const x = JSON.parse(localStorage.getItem(seenKey())) || {}; Seen.base = good(x.base); Seen.last = good(x.last) } catch {}
}
const liveLine = g => g.bt && fresh(g.bt) ? g.mk : null;
const liveWin = g => fresh(N.pmAt) && N.pm[X[g.id].w] != null ? N.pm[X[g.id].w] : null;
function look() {
  openSeen();
  const G = upcoming(), now = G.map(g => [g, liveLine(g), liveWin(g)]);
  if (document.hidden || !now.some(x => x[1] != null || x[2] != null)) return;
  if (Seen.last && Date.now() - Seen.last.at > HOUR / 2) Seen.base = Seen.last;
  // A feed that's down keeps its old figure, so it can't look like a move when it comes back.
  Seen.last = { at: Date.now(), g: Object.fromEntries(now.map(([g, l, w]) => { const was = Seen.last?.g[g.id] || []; return [g.id, [l ?? was[0] ?? null, w ?? was[1] ?? null]] })) };
  try { localStorage.setItem(seenKey(), JSON.stringify({ base: Seen.base, last: Seen.last })) } catch {} // eslint-disable-line no-restricted-syntax -- only the count of moves since your last look is lost
}
// Lines that moved half a point and win chances that moved two points since you last looked, the card first.
function moved2() {
  const out = [];
  for (const g of upcoming()) {
    const t = focusTeam(g), was = Seen.base ? Seen.base.g[g.id] || [] : [g.mk0, null], line = liveLine(g), win = liveWin(g), n = x => sg(t == g.h.ab ? x : -x);
    if (line != null && Number.isFinite(was[0]) && line != was[0]) {
      const way = (t == g.h.ab ? -1 : 1) * (line - was[0]);
      out.push({ g, t, way, size: Math.abs(way) * 4, says: `market ${n(was[0])} to ${n(line)}` });
    } else if (win != null && Number.isFinite(was[1]) && Math.abs(win - was[1]) >= .02) {
      const way = winQ(g, t, win) - winQ(g, t, was[1]);
      out.push({ g, t, way, size: Math.abs(way) * 100, says: `${pc(winQ(g, t, was[1]))} to ${pc(winQ(g, t, win))} to win` });
    }
  }
  return out.sort((a, b) => carded(b.g) - carded(a.g) || b.size - a.size);
}
// A lean that switched went to the side the line moved toward, so "your way" would hide that the board changed its mind.
const wayWord = (g, x) => myPick(g) ? x > 0 ? 'your way' : 'against you' : switched(g) ? `lean switched ${switched(g)}` : `${x > 0 ? 'toward' : 'away from'} the board's lean`;
function changes() {
  const L = moved2(), since = stampET(Seen.base?.at || D.stamp) + ' ET', live = upcoming().some(g => liveLine(g) != null || liveWin(g) != null);
  const body = !live ? '<p class="mu">Waiting for live prices.</p>' : !L.length ? '<p class="mu">Nothing has moved.</p>'
    : `<ul>${L.slice(0, 6).map(x => `<li data-d="mv-${x.g.id}"><button data-jump="${x.g.id}" style="${tone(x.t)}">${disc(team(x.g, x.t))}<span><b>${E(team(x.g, x.t).nm)}</b> ${x.says}<small>${carded(x.g) ? wayWord(x.g, x.way) : x.way > 0 ? `toward ${x.t}` : `toward ${opp(x.g, x.t).ab}`}</small></span></button></li>`).join('')}</ul>${L.length > 6 ? `<p class="mu sm">${L.length - 6} smaller ones are in the prices below.</p>` : ''}`;
  return `<section class="chg" data-d="chg"><h2>Moved since ${since}</h2>${body}</section>`;
}

// Win chance a day ago, for the side shown. Null if the prices don't go back that far.
function dayMove(g, t) {
  const h = series(g), end = h.at(-1), was = h.findLast(p => p[0] <= end[0] - 24);
  return was ? (winOf(g, t, end[1]) - winOf(g, t, was[1])) * 100 : null;
}
const agoText = t => { const m = Math.max(0, Math.floor((Date.now() - t) / 6e4)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago` };
const newsOn = g => [...News.items.values()].filter(x => x.game == g.id).sort((a, b) => b.at - a.at);
function watchRow(g) {
  const t = focusTeam(g), p = myPick(g), n = x => sg(t == g.h.ab ? x : -x), d = dayMove(g, t), way = (t == g.h.ab ? -1 : 1) * (g.mk - g.mk0), top = newsOn(g)[0], kx = preKx(g, t), turned = !p && switched(g);
  const cell = (name, v, age) => `<p><b class="v">${v}</b><small>${name}${age ? `, ${age}` : ''}</small></p>`;
  return `<li class="wr" data-d="w${g.id}" style="${tone(t)}"><button class="jp" data-jump="${g.id}">${Parts.tile({ small: true, quiet: !p, name: team(g, t).nm, number: sg(numberOn(g, t)), note: `${where(g, t)}, ${short(g.t)}`, units: p?.units, tone: tone(t), logo: disc(team(g, t)) })}</button>
<div class="wc">${cell('Market', n(g.mk), bookAt(g))}${cell('Books', pc(bookCover(g, t)), bookAt(g))}${cell('Polymarket', pc(pmCover(g, t)), pmAge(g))}${cell('Kalshi', kx == null ? 'None' : pc(kx), kx == null ? '' : kxAge(g))}</div>
<div class="ww"><span class="win">${spark(g, t)}</span><p><b class="v">${pc(winNow(g, t))}</b><small>to win${pmAge(g) && `, ${pmAge(g)}`}${d == null ? '' : `<br>${Math.abs(d) < .05 ? 'flat' : moved(d)} in 24h`}</small></p></div>
${way || top ? `<div class="wn">${way ? `<p><b>Line moved ${points(Math.abs(way))}${turned ? '' : ` ${carded(g) ? wayWord(g, way) : `toward ${way > 0 ? t : opp(g, t).ab}`}`}</b> from ${n(g.mk0)} ${stampET(D.stamp)}${turned ? `. <b>Lean switched ${switched(g)}</b>` : ''}</p>` : ''}${top ? `<p>${story(top)} <span class="mu">${agoText(top.at)}</span></p>` : ''}</div>` : ''}</li>`;
}
const story = x => `${x.kind == 'Injury' && x.team ? `${E(x.team)} ` : ''}${x.href ? `<a href="${E(x.href)}" target="_blank" rel="noopener noreferrer">${E(x.text)}</a>` : E(x.text)}`;
const isNew = x => !!Seen.base && x.at > Seen.base.at;
const newsLine = x => { const g = byId(x.game); return `<li data-d="nw-${E(x.id)}"><p>${isNew(x) ? '<b class="nw">New</b> ' : ''}${story(x)}</p><p class="mu sm">${x.kind}, ${E(g.a.ab)} at ${E(g.h.ab)}, ${agoText(x.at)}</p></li>` };
const newsAge = () => News.at ? `ESPN, checked ${at(News.at)}.` : '';
function newsPanel() {
  const all = [...News.items.values()].filter(x => phase(byId(x.game)) != 2 && (newsOf() == 'all' || myPick(byId(x.game)))).sort((a, b) => b.at - a.at), L = newsAll ? all : all.slice(0, 12);
  const body = L.length ? `<ul>${L.map(newsLine).join('')}</ul>${all.length > L.length ? `<button class="lk" data-news="more">Show all ${all.length}</button>` : ''}`
    : News.bad ? '' : `<p class="mu">${News.at && !News.busy ? 'No news on these games in the last four days.' : 'Getting the news…'}</p>`;
  return `<section class="nws" data-d="nws"><h2>News</h2><div class="seg" role="group" aria-label="News for">${[['card', 'My picks'], ['all', 'Every game']].map(s => `<button data-news="${s[0]}" aria-pressed="${newsOf() == s[0]}">${s[1]}</button>`).join('')}</div>${News.bad ? `<p class="mu" role="status">ESPN isn't answering. This keeps trying.</p>` : ''}${body}<p class="mu sm">${newsAge()} College games get stories but no injury report.</p></section>`;
}
function newsTap(v) { const had = document.querySelectorAll('.nws li').length; if (v == 'more') newsAll = true; else { newsFor = v; newsAll = false } draw();
  if (v == 'more') document.querySelectorAll('.nws li')[had]?.querySelector('a,button')?.focus({ preventScroll: true }) } // the first story you hadn't seen
// The newest items inside an open game.
const gameNews = g => { const L = newsOn(g).slice(0, 6); return L.length ? `<div class="nws in1" data-d="${g.id}-news"><h3>Latest news</h3><ul>${L.map(newsLine).join('')}</ul></div>` : '' };

function watching() {
  look();
  const G = upcoming(), yours = G.filter(myPick), liked = G.filter(g => g.card && !myPick(g)), rest = G.filter(g => !carded(g)).sort((a, b) => Math.abs(dayMove(b, focusTeam(b)) || 0) - Math.abs(dayMove(a, focusTeam(a)) || 0));
  const list = (id, title, note, L) => L.length ? `<section data-d="wl-${id}"><h2>${title}</h2>${note ? `<p class="mu sm">${note}</p>` : ''}<ul class="sl">${L.map(watchRow).join('')}</ul></section>` : '';
  if (!G.length) return `<p class="mu">Every game has kicked off. Scores are in Games, under Live.</p>${newsPanel()}`;
  return `${changes()}<div class="wg">${list('card', 'My picks', 'Chance to cover your number, from each source.', yours)}${newsPanel()}${list('lean', "The board's leans", "Not your picks. The board likes these.", liked)}${list('rest', 'Rest of the slate', 'Biggest win-chance move in 24 hours first.', rest)}</div>`;
}
