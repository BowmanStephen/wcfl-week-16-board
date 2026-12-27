// What must always be true of the board, whatever is on it. Each rule looks at every view or every button it can find,
// so new ones are covered without a new test. A rule reports with say(what is wrong, where) and counts what it looked at with saw(n):
// a rule that finds nothing to look at fails, because a renamed button must not switch a guard off quietly.
const axePath = require.resolve('axe-core');
const { game, numberFor, save, newFeed, week, TIMES } = require('./site.js');

const nine = { UNC: 1, MINN: 1, CAR: 2, ATL: 1, NYJ: 1, TEN: 1, KC: 2 };
const allIn = L => Object.fromEntries(Object.entries(L).map(([ab, u]) => [ab, [u, 'in']]));
const idOf = ab => game(ab).id, nameOf = id => { const g = week.games.find(g => g.id == id); return g ? `${g.a.nm} at ${g.h.nm}` : id };
const same = (a, b) => JSON.stringify(a) == JSON.stringify(b);
const squash = t => t.replace(/\s+/g, ' ').trim();
const where = v => v.join(' > ');
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(i => !same(a[i], b[i]));
const each = (L, run) => Promise.all(L.map(run));

// Helpers that run in the page. Visible means a person could see it now or by scrolling.
const inPage = () => {
  window.guard = {
    visible: e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility != 'hidden' && !e.closest('.vh') },
    label: e => ((e.getAttribute('aria-label') || '') + ' ' + e.innerText).replace(/\s+/g, ' ').trim().slice(0, 90),
    // What kind of button this is, so one of each kind can be pressed: its data names, its place and its words without names or numbers.
    kind: e => { const d = { ...e.dataset }; for (const k in d) if (/^\d{6,}|^[A-Z]{2,4}$|:/.test(d[k])) d[k] = '*';
      return [e.id, JSON.stringify(d), e.getAttribute('aria-pressed') || '', e.getAttribute('aria-disabled') ? 'gray' : '', e.closest('.hl') ? 'top' : ''].join('|') },
    list: () => [...document.querySelectorAll('button')].filter(e => guard.visible(e) && !e.disabled),
  };
};

// Text that breaks where it shouldn't: a figure split over two lines, or words outside the button they belong to.
const cramped = big => {
  const bad = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let looked = 0;
  while (walk.nextNode()) {
    const n = walk.currentNode, t = n.data.trim(), e = n.parentElement;
    if (!t || !guard.visible(e)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const em = parseFloat(getComputedStyle(e).fontSize); // a line is taller than its letters, so measure those
    const R = [...range.getClientRects()].filter(r => r.width > 1).map(r => ({ left: r.left, right: r.right, top: (r.top + r.bottom) / 2 - em * .36, bottom: (r.top + r.bottom) / 2 + em * .36 }));
    if (!R.length) continue; looked++;
    if (big && em > 64) continue; // a headline figure is already large, so nobody needs it at twice the size
    if (t.length < 60) for (const m of n.data.matchAll(/[+\-−]?\d[\d.,]*%?(?:[-–‑]\d+)*/g)) {
      const one = document.createRange(); one.setStart(n, m.index); one.setEnd(n, m.index + m[0].length);
      if (m[0].length > 1 && new Set([...one.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top))).size > 1) bad.push(`"${m[0]}" is split over two lines`);
    }
    const b = e.closest('button'); if (!b) continue;
    const box = b.getBoundingClientRect();
    if (R.some(r => r.right > box.right + 2 || r.left < box.left - 2 || r.bottom > box.bottom + 2 || r.top < box.top - 2)) bad.push(`"${t.slice(0, 40)}" runs ${Math.round(Math.max(...R.flatMap(r => [r.right - box.right, box.left - r.left, r.bottom - box.bottom, box.top - r.top])))}px outside its button`);
  }
  return { bad: [...new Set(bad)], looked };
};

const rules = {
  async 'everything fits'({ open, say, saw }) {
    await each([[320, 1], [360, 1], [390, 1], [768, 1], [1280, 1], [390, 2]], async ([width, text]) => {
      for (const [time, scores, picks] of [[TIMES.night, {}, { ...nine, NYJ: null, UNC: [1, 'in'] }], [TIMES.playing, { PIT: [24, 17], ATL: [31, 28], NYJ: [13, 10, true], KC: [27, 24], CHI: [31, 28], DEN: [24, 10] }, allIn(nine)]]) {
        const b = await open({ width, time, picks, feed: newFeed({ scores }) });
        await b.page.evaluate(inPage); await b.pass(12000);
        for (const v of await b.views()) {
          await b.view(v); await b.unfold(text == 1 ? 25 : 2);
          if (text != 1) await b.page.evaluate(n => { const L = [...document.querySelectorAll('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)]); for (const [e, s] of L) e.style.fontSize = s * n + 'px' }, text);
          const at = `${where(v)} at ${width}px${text != 1 ? ` with text ${text} times the size` : ''}`;
          const wide = await b.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (wide > 0 && text == 1) say('The page scrolls sideways', `${at}, by ${wide}px`);
          const { bad, looked } = await b.page.evaluate(cramped, text != 1); saw(looked);
          for (const x of bad) say(x.includes('split over') ? 'A number is split over two lines' : 'Text doesn\'t fit', `${x}, ${at}`);
          if (text != 1) { await b.page.reload(); await b.ready(); await b.page.evaluate(inPage) }
        }
        await b.close();
      }
    });
  },

  async 'accessible by the axe rules'({ open, say, saw }) {
    await each(['light', 'dark'], async colorScheme => {
      const b = await open({ colorScheme, time: TIMES.playing, picks: { ...nine, CAR: [2, 'in'] }, feed: newFeed({ scores: { PIT: [24, 17] } }) });
      await b.pass(12000); await b.page.addScriptTag({ path: axePath });
      for (const v of await b.views()) {
        await b.view(v); await b.unfold(2);
        // Read out alone, a button that picks a side has to say which game and which number.
        const vague = await b.page.evaluate(games => [...document.querySelectorAll('#list [data-g][data-s]')].filter(e => { const g = games.find(g => g.id == e.dataset.g), n = e.getAttribute('aria-label') || e.innerText; return !(n.includes(g.a) && n.includes(g.h) && /[+\-−]\d|PK/.test(n)) }).map(e => (e.getAttribute('aria-label') || e.innerText).replace(/\s+/g, ' ')), week.games.map(g => ({ id: g.id, a: g.a.nm, h: g.h.nm })));
        if (vague.length) say("A team button's name doesn't say which game", `${where(v)}: "${vague[0]}"`);
        const found = await b.page.evaluate(() => axe.run(document, { resultTypes: ['violations'], rules: { 'label-content-name-mismatch': { enabled: false }, 'heading-order': { enabled: true }, 'target-size': { enabled: true } } }).then(r => ({ passes: r.passes.length, bad: r.violations.map(v => [v.id, v.help, v.nodes[0].html.slice(0, 120), v.nodes.length]) })));
        saw(found.passes);
        for (const [id, help, html, n] of found.bad) say(`${id}: ${help}`, `${where(v)}, ${colorScheme}, ${n} times, such as ${html}`);
      }
      await b.close();
    });
  },

  // Colour is lost in high-contrast themes, and faint in dark mode, so a chosen button needs something else as well.
  async 'what is chosen shows without colour'({ open, say, saw }) {
    const b = await open({ forcedColors: 'active', picks: nine });
    for (const v of await b.views()) {
      await b.view(v);
      const { bad, looked } = await b.page.evaluate(() => {
        const look = e => JSON.stringify([e, ...e.querySelectorAll('*')].map(x => { const s = getComputedStyle(x); return [s.backgroundColor, s.color, s.borderStyle, s.borderWidth, s.borderColor, s.outlineStyle, s.textDecorationLine, s.fontWeight, getComputedStyle(x, '::before').content, getComputedStyle(x, '::after').content] }));
        const on = e => e.getAttribute('aria-pressed') == 'true' || e.hasAttribute('aria-current');
        const bad = []; let looked = 0;
        for (const e of document.querySelectorAll('[aria-pressed=true],[aria-current]')) {
          const other = [...e.parentElement.children].find(x => x != e && x.tagName == e.tagName && !on(x) && x.className == e.className); if (!other) continue;
          looked++; if (look(e) == look(other)) bad.push(e.innerText.replace(/\s+/g, ' ').slice(0, 40));
        }
        return { bad, looked };
      });
      saw(looked);
      if (bad.length) say('Chosen and unchosen look the same in a contrast theme', `${where(v)}: ${[...new Set(bad)].slice(0, 5).join(', ')}`);
    }
    await b.close();
  },

  async 'the keyboard can reach and see everything'({ open, say, saw }) {
    await each([[1280, 'light'], [390, 'dark'], [390, 'light']], async ([width, colorScheme]) => {
      const b = await open({ width, colorScheme, picks: { CAR: 2, UNC: 1 } });
      for (const v of await b.views()) {
        await b.view(v); await b.unfold(1);
        const mouseOnly = await b.page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => { const c = getComputedStyle(e).cursor, r = e.getBoundingClientRect();
          return r.width && !['auto', 'default', 'text', 'not-allowed'].includes(c) && !e.closest('button,a,summary,input,textarea,select,label,[tabindex="0"]') }).map(e => e.className || e.tagName));
        if (mouseOnly.length) say('Something answers the mouse but not the keyboard', `${where(v)}: ${[...new Set(mouseOnly)].slice(0, 3)}`);
        for (const [key, stops] of [['Tab', 45], ['Shift+Tab', 25]]) for (let i = 0; i < stops; i++) {
          await b.page.keyboard.press(key);
          const got = await b.page.evaluate(() => {
            const e = document.activeElement; if (e == document.body || e == document.documentElement) return null;
            const r = e.getBoundingClientRect(), s = getComputedStyle(e), x = Math.min(innerWidth - 2, Math.max(2, r.left + r.width / 2));
            const hit = y => { const t = document.elementFromPoint(x, y); return !!t && (e.contains(t) || t.contains(e)) };
            const rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return m[3] === 0 ? null : m };
            const lum = c => [0, 1, 2].map(i => c[i] / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
            let p = parseFloat(s.outlineOffset) < 0 ? e : e.parentElement, bg = null; for (; p && !bg; p = p.parentElement) bg = rgb(getComputedStyle(p).backgroundColor);
            const line = s.outlineStyle == 'none' ? null : rgb(s.outlineColor), a = line && lum(line), z = lum(bg || [255, 255, 255]);
            return { name: (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.tagName).replace(/\s+/g, ' ').slice(0, 40), top: hit(r.top + 5), low: hit(r.bottom - 5), tall: r.height > innerHeight * .8, ring: line ? (Math.max(a, z) + .05) / (Math.min(a, z) + .05) : 0 };
          });
          if (!got) break; saw(1);
          if (!got.tall && (!got.top || !got.low)) say('What you tab to is hidden', `${got.name}, ${where(v)} at ${width}px, by ${key}`);
          if (got.ring < 3) say('The focus ring is too faint', `${got.name}, ${where(v)}, ${colorScheme}, ${got.ring.toFixed(1)} to 1`);
        }
      }
      await b.close();
    });
    const b = await open({}); // a first visit, nothing picked
    for (const v of await b.views()) {
      await b.view(v);
      const over = await b.page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { if (getComputedStyle(e).position != 'fixed' || !e.getBoundingClientRect().height || !e.innerText.trim()) continue; return e.innerText.slice(0, 60) } });
      if (over) say('Something floats over the board before you have picked anything', `${where(v)}: ${over}`);
    }
    await b.close();
  },

  async 'the words and numbers read right'({ open, say, saw }) {
    await each([[TIMES.night, {}, nine], [TIMES.night, null, nine], [TIMES.playing, { PIT: [24, 17], ATL: [0, 0], NYJ: [13, 10, true] }, allIn(nine)]], async ([time, scores, picks]) => {
      const feed = newFeed(scores ? { scores } : { down: true }), b = await open({ time, picks, feed });
      await b.pass(12000);
      for (const v of await b.views()) {
        await b.view(v); await b.unfold();
        const text = await b.text('main'); saw(text.length);
        for (const [re, what] of [[/.{0,30}\b(NaN|undefined|Infinity|\[object)\b.{0,20}/, 'A broken value'], [/.{0,30}(?:^|[\s(])-\d[\d.]*.{0,20}/m, 'A hyphen where a minus belongs'], [/.{0,20}(?<![\d.,−+-])\b1 (units|picks|games|leans|points)\b.{0,10}/, 'A plural after one']]) { const m = re.exec(text); if (m) say(what, `${where(v)}: ${squash(m[0])}`) }
        const ends = await b.page.evaluate(() => [...new Set([...document.querySelectorAll('.xl')].map(e => e.parentElement))].map(c => [...c.querySelectorAll('.xl')].map(e => e.innerText)).filter(L => L.length > 1 && new Set(L).size < L.length)[0]);
        if (ends) say('Both ends of a chart have the same label', `${where(v)}: ${ends}`);
      }
      // Whichever side you take, the game names the side the board leans to, and gives the market for the side you're on.
      if (time == TIMES.night && scores) for (const ab of ['PIT', 'CAR']) {
        const c = await open({ time, picks: { [ab]: 1 }, phone: true, width: 390, height: 844 }), id = idOf('CAR'); await c.view((await c.views()).find(v => v.at(-1).startsWith('NFL')));
        await c.page.evaluate(id => { const r = document.querySelector('#g' + id).querySelector('[aria-expanded=false]'); window.guardRow = r?.innerText || ''; r?.click() }, id);
        const t = squash(await c.text('#g' + id)).replaceAll('−', '-'), m = /Market (CAR|PIT) ([+-][\d.]+)/.exec(t); saw(1);
        const row = squash(await c.page.evaluate(() => guardRow));
        if (ab == 'PIT' && row && !/lean/i.test(row)) say('Going against the board hides its lean', row);
        if (m && m[1] != ab) say('The market is given for the side you did not take', `with ${ab} taken it says "${m[0]}"`);
        await c.close();
      }
      // A difference has to match the two figures beside it.
      const markets = (await b.views()).find(v => /market/i.test(v.at(-1)));
      if (markets) for (let i = 0; i < 12; i++) {
        week.games.forEach((g, n) => { feed.cover[g.h.ab] = ((n * 37 + i * 61) % 97 - 48) / 1013; feed.kalshi[g.h.ab] = ((n * 53 + i * 29) % 89 - 44) / 997 });
        await b.pass(11000); await b.view(markets);
        const t = squash(await b.text('#list')), m = /([\d.]+) pts.{0,90}?([\d.]+)%, Kalshi ([\d.]+)%/.exec(t); if (m) saw(1);
        if (m && Math.abs(Math.abs(m[2] - m[3]) - m[1]) > .051) say("A gap doesn't match the figures beside it", squash(m[0]));
        const sort = b.page.locator('#list button', { hasText: /^Gap$/ });
        if (await sort.count()) {
          await sort.click(); saw(1); const rows = await b.page.evaluate(() => [...document.querySelectorAll('#list li')].map(e => e.innerText.match(/\d+\.\d%/g)).filter(L => L?.length >= 2).map(([pm, k]) => Math.abs(parseFloat(pm) - parseFloat(k))));
          const wrong = rows.findIndex((x, i) => i && x > rows[i - 1] + .11); if (wrong > 0) say("Games sorted by gap aren't in the order of the figures shown", `${rows[wrong].toFixed(1)} comes after ${rows[wrong - 1].toFixed(1)}`);
        }
      }
      await b.close();
    });
  },

  async 'every price says how old it is'({ open, say, saw }) {
    const old = await open({ feed: newFeed({ down: true }), picks: nine });
    for (const v of await old.views()) {
      await old.view(v); await old.unfold(3);
      const { bad, looked } = await old.page.evaluate(() => {
        const source = /\b(Sportsbooks|Polymarket|Kalshi)\b/, chance = /\d\d?\.\d%/, time = /\b\d{1,2}(:\d\d)? ?[AP]M\b|at kickoff/, blocks = [...document.querySelectorAll('article *')].filter(e => source.test(e.innerText) && chance.test(e.innerText) && e.getBoundingClientRect().height);
        const least = blocks.filter(e => !blocks.some(x => x != e && e.contains(x)));
        return { looked: least.length, bad: least.filter(e => !time.test(e.innerText) && !time.test(e.parentElement.closest('div,section,li')?.querySelector('.key')?.innerText || '')).map(e => e.innerText.replace(/\s+/g, ' ').slice(0, 80)) };
      });
      saw(looked); if (bad.length) say('A price has no time on it', `${where(v)}: ${bad[0]}`);
    }
    await old.close();
    // The number you're about to lock in says when it was read, and a list to pick from holds only games you can pick.
    const lock = await open({ picks: { ...nine, KC: 3 } });
    for (const v of await lock.views()) {
      await lock.view(v);
      const bare = await lock.page.evaluate(() => { const e = [...document.querySelectorAll('.hl button')].find(e => /^It's in/.test(e.innerText)); return e && [!!/Splash number[^.]*\d ?[AP]M\b/.test(e.closest('.hl').innerText), e.closest('.hl').innerText] });
      if (bare) { saw(1); if (!bare[0]) say("The number you're about to lock in doesn't say how old it is", squash(bare[1]).slice(0, 120)) }
    }
    await lock.close();
    const shut = await open({ time: TIMES.playing });
    for (const v of (await shut.views()).filter(v => /^(edges|best)/i.test(v.at(-1)))) {
      await shut.view(v); saw(1); const over = await shut.page.evaluate(() => [...document.querySelectorAll('#list article')].map(a => a.innerText).filter(t => /closed|started|Q\d|Final|No score/i.test(t.slice(0, 80)))[0]);
      if (over) say('A list of prices to take still has a game that has started', `${where(v)}: ${squash(over).slice(0, 60)}`);
    }
    await shut.close();
    // The feeds stop while games are on.
    const feed = newFeed({ scores: { PIT: [24, 17], ATL: [10, 3], KC: [0, 0] } }), b = await open({ time: TIMES.playing, picks: allIn(nine), feed });
    await b.pass(12000); feed.down = true; await b.pass(10 * 60e3);
    for (const v of await b.views()) {
      await b.view(v); await b.unfold(); const text = await b.text('main'); saw(1);
      const m = /.{0,40}(Covering by|Short by|On the number|Prices are live|(Polymarket|Kalshi|Sportsbooks) live).{0,30}/.exec(text);
      if (m) say('It still calls old scores or prices live, ten minutes after the feeds stopped', `${where(v)}: ${squash(m[0])}`);
    }
    await b.close();
  },

  async 'kickoff moves nothing under you'({ open, say, saw }) {
    const probe = await open({}), views = await probe.views(); await probe.close();
    await each(views, async v => {
      const at = where(v), start = (o = {}) => open({ time: TIMES.kickoff, picks: { CAR: 2, TEN: 1, KC: 1 }, ...o });
      // The pointer rests on a side that's still open.
      const under = b => b.page.evaluate(() => { const e = window.guardSpot && document.elementFromPoint(...guardSpot)?.closest('button'); return e ? JSON.stringify([e.dataset.g || e.dataset.i || e.dataset.take, e.dataset.s, e.dataset.x]) : 'nothing' });
      for (const phone of [false, true]) {
        const b = await start(phone ? { phone, width: 390, height: 844 } : {}); await b.view(v);
        const n = await b.page.evaluate(id => { const L = [...document.querySelectorAll(`#list [data-g="${id}"],#list [data-i="${id}"],#list [data-take="${id}"]`)].filter(e => !e.disabled && e.getBoundingClientRect().height); if (!L.length) return 0; L[0].scrollIntoView({ block: 'center' }); const r = L[0].getBoundingClientRect(); window.guardSpot = [r.left + 30, r.top + r.height / 2]; return 1 }, idOf('TEN'));
        if (n) { saw(1); if (!phone) await b.page.mouse.move(...await b.page.evaluate(() => guardSpot)); await b.page.waitForTimeout(50); const was = await under(b); await b.pass(90000); await b.page.waitForTimeout(150); const now = await under(b); if (was != now && (!phone || /\d/.test(now))) say('Kickoff puts a different button under your finger', `${at}${phone ? ' on a phone' : ''}: ${was}, then ${now}`) }
        await b.close();
      }
      const b = await start(); await b.view(v); await b.unfold(99);
      // One panel open per game, a different one each time, and the keyboard on it.
      const panels = () => b.page.evaluate(() => [...document.querySelectorAll('details[open]')].map(d => (d.closest('article')?.id || 'page') + ' ' + d.querySelector('summary').innerText).sort());
      const had = await b.page.evaluate(id => { const L = [...document.querySelectorAll('details')]; L.forEach(d => d.open = false); const mine = L.filter(d => d.closest('article')?.id == 'g' + id); mine[0] && (mine[0].open = true); mine[0]?.querySelector('summary').focus(); return mine.length }, idOf('CAR'));
      if (had) {
        saw(1); const was = await panels(); await b.pass(60000); const now = await panels();
        const here = await b.page.evaluate(id => !!document.querySelector('#g' + id), idOf('CAR')); // a list of open games lets it go
        if (here && !same(was, now)) say('Kickoff opens or closes a panel', `${at}: ${was} became ${now}`);
        if (await b.page.evaluate(() => document.activeElement == document.body)) say('Kickoff takes the keyboard off the page', `${at}, on a panel`);
      }
      await b.close();
      // The keyboard on each kind of control a closing game has.
      const c = await start(), kinds = await (async () => { await c.view(v); return c.page.evaluate(id => [...document.querySelectorAll(`#list [data-g="${id}"],#list [data-i="${id}"],#list [data-r="${id}"],.hl .go`)].filter(e => !e.disabled && e.getBoundingClientRect().height).length, idOf('CAR')) })();
      await c.close();
      for (let i = 0; i < Math.min(kinds, 8); i++) {
        const b = await start(); await b.view(v); saw(1);
        const name = await b.page.evaluate(([id, i]) => { const e = [...document.querySelectorAll(`#list [data-g="${id}"],#list [data-i="${id}"],#list [data-r="${id}"],.hl .go`)].filter(e => !e.disabled && e.getBoundingClientRect().height)[i]; e.focus(); return (e.getAttribute('aria-label') || e.innerText || e.placeholder).replace(/\s+/g, ' ') }, [idOf('CAR'), i]);
        await b.pass(60000);
        if (await b.page.evaluate(() => document.activeElement == document.body)) say('Kickoff takes the keyboard off the page', `${at}, on ${name}`);
        await b.close();
      }
      // Kickoff has passed but the page hasn't redrawn yet: nothing on it may change a game that has started.
      const d = await start(); await d.view(v); await d.page.evaluate(inPage);
      const L = await d.page.evaluate(() => { const n = Date.now; Date.now = () => n() + 25000; const seen = new Set(); return guard.list().map((e, i) => [i, guard.kind(e)]).filter(([, k]) => !seen.has(k) && seen.add(k)).map(x => x[0]) });
      const raw = await d.raw(), shut = week.games.filter(g => Date.parse(g.t) <= Date.parse(TIMES.kickoff) + 25000).map(g => g.id);
      for (const i of L.slice(0, 40)) {
        const was = await d.picks(), name = await d.page.evaluate(i => { const e = guard.list()[i]; if (!e || e.closest('#nav,#sub')) return; const t = guard.label(e); e.click(); return t }, i); if (!name) continue; saw(1);
        const hit = changed(was, await d.picks()).filter(id => shut.includes(id)); if (hit.length && !/undo/i.test(name)) say('A press after kickoff still changes the game', `${at}: "${name}" on ${nameOf(hit[0])}`);
        if (hit.length || await d.raw() != raw) { await d.restore(raw); await d.view(v); await d.page.evaluate(inPage); await d.page.evaluate(() => { const n = Date.now; Date.now = () => n() + 25000 }) }
      }
      await d.close();
    });
    // The last prices seen before kickoff stay as they were. They differ from the week file's, so falling back to those shows.
    const cover = Object.fromEntries(week.games.map(g => [g.h.ab, .061])), b = await open({ time: TIMES.kickoff, picks: { CAR: 2 }, feed: newFeed({ cover, kalshi: cover, win: { CAR: .713 } }) });
    const all = (await b.views()).find(v => /nfl/i.test(v.at(-1))); await b.view(all); await b.pass(11000); await b.unfold();
    const prices = () => b.page.evaluate(id => [...document.querySelector('#g' + id).querySelectorAll('.cov')].map(e => e.innerText.match(/\d+\.\d%/g)).flat(), idOf('CAR'));
    const was = await prices(); b.feed.down = true; await b.pass(60000); await b.unfold(); const now = await prices(); saw(was.length);
    if (was.some(x => !now.includes(x))) say('The prices from before kickoff change after it', `${was} became ${now}`);
    await b.close();
    // What the board saw at kickoff is still there after a refresh, with the feeds down.
    const live = newFeed({ cover, kalshi: cover }), k = await open({ time: '2026-12-27T17:55:00Z', picks: allIn({ CAR: 2 }), feed: live }), nfl = (await k.views()).find(v => /nfl/i.test(v.at(-1)));
    const figures = async b => { await b.view(nfl); await b.unfold(); return b.page.evaluate(id => [...document.querySelector('#g' + id).querySelectorAll('details')].map(d => d.textContent).concat(document.querySelector('#g' + id).innerText).join(' ').match(/\d+\.\d%/g) || [], idOf('CAR')) };
    await k.pass(7 * 60e3); live.down = true; const saw1 = await figures(k); await k.page.reload(); await k.ready(); const later = await figures(k); await k.close();
    const plain = await open({ time: '2026-12-27T18:02:00Z', picks: allIn({ CAR: 2 }), feed: newFeed({ down: true }) }), never = await figures(plain); await plain.close();
    const only = saw1.filter(x => !never.includes(x)); saw(only.length);
    if (only.length && !only.some(x => later.includes(x))) say('The price seen at kickoff is gone after a refresh', `${[...new Set(only)]}`);
    // Undo has to outlive kickoff, however early the press was.
    for (const [time, wait] of [['2026-12-27T17:59:30Z', 60e3], ['2026-12-27T17:44:00Z', 17 * 60e3]]) for (const press of [/^(It's in|Not in yet|Mark .* in)/i, /^(×|Drop|Remove)/]) {
      const b = await open({ time, picks: { CAR: 2 } }), card = (await b.views()).find(v => v[0] == 'Card'); await b.view(card);
      const undo = () => b.page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().height && /undo/i.test(e.innerText)).length);
      const done = await b.page.evaluate(re => { const e = [...document.querySelectorAll('button')].find(e => e.getBoundingClientRect().height && !e.disabled && new RegExp(re, 'i').test((e.innerText || e.getAttribute('aria-label')).trim())); e?.click(); return !!e }, press.source);
      if (done && await undo()) { saw(1); await b.pass(wait); if (!await undo()) say('Undo disappears at kickoff', `pressed ${Math.round((Date.parse('2026-12-27T18:00Z') - Date.parse(time)) / 6e4)} minutes before`) }
      await b.close();
    }
  },

  async 'a price change moves nothing under you'({ open, say, saw }) {
    const probe = await open({}), views = await probe.views(); await probe.close();
    await each(views, async v => {
      const feed = newFeed(), b = await open({ feed, picks: nine }); await b.pass(11000); await b.view(v);
      const n = await b.page.evaluate(() => [...document.querySelectorAll('#list button')].filter(e => (e.dataset.go || e.dataset.jump || e.dataset.open || e.dataset.i) && !e.disabled).length);
      for (const i of [0, 4, 9].filter(i => i < n)) {
        const who = () => b.page.evaluate(() => { const e = document.activeElement, d = e.dataset; return e == document.body ? 'nothing' : d.go || d.jump || d.open || d.i || 'something else' });
        await b.page.evaluate(i => [...document.querySelectorAll('#list button')].filter(e => (e.dataset.go || e.dataset.jump || e.dataset.open || e.dataset.i) && !e.disabled)[i].focus(), i);
        const was = await who(); saw(1);
        week.games.forEach((g, n) => { feed.cover[g.h.ab] = ((n * 41 + i * 17) % 23 - 11) / 60; feed.win[g.a.ab] = .1 + ((n * 7 + i * 5) % 17) / 21 });
        await b.pass(12000); const now = await who();
        if (was != now) say('A price change moves the keyboard to another game', `${where(v)}: ${nameOf(was)} became ${nameOf(now)}`);
      }
      await b.close();
    });
  },

  // Press one of every kind of button there is, twice in the same spot and twice by keyboard.
  async 'a press does one thing, to the pick it names'({ open, say, saw }) {
    const long = Object.fromEntries(Object.entries(nine).map(([ab, u]) => [ab, u]));
    const starts = [
      ['an empty card', { picks: {} }], ['nine units', { picks: long }], ['nine units on a phone', { picks: long, phone: true, width: 390, height: 844 }],
      ['ten units', { picks: { ...nine, KC: 3 } }], ['ten, two of them in', { picks: { ...nine, KC: 3, ...allIn({ UNC: 1, MINN: 1 }) } }], ['two over, all in', { picks: allIn({ ...nine, CAR: 1, KC: 1, GB: 1, DET: 1 }) }],
      ['ten, all in but one', { picks: { ...allIn({ ...nine, KC: 3 }), TEN: 1 } }], ['a full card with a swap in it', { picks: { ...nine, GB: 1 } }],
      ['the last hour', { time: TIMES.lastHour, picks: { ...nine, ...allIn({ UNC: 1, MINN: 1 }) } }], ['the last hour, no sizes', { time: TIMES.lastHour, picks: { CAR: null, NYJ: null } }],
      ['the last hour on a phone, nothing fits', { time: TIMES.lastHour, phone: true, width: 390, height: 844, picks: { ...allIn({ UNC: 1, MINN: 1 }), ATL: 1, NYJ: 1, TEN: 1, KC: 3, CAR: null } }],
      ['two missed', { time: TIMES.playing, picks: { ATL: 1, NYJ: 1, KC: 2 } }],
    ];
    const tried = {}, quiet = new Set();
    const several = /\b(all|other|both|undo|mark|copy|leans|do it)\b/i;
    const queue = [...starts];
    await each([1, 2, 3, 4, 5, 6], async () => {
      for (let job; job = queue.shift();) {
        const [name, options] = job, b = await open(options), raw = await b.raw(), done = new Set();
        const list = () => b.page.evaluate(() => { const seen = new Set(); return guard.list().map((e, i) => ({ i, kind: guard.kind(e), name: guard.label(e), team: !!e.dataset.g })).filter(x => !seen.has(x.kind) && seen.add(x.kind)) });
        const reset = async path => { await b.restore(raw); await b.page.evaluate(inPage); await b.view(path.view); for (const k of path.before) { await b.page.evaluate(k => guard.list().find(e => guard.kind(e) == k)?.click(), k); await b.pass(900) } };
        await b.page.evaluate(inPage);
        const paths = []; const add = async (view, before) => { for (const x of await list()) { const once = x.kind + (x.team ? where(view) : ''); if (!done.has(once)) { done.add(once); paths.push({ view, before, once, ...x }) } } };
        const views = (await b.views()).filter(v => !/works|review/i.test(v.at(-1)));
        for (const v of views) { await b.view(v); await add(v, []) }
        for (const p of paths) { // grows as presses bring up new buttons
          if (/^(nav|sub)/.test(p.kind) || paths.indexOf(p) > 70) continue;
          const at = `${name}, ${where(p.view)}: "${p.name}"`, target = () => b.page.evaluateHandle(k => { const e = guard.list().find(e => guard.kind(e) == k); e?.scrollIntoView({ block: 'center' }); return e }, p.kind);
          if (quiet.has(p.kind) || (tried[p.once] = (tried[p.once] || 0) + 1) > (p.team ? 2 : 3)) continue; // three different cards are enough for one kind of button
          await reset(p); saw(1);
          let e = (await target()).asElement(); if (!e) continue;
          const first = await b.picks(), named = await e.evaluate(e => [...Object.values(e.dataset), ...Object.values(e.closest('li,article,section,[data-d]')?.dataset || {}), e.closest('article')?.id || ''].join(' ') + ' ' + guard.label(e) + ' ' + (e.closest('.hl,li,article')?.innerText || ''));
          const names = id => { const g = week.games.find(g => g.id == id); return named.includes(id) || [g?.a, g?.h].some(t => t && (named.includes(t.nm) || new RegExp(`\\b${t.ab}\\b`).test(named))) };
          const box = await e.boundingBox(); if (!box) continue;
          const x = box.x + box.width / 2, y = box.y + box.height / 2, undoWas = await b.page.locator('button', { hasText: /^Undo/ }).count();
          const grayWas = await e.evaluate(e => e.getAttribute('aria-disabled') == 'true' ? [...document.querySelectorAll('#list *')].filter(e => !e.children.length && e.innerText?.trim()).map(e => e.innerText) : null);
          await b.page.mouse.click(x, y); await b.pass(150);
          const second = await b.picks(), one = changed(first, second);
          if (!several.test(p.name) && one.some(i => !names(i))) say("A button changes a pick it doesn't name", `${at} changed ${nameOf(one.find(i => !names(i)))}`);
          // A button that can't work right now says why, where you can see it.
          if (await e.evaluate(e => e.isConnected && e.getAttribute('aria-disabled') == 'true').catch(() => false) && !one.length) {
            const inView = await b.page.evaluate(() => [...document.querySelectorAll('#list *')].filter(e => !e.children.length && e.innerText?.trim()).filter(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.height && t && (t == e || t.contains(e) || e.contains(t)) }).map(e => e.innerText));
            const before = grayWas; if (before && !inView.some(t => !before.includes(t) && t.length > 12)) say("A grayed button doesn't say why, in sight", at);
          }
          await b.page.mouse.click(x, y); await b.pass(700);
          const two = changed(second, await b.picks()).filter(i => !one.includes(i) && (several.test(p.name) || !names(i)));
          if (two.length) say('A second tap in the same spot changes another pick', `${at}, then ${nameOf(two[0])}`);
          // Undo puts back exactly what the press changed.
          if (one.length) {
            await reset(p); const again = (await target()).asElement(); await again?.evaluate(e => e.click()); await b.pass(900);
            const undo = b.page.locator('button', { hasText: /^Undo/ });
            if (await undo.count() > undoWas) {
              saw(1); await undo.first().evaluate(e => e.click()); await b.pass(200); const back = await b.picks(), tidy = L => Object.fromEntries(Object.keys(L).sort().map(i => [i, [L[i].side, L[i].units ?? null, L[i].reason || '', L[i].number ?? null, !!L[i].forgot]]));
              if (!same(tidy(first), tidy(back))) say("Undo doesn't put everything back", `${at}: ${changed(tidy(first), tidy(back)).map(i => `${nameOf(i)} was ${tidy(first)[i]}, now ${tidy(back)[i]}`)}`);
            }
            // After a refresh Undo is gone, and there still has to be a way to change it.
            const id = one[0], open_ = Date.parse(week.games.find(g => g.id == id).t) > Date.parse(options.time || TIMES.night);
            if (second[id] && one.length == 1 && (!open_ || await undo.count() == undoWas)) {
              await reset(p); await (await target()).asElement()?.evaluate(e => e.click()); await b.pass(500); await b.page.reload(); await b.ready(); await b.page.evaluate(inPage); { let way = 0; for (const v of await b.views()) { await b.view(v); way += await b.page.evaluate(id => [...document.querySelectorAll(`[data-i="${id}"],[data-s][data-g="${id}"]`)].filter(e => !e.disabled && e.getBoundingClientRect().height).length, id) } if (!way) say("After a refresh there's no way to change this back", at) }
            }
          }
          if (!one.length && same(first, await b.picks()) && /^\|\{"(open|f|by|span|place|jump|go|news)/.test(p.kind)) quiet.add(p.kind);
          // The same by keyboard: focus stays on the page and in sight, and a second Enter touches nothing else.
          await reset(p); e = (await target()).asElement(); if (!e) continue;
          const top = await e.evaluate(e => !!e.closest('.hl'));
          await e.focus(); await b.page.keyboard.press('Enter'); await b.pass(150);
          const k1 = await b.picks(), kOne = changed(first, k1);
          await b.page.keyboard.press('Enter'); await b.pass(700);
          const kTwo = changed(k1, await b.picks()).filter(i => !kOne.includes(i) && !names(i));
          if (kTwo.length) say('A second Enter changes another pick', `${at}, then ${nameOf(kTwo[0])}`);
          await reset(p); e = (await target()).asElement(); if (!e) continue;
          await e.focus(); await b.page.keyboard.press('Enter'); await b.pass(1000);
          const focus = await b.page.evaluate(() => { const e = document.activeElement; if (e == document.body) return { bad: 'gone' }; const r = e.getBoundingClientRect(); return { bad: r.bottom <= 0 || r.top >= innerHeight ? 'off screen' : '', on: e.matches('button') && !e.closest('.hl') && (e.dataset.i || e.dataset.take || e.dataset.g), name: guard.label(e) } });
          if (focus.bad) say(`After Enter, the keyboard is ${focus.bad}`, at);
          if (!top && kOne.length && week.games.some(g => g.id == focus.on) && !kOne.includes(focus.on)) say("After Enter, the keyboard is on another pick's button", `${at}, then on "${focus.name}"`);
          await add(p.view, [...p.before, p.kind].slice(0, 2));
        }
        await b.close();
      }
    });
    // A pick taken off and put back is the same pick, and taking one off leaves the panels open in the games around it.
    const saved = save({ UNC: 1, MINN: 1, CAR: 1, ATL: 1 }); saved['more:' + idOf('MINN')].reason = 'Hook'; saved['more:' + idOf('MINN')].units = 2;
    const off = await open({ saved });
    for (const v of (await off.views()).filter(v => !/card|market|works|watch|review/i.test(v.at(-1)))) {
      await off.restore(JSON.stringify(saved)); await off.view(v); await off.unfold();
      const side = off.page.locator('#list [data-s=MINN]').first(); if (!await side.count()) continue; saw(1);
      const panels = () => off.page.evaluate(skip => [...document.querySelectorAll('article')].filter(a => a.id != skip).map(a => a.id + ': ' + [...a.querySelectorAll('details[open]')].map(d => d.querySelector('summary').innerText).join(', ')).sort(), 'g' + idOf('MINN'));
      await off.page.evaluate(() => [...document.querySelectorAll('article')].forEach((a, i) => a.querySelectorAll('details').forEach((d, n) => d.open = n == i % 2))); // a different one in each game
      const was = await panels(); await side.evaluate(e => e.click()); await off.pass(300); const now = await panels();
      const lost = was.find(x => !now.includes(x)); if (lost) say('Taking a pick off closes panels in other games', `${where(v)}: ${nameOf(lost.slice(1).split(':')[0])}`);
      await off.pass(700); if (!await side.count()) continue;
      await side.evaluate(e => e.click()); await off.pass(300); const back = (await off.picks())[idOf('MINN')];
      if (back && 'units' in back && (back.units != 2 || back.reason != 'Hook')) say('Tapping a side off and on again loses its size or reason', `${where(v)}: a 2 for "Hook" became a ${back.units} for "${back.reason}"`);
    }
    await off.close();
    // The same when it's dropped on the Card and taken back from the board's lean.
    const lean = await open({ picks: { CAR: 1 } }); await lean.view((await lean.views()).find(v => v[0] == 'Card'));
    const press = re => lean.page.evaluate(([id, re]) => { const e = [...document.querySelectorAll(`#list [data-i="${id}"]`)].find(e => new RegExp(re).test((e.getAttribute('aria-label') || '') + e.innerText)); e?.click(); return !!e }, [idOf('CAR'), re]);
    const held = (await lean.picks())[idOf('CAR')];
    if (await press('^Drop')) { await lean.pass(1500); if (await press('^Take')) { saw(1); await lean.pass(300); const back = (await lean.picks())[idOf('CAR')]; if (back && (back.units != held.units || back.reason != held.reason)) say('Tapping a side off and on again loses its size or reason', `Card: a ${held.units} dropped and taken back became a ${back.units}`) } }
    await lean.close();
    // The sportsbooks move while another feed is still being waited for, so the page hasn't redrawn. A button still does what it says.
    await each([nine, { ...nine, KC: 3, CAR: 3 }, { ...nine, GB: 1 }], async picks => {
      const feed = newFeed(), b = await open({ picks, feed }); await b.view((await b.views()).find(v => v[0] == 'Card')); await b.page.evaluate(inPage);
      const go = b.page.locator('.hl button.go').first(); if (!await go.count()) return b.close();
      await b.pass(50e3); const named = squash(await go.innerText() + ' ' + (await go.getAttribute('aria-label') || '')), was = await b.picks(); saw(1);
      feed.hang = 'clob'; feed.asked.clear(); for (const g of week.games) feed.lines[g.h.ab] = game('KC') == g ? -9 : 0; // a big move toward your side of a game
      for (let i = 0; i < 25 && !feed.asked.has('api.actionnetwork.com'); i++) await b.pass(1000);
      await b.page.waitForTimeout(100); if (named.startsWith(squash(await go.innerText()))) await go.evaluate(e => e.click());
      const stray = changed(was, await b.picks()).find(id => { const g = week.games.find(g => g.id == id); return ![g.a, g.h].some(t => named.includes(t.nm)) });
      if (stray) say("A button changes a pick it doesn't name", `"${named}" changed ${nameOf(stray)} after the market moved`);
      await b.close();
    });
    // Another tab marks the pick in while the button is held down.
    const b = await open({ picks: { ...nine, KC: 3 } }); const card = (await b.views()).find(v => v[0] == 'Card'); await b.view(card);
    const go = b.page.locator('.hl [data-x=in],[data-x=in]').first();
    if (await go.count()) {
      const id = await go.getAttribute('data-i'), was = await b.picks(), box = await go.boundingBox(); saw(1);
      await b.page.mouse.move(box.x + 10, box.y + 10); await b.page.mouse.down();
      await b.page.evaluate(([k, id, n]) => { const d = JSON.parse(localStorage.getItem(k)); d['more:' + id] = { ...d['more:' + id], number: n, at: Date.now() }; localStorage.setItem(k, JSON.stringify(d)); dispatchEvent(new StorageEvent('storage', { key: k })) }, ['wcfl-week-16', id, numberFor(was[id].side)]);
      await b.page.mouse.up(); await b.pass(200); const hit = changed(was, await b.picks()).filter(i => i != id);
      if (hit.length) say('A button that changes while you hold it acts on another pick', nameOf(hit[0]));
    }
    await b.close();
  },

  async 'saved picks are never lost, and never run'({ open, say, saw }) {
    // Two tabs.
    const a = await open({}), nfl = v => v.at(-1).startsWith('NFL'), z = await a.tab(); await z.ready();
    for (const t of [a, z]) await t.view((await t.views()).find(nfl));
    for (const [t, ab] of [[a, 'CAR'], [a, 'KC'], [z, 'NYJ']]) await t.page.locator(`#list [data-s=${ab}]`).click();
    const L = Object.values(await a.picks()).map(p => p.side).sort(); saw(1);
    if (!same(L, ['CAR', 'KC', 'NYJ'])) say('A second tab wipes picks', `CAR, KC and NYJ were picked, and ${L} are saved`);
    await a.close();
    const c = await open({ picks: nine }), card = v => v[0] == 'Card', y = await c.tab(); await y.ready();
    for (const t of [c, y]) await t.view((await t.views()).find(card));
    const field = `#list input[data-r="${idOf('CAR')}"]`;
    if (await c.page.locator(field).count()) {
      saw(1); await c.page.locator(field).last().fill('first'); await c.page.locator('h1').click(); await y.page.locator(field).last().fill('second'); await y.page.waitForTimeout(100); await c.pass(61000);
      const got = await c.page.locator(field).last().inputValue(); if (got != 'second') say("A reason typed in another tab doesn't show, so the next key would overwrite it", `shows "${got}"`);
    }
    await c.close();
    // Typing in a field, or emptying it, leaves you in that field.
    for (const [time, picks, scores] of [[TIMES.night, nine, {}], [TIMES.late, allIn(nine), { PIT: [24, 17, true], ATL: [10, 30, true], KC: [20, 23, true] }]]) {
      const t = await open({ time, picks, feed: newFeed({ scores }) }); await t.pass(12000);
      for (const v of await t.views()) {
        await t.view(v); const fields = t.page.locator('main input:visible, main textarea:visible'), n = Math.min(2, await fields.count());
        for (let i = 0; i < n; i++) {
          const f = fields.nth(i), about = () => t.page.evaluate(() => { const e = document.activeElement; return e == document.body ? 'nothing' : (e.getAttribute('aria-label') || '') + (e.labels?.[0]?.innerText || '') }); saw(1);
          await f.click(); const was = await about(); await t.page.keyboard.type('A few words'); await t.page.keyboard.press('ControlOrMeta+a'); await t.page.keyboard.press('Delete'); await t.pass(300);
          if (await about() != was) say('Emptying a field moves you to something else', `${where(v)}: "${was.slice(0, 60)}" became "${(await about()).slice(0, 60)}"`);
        }
      }
      await t.close();
    }
    // A browser that won't save.
    const b = await open({ init: () => { Storage.prototype.setItem = () => { throw Error('full') } } }); await b.view((await b.views()).find(nfl)); const was = await b.text('main');
    await b.page.locator('#list [data-s=CAR]').click(); const fresh = (await b.text('main,#slip')).split('\n').filter(t => !was.includes(t)).join(' '); saw(1);
    if (!/sav(e|ed|ing)/i.test(fresh)) say("Nothing says the browser didn't save your pick", squash(fresh).slice(0, 100));
    await b.close();
    // Words from a save or a feed that carry code.
    const bad = '"><img src=x onerror="window.hit=1">', hostile = save(allIn(nine)), id = idOf('CAR');
    const saves = [{ ...hostile, ...Object.fromEntries(week.games.map(g => ['more:' + g.id, { ...(hostile['more:' + g.id] || {}), reason: bad }])), ['answer:' + id]: bad, ['final:' + id]: [bad, bad], ['kick:' + id]: { number: bad, home: bad, at: bad } },
      { ...hostile, ['pick:' + id]: bad, ['more:' + id]: { side: bad, units: bad, reason: bad, number: bad, at: bad } }];
    await each(saves, async saved => {
      for (const time of [TIMES.night, TIMES.playing]) {
        const b = await open({ saved, time, feed: newFeed({ text: bad, scores: { PIT: [24, 17, true] } }) }); await b.pass(12000);
        for (const v of await b.views()) { await b.view(v); await b.unfold(3); await b.page.waitForTimeout(30); saw(1); if (await b.page.evaluate(() => window.hit || document.querySelector('img[src=x]'))) { say('Code in a save or a feed runs on the page', where(v)); break } }
        await b.close();
      }
    });
    // A refresh when the feeds are down still shows how finished games ended.
    const feed = newFeed({ scores: { PIT: [24, 17, true], ATL: [10, 30, true], KC: [20, 23, true] } }), r = await open({ time: TIMES.late, picks: allIn(nine), feed }); await r.pass(12000);
    const ended = async () => { const out = {}; for (const v of await r.views()) if (!/works|market|watch/i.test(v.at(-1))) { await r.view(v); out[where(v)] = (await r.text('#list')).match(/\b(Won|Lost|Push|Covered|Missed by|\d+ won|\d+-\d+,)\b/g)?.length || 0 } return out };
    const before = await ended(); feed.down = true; await r.page.reload(); await r.ready(); const after = await ended();
    for (const k in before) { saw(before[k]); if (after[k] < before[k]) say('A refresh loses results when the score feed is down', `${k}: ${before[k]} results, then ${after[k]}`) }
    await r.close();
  },

  async 'what you copy is what you can still enter'({ open, say, saw }) {
    const catchCopy = () => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.copied = t } } });
    const block = () => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(Error('no')) } }); document.execCommand = () => false };
    const copy = async b => { for (const v of await b.views()) { await b.view(v); const c = b.page.locator('button:visible:enabled', { hasText: /^Copy (picks|\d+|all)/ }).first(); if (await c.count()) { await c.click(); await b.page.waitForTimeout(80); return true } } };
    const b = await open({ time: TIMES.playing, picks: { ...nine, UNC: [1, 'in'] }, init: catchCopy });
    if (await copy(b)) { saw(1); const t = await b.page.evaluate(() => window.copied || ''); for (const ab of ['UNC', 'CAR', 'ATL', 'NYJ']) if (new RegExp(`: ${ab} `).test(t)) { say('A game that has started is copied', nameOf(idOf(ab))); break } for (const ab of ['TEN', 'KC']) if (!new RegExp(`: ${ab} `).test(t)) say('An open pick is left out of the copy', nameOf(idOf(ab))) }
    await b.close();
    const x = await open({ picks: nine, init: block });
    if (await copy(x)) { saw(1); const shown = await x.page.evaluate(() => [...document.querySelectorAll('textarea,pre,dialog')].filter(e => e.getBoundingClientRect().height).map(e => e.value || e.innerText).join(' ')); if (!/Panthers at Steelers/.test(shown)) say('A blocked copy leaves nothing to copy by hand', '') }
    await x.close();
    // Copy, change your mind, then mark what you copied as in.
    const m = await open({ picks: nine, init: catchCopy });
    if (await copy(m)) {
      const flip = await m.views(); await m.pass(500); await m.view(flip.find(v => v.at(-1).startsWith('NFL'))); await m.page.locator('#list [data-s=PIT]').click(); await m.pass(500);
      for (const v of flip) { await m.view(v); const k = m.page.locator('button:visible:enabled', { hasText: /^Mark (\d+|all|both|it|them)/i }).first(); if (await k.count()) { saw(1); await k.click(); await m.pass(100); break } }
      const p = (await m.picks())[idOf('CAR')]; if (p?.number != null) say('A side changed after copying is marked in with the rest', nameOf(idOf('CAR')));
    }
    await m.close();
  },

  // Work the card out a second way, by trying every mix, and hold what the page says against it.
  async 'what the card says is true'({ open, say, saw }) {
    const MIXES = [[2, 2, 1, 1, 1, 1, 1, 1], [3, 2, 1, 1, 1, 1, 1], [5, 1, 1, 1, 1, 1]];
    const rest = (mix, sizes) => { const left = [...mix]; for (const u of sizes) { const i = left.indexOf(u); if (i < 0) return null; left.splice(i, 1) } return left };
    const reach = (sizes, free) => MIXES.some(m => rest(m, sizes)?.length <= free);
    const abs = week.games.map(g => [g.a.ab, g.h.ab]), pickAny = (rnd, L) => L[Math.floor(rnd() * L.length)];
    const known = [
      ['2026-12-28T21:00:00Z', { UNC: [1, 'in'], MINN: [1, 'in'], CAR: [1, 'in'], ATL: [1, 'in'], NYJ: [1, 'in'], DET: 1 }], ['2026-12-28T00:00:00Z', { UNC: [1, 'in'], MINN: [1, 'in'], CAR: [1, 'in'], ATL: [1, 'in'], DET: 1 }],
      ['2026-12-28T00:00:00Z', { UNC: [1, 'in'], MINN: [1, 'in'], CAR: [1, 'in'], ATL: [1, 'in'], NYJ: [1, 'in'], DAL: 1 }], ['2026-12-28T15:00:00Z', { UNC: [1, 'in'], MINN: [1, 'in'], CAR: [1, 'in'], ATL: [1, 'in'], NYJ: [1, 'in'], VT: 1 }],
      [TIMES.night, allIn({ ...nine, CAR: 1, KC: 1, GB: 1, DET: 1 })], [TIMES.night, { UNC: 1, MINN: 1, ATL: 1, NYJ: 1, TEN: 1, KC: 3, CAR: null }],
      ['2026-12-28T00:30:00Z', { ...allIn({ UNC: 1, MINN: 1, ATL: 1, NYJ: 1, TEN: 1, KC: 3 }), DAL: null }], [TIMES.lastHour, {}], [TIMES.night, {}],
    ];
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const random = Array.from({ length: 30 }, () => {
      const time = pickAny(rnd, [TIMES.night, TIMES.lastHour, TIMES.playing, '2026-12-28T00:30:00Z', '2026-12-28T18:20:00Z']), n = Math.floor(rnd() * 9), picks = {};
      for (let i = 0; i < n; i++) { const ab = pickAny(rnd, pickAny(rnd, abs)), g = game(ab); if (picks[g.a.ab] !== undefined || picks[g.h.ab] !== undefined) continue; picks[ab] = [pickAny(rnd, [1, 1, 1, 2, 2, 3, null]), rnd() < .5 && 'in'].filter((x, i) => i == 0 || x); if (picks[ab][0] == null) picks[ab] = [null] }
      return [time, picks];
    });
    const queue = [...known, ...random];
    await each([1, 2, 3, 4], async () => {
      const b = await open({}); await b.close();
      for (let job; job = queue.shift();) {
        const [time, picks] = job, b = await open({ time, picks }), card = (await b.views()).find(v => /^Card/.test(v[0])); await b.view(card);
        const now = Date.parse(time), L = Object.entries(picks).map(([ab, x]) => { const [units, isIn] = [].concat(x), g = game(ab); return { ab, g, units, isIn: !!isIn, shut: Date.parse(g.t) <= now } }).filter(p => p.isIn || !p.shut);
        const open_ = week.games.filter(g => Date.parse(g.t) > now), empty = open_.filter(g => !L.some(p => p.g == g)).length, sized = L.filter(p => p.units), used = sized.reduce((n, p) => n + p.units, 0);
        const text = squash(await b.text('main')).replace(/How to read this.*/, ''), at = `${time.slice(5, 16)}, ${Object.entries(picks).map(([ab, x]) => [ab, ...[].concat(x)].join(' ')).join(', ') || 'no picks'}`; saw(1);
        const alive = reach(L.filter(p => p.shut).map(p => p.units || 0), L.filter(p => !p.shut).length + empty), dead = /can.t reach ten|No legal card is left|aren.t enough (open )?games/i.exec(text);
        if (alive && dead) say("It says the card can't reach ten when it can", `${at}: "${text.slice(Math.max(0, dead.index - 40), dead.index + 60)}"`);
        const legal = MIXES.some(m => rest(m, sized.map(p => p.units))?.length === 0);
        if (/\bTen units\b/.test(text) && used != 10) say('It says ten units when your card has fewer', `${at}: ${used} units`);
        if (/card is legal/i.test(text.replace(/and the card is legal|makes? the card legal/gi, '')) != legal && /units/.test(text) && /of 10/.test(text)) say('It is wrong about whether the card is legal', at);
        for (const p of L.filter(p => !p.isIn)) {
          const others = sized.filter(x => x != p).map(x => x.units), free = empty + L.filter(x => x != p && !x.units && !x.shut).length, room = [1, 2, 3, 5].some(u => reach([...others, u], free)), nm = p.g.a.ab == p.ab ? p.g.a.nm : p.g.h.nm;
          if (room && new RegExp(`No room for (it|${nm})\\b`).test(text) && L.filter(x => !x.isIn && !x.units).length == 1) say("It says there's no room for a pick that fits", `${at}: ${nm}`);
          if ((room || p.units) && Date.parse(p.g.t) - now <= 36e5 && /isn.t in|aren.t in|to put in|Put .* in/i.test(text + '') == false) say("Nothing warns that a pick isn't in with under an hour left", `${at}: ${nm}`);
        }
        await b.close();
      }
    });
  },

  // Grade the picks here as well, from the league's rules, and compare the record.
  async 'the record is yours, and adds up'({ open, say, saw }) {
    const against = { PIT: 2, ATL: 1, NE: 1, LV: 1, SF: 2, UNC: 1, ILL: 0 }; delete against.ILL;
    await each([[[24, 17], [10, 30], [13, 10], [20, 27], [21, 24]], [[17, 24], [30, 10], [10, 13], [27, 20], [24, 21]], [[20, 17], [13, 10], [10, 10], [0, 3], [28, 14]]], async results => {
      const scores = Object.fromEntries(['PIT', 'ATL', 'NYJ', 'LV', 'KC'].map((h, i) => [h, [...results[i], true]])), b = await open({ time: TIMES.late, picks: allIn(against), feed: newFeed({ scores }) }); await b.pass(12000);
      const grade = (ab, u) => { const g = game(ab), s = scores[g.h.ab]; if (!s) return; const m = (g.h.ab == ab ? s[1] - s[0] : s[0] - s[1]) + numberFor(ab); return { m, u } };
      const total = L => { L = L.filter(Boolean); const n = f => L.filter(f).length, w = n(x => x.m > 0), l = n(x => x.m < 0), p = n(x => !x.m); return { rec: `${w}-${l}${p ? '-' + p : ''}`, units: L.reduce((n, x) => n + (x.m > 0 ? x.u : 0), 0) } };
      const you = total(Object.entries(against).map(([ab, u]) => grade(ab, u))), board = total(week.games.filter(g => g.card).map(g => grade(g.card.s, g.card.u)));
      let text = ''; for (const v of await b.views()) { await b.view(v); text += ' | ' + squash(await b.text('#list')).slice(0, 700) }
      const shown = [...text.matchAll(/(\d+-\d+(?:-\d+)?)(?:,? and won|,| on the card so far,) ([+−-]?\d+) units?|(?:You|The board) (\d+-\d+(?:-\d+)?)\b/g)].map(m => m[1] ? [m[1], +m[2].replace('−', '-')] : [m[3], null]); saw(shown.length);
      if (shown.length && !shown.some(([r]) => r == you.rec)) say("The record shown isn't yours", `your picks went ${you.rec}, and it shows ${shown.map(x => x[0])}`);
      for (const [r, u] of shown) if (u != null) if (r == board.rec && u != board.units && r != you.rec || r == you.rec && u != you.units && r != board.rec) say("The units don't add up", `${r} shows ${u}, and the wins earned ${r == board.rec ? board.units : you.units}`);
      await b.close();
    });
  },

  async 'the newest pick is in sight'({ open, say, saw }) {
    const b = await open({ width: 390 }); await b.view((await b.views()).find(v => v.at(-1).startsWith('NFL')));
    for (const ab of ['PIT', 'CHI', 'DEN', 'MIN', 'DAL', 'NYJ']) {
      await b.page.locator(`#list [data-s=${ab}]`).click(); saw(1);
      const hidden = await b.page.evaluate(ab => [...document.querySelectorAll('body *')].some(box => { const s = getComputedStyle(box); if (!['auto', 'scroll'].includes(s.overflowX) || box.scrollWidth <= box.clientWidth) return false; const r = box.getBoundingClientRect(); return [...box.children].some(c => { const q = c.getBoundingClientRect(); return new RegExp(`\\b${ab}\\b`).test(c.innerText) && (q.left < r.left - 1 || q.right > r.right + 1) }) }), ab);
      if (hidden) say('A pick you just made is out of sight in the bar', ab);
    }
    await b.close();
  },
};

module.exports = rules;
