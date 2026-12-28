// Shares saved picks between your own devices through one private file, read and written by relay/api/picks.js.
// Off until a device opens the private link once: <the board>/#sync=<key>. The key then stays in that browser. It is never in this repo.
//
// Each device remembers the file as it last saw it (the base). What differs from the base was changed here, so a sync sends only that
// and takes everything else from the file. If both devices changed the same thing, the last one to sync wins.
const Sync = (() => {
  const same = (a, b) => JSON.stringify(a) == JSON.stringify(b);

  // Weeks of saved keys, as {"16": {"pick:1": "CAR"}}. A week that is missing from `mine` was never opened here or can't be read,
  // which is not the same as being emptied, so it is left as it is.
  // With no base yet, this device has just been linked: it adds what the file doesn't have and changes nothing else.
  function merge(base, mine, theirs) {
    const out = structuredClone(theirs);
    for (const [week, now] of Object.entries(mine)) {
      const was = base?.[week] || {};
      for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
        if (same(was[key], now[key])) continue;
        const there = theirs[week]?.[key];
        if (!base && there !== undefined) continue;
        // Two kickoff prices or two switched leans for one game: the later look is the right one.
        if (/^(kick|lean):/.test(key) && there?.at > now[key]?.at) continue;
        if (now[key] === undefined) delete out[week]?.[key];
        else (out[week] ??= {})[key] = now[key];
      }
    }
    return out;
  }
  if (typeof localStorage == 'undefined') return { merge };

  const URL_ = 'https://wcfl-kalshi-relay.vercel.app/api/picks', KEY = 'wcfl-sync-key', BASE = 'wcfl-sync-base', WEEK_ = 'wcfl-week-';
  const EVERY = 2 * 60e3, SETTLE = 3000, STILL_MOVING = 3 * 60e3;
  const read = k => { try { const x = JSON.parse(localStorage.getItem(k)); return x && typeof x == 'object' && !Array.isArray(x) ? x : null } catch { return null } };
  const get = k => { try { return localStorage.getItem(k) } catch { return null } };

  let stores = {}, changed = () => {}, busy = false, timer = 0;
  const S = { merge, state: get(KEY) ? 'waiting' : 'off', at: 0, linked: false };

  // Everything saved here. A kickoff price still being updated every few seconds is left out until it stops.
  function mine(base) {
    const all = {};
    for (const k of Object.keys(localStorage)) {
      const week = k.startsWith(WEEK_) && k.slice(WEEK_.length), saved = week && read(k);
      if (!saved) continue;
      all[week] = saved;
      for (const [key, v] of Object.entries(saved)) if (key.startsWith('kick:') && Date.now() - v?.at < STILL_MOVING) {
        if (base?.[week]?.[key] === undefined) delete saved[key]; else saved[key] = base[week][key];
      }
    }
    return all;
  }
  const dirty = () => { const base = read(BASE); return !base || !same(merge(base, mine(base), base), base) };

  // Bring this device up to date, leaving alone anything that changed here while the sync was under way.
  function apply(sent, file) {
    for (const week of Object.keys(file)) {
      const had = sent[week] || {}, put = d => {
        for (const key of new Set([...Object.keys(had), ...Object.keys(file[week])])) {
          if (same(had[key], file[week][key]) || !same(d[key], had[key])) continue;
          if (file[week][key] === undefined) delete d[key]; else d[key] = file[week][key];
        }
      };
      if (stores[week]) { stores[week].change(put); continue }
      const d = read(WEEK_ + week) || {};
      put(d);
      localStorage.setItem(WEEK_ + week, JSON.stringify(d));
    }
  }

  async function ask(method, body) {
    const r = await fetch(URL_, { method, cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + get(KEY), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    if (r.status == 401) throw Object.assign(Error('refused'), { refused: true });
    if (r.status == 409) return null;
    if (!r.ok) throw Error(String(r.status));
    return r.json();
  }
  async function run() {
    if (busy || !get(KEY)) return;
    busy = true;
    try {
      for (let tries = 0; ; tries++) {
        const { data, etag } = await ask('GET'), base = read(BASE), sent = mine(base), file = merge(base, sent, data);
        // Null means the other device wrote in between: read again.
        if (!same(file, data) && !await ask('PUT', { data: file, etag })) { if (tries < 3) continue; throw Error('busy') }
        localStorage.setItem(BASE, JSON.stringify(file));
        apply(sent, file);
        break;
      }
      S.state = 'on'; S.at = Date.now();
    } catch (e) { S.state = e.refused ? 'refused' : 'down' }
    busy = false;
    changed();
  }

  S.nudge = () => { if (S.state == 'off') return; clearTimeout(timer); timer = setTimeout(() => { if (dirty()) run() }, SETTLE) };
  S.start = (open, redraw) => {
    stores = open; changed = redraw;
    if (S.state == 'off') return;
    run();
    setInterval(() => { if (!document.hidden) run() }, EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden || dirty()) run() });
  };
  // Keeps the key from a private link, and takes it out of the address bar. True if there was one.
  S.take = () => {
    const link = /^#sync=([\w-]{32,})$/.exec(location.hash);
    if (!link) return false;
    history.replaceState(null, '', location.pathname + location.search);
    try { localStorage.setItem(KEY, link[1]); S.state = 'waiting'; S.linked = true } catch {} // eslint-disable-line no-restricted-syntax -- Review then says these picks are only on this device
    return true;
  };
  S.take();
  return S;
})();
if (typeof module != 'undefined') module.exports = Sync;
