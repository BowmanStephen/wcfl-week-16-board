// Every week in weeks/index.json has to have what the board and the relay read from it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { weeks } = require('../weeks/index.json');

test('there is a week to open', () => assert.ok(weeks.length));

for (const id of weeks) test(`week ${id} is complete`, () => {
  const w = require(`../weeks/${id}.json`);
  assert.ok(w.title && w.season && w.splashAt && w.polymarketBase > 0);
  for (const t of [w.linesAt, w.polymarketAt]) assert.ok(Date.parse(t));
  if (Object.values(w.markets).some(m => m.k)) assert.ok(Date.parse(w.kalshiAt));
  assert.equal(new Set(w.games.map(g => g.id)).size, w.games.length);
  for (const g of w.games) {
    const name = `${g.a.ab} at ${g.h.ab}`;
    assert.ok(Date.parse(g.t), name);
    assert.ok([undefined, 'canceled', 'postponed'].includes(g.off), `${name} can only be off as canceled or postponed`);
    assert.ok(Number.isInteger(g.cs * 2), name);
    for (const t of [g.a.ab, g.h.ab]) assert.equal(w.colors[t]?.length, 2, `${t} needs two colors`);
    // A game that had started by the time the week was put together never asks for lines.
    if (Date.parse(g.t) > Date.parse(w.polymarketAt)) assert.ok(w.bookTeams[g.h.ab], `${g.h.ab} needs the odds feed's team id`);
    assert.ok(w.history[g.id]?.h.length, `${name} needs a price history`);
    // The market at the contest number, or either side of it when the number is whole.
    const { w: winner, c } = w.markets[g.id];
    assert.ok(winner, name);
    for (const n of g.cs % 1 ? [g.cs] : [g.cs - .5, g.cs + .5]) {
      assert.ok(c.some(r => r[0] == n), `${name} needs a market at ${n}`);
      assert.ok(w.history[g.id].c.some(r => r[0] == n), `${name} needs a price at ${n}`);
    }
  }
  // A writer's score has to be filed under the side it covers with at the contest number.
  for (const g of w.games) for (const p of g.picks) {
    const s = /^\w+ (\d+), \w+ (\d+)$/.exec(p.s);
    if (!s) continue;
    const past = s[2] - s[1] + g.cs;
    assert.equal(p.p, past == 0 ? 'Push' : past > 0 ? g.h.ab : g.a.ab, `${p.w} on ${g.a.ab} at ${g.h.ab}`);
  }
  assert.ok(Object.keys(w.kalshi || {}).every(i => w.markets[i]?.k));
});
