const test = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../rules.js');

const final = (home, away) => ({ home, away, final: true });
const soFar = (home, away) => ({ home, away, final: false });

test('a home favorite that wins by more than its number wins', () => {
  // UNLV -4.5 at home, 47-25
  assert.deepEqual(Rules.grade({ side: 'home', number: -4.5 }, final(47, 25)), { state: 'won', margin: 17.5 });
});

test('an away favorite that wins by less than its number loses', () => {
  // Panthers -2.5 at the Steelers, 20-18
  assert.deepEqual(Rules.grade({ side: 'away', number: -2.5 }, final(18, 20)), { state: 'lost', margin: -0.5 });
});

test('losing by exactly the number is a push', () => {
  // Falcons +3 at home, 20-17 loss
  assert.deepEqual(Rules.grade({ side: 'home', number: 3 }, final(17, 20)), { state: 'push', margin: 0 });
});

test('a game still going is covering, short or even, never won or lost', () => {
  const falcons = { side: 'home', number: 3 };
  assert.deepEqual(Rules.grade(falcons, soFar(10, 10)), { state: 'covering', margin: 3 });
  assert.deepEqual(Rules.grade(falcons, soFar(0, 7)), { state: 'short', margin: -4 });
  assert.deepEqual(Rules.grade(falcons, soFar(7, 10)), { state: 'even', margin: 0 });
});

test("in a pick'em the winner covers and a tie is a push", () => {
  assert.equal(Rules.grade({ side: 'away', number: 0 }, final(20, 21)).state, 'won');
  assert.equal(Rules.grade({ side: 'home', number: 0 }, final(20, 21)).state, 'lost');
  assert.equal(Rules.grade({ side: 'home', number: 0 }, final(20, 20)).state, 'push');
});

test('a game with no score has no grade', () => {
  assert.equal(Rules.grade({ side: 'home', number: -3 }, null), null);
  assert.equal(Rules.grade({ side: 'home', number: -3 }, { final: false }), null);
});

test('the away side gets the opposite of the home number', () => {
  assert.equal(Rules.numberFor('home', -4.5), -4.5);
  assert.equal(Rules.numberFor('away', -4.5), 4.5);
});

test('only wins earn units: a loss and a push earn 0', () => {
  const picks = [{ state: 'won', units: 2 }, { state: 'won', units: 1 }, { state: 'lost', units: 2 }, { state: 'push', units: 1 }];
  assert.deepEqual(Rules.record(picks), { won: 2, lost: 1, push: 1, units: 3 });
});

test('unfinished picks are left out of the record', () => {
  const picks = [{ state: 'covering', units: 1 }, { state: 'short', units: 1 }, { state: 'even', units: 1 }, { state: undefined, units: 1 }];
  assert.deepEqual(Rules.record(picks), { won: 0, lost: 0, push: 0, units: 0 });
});

test('a card is ten units in one of three mixes', () => {
  const is = (sizes, ...rest) => Rules.card(sizes, ...rest).state;
  for (const mix of Rules.MIXES) assert.equal(is(mix, 0), 'complete');
  assert.equal(is([5, 1, 1, 1, 1, 1], 0, true), 'mix');
  assert.equal(is([3, 3, 2, 2]), 'mix');
  assert.equal(is(Array(10).fill(1)), 'mix');
  assert.equal(is(Array(9).fill(1)), 'mix');
  assert.deepEqual(Rules.card([2, 2, 1, 1, 1, 1], 9), { state: 'under', used: 8, left: 2, needs: [[1, 1]] });
  assert.deepEqual(Rules.card([3, 2, 2, 1, 1, 1, 1]), { state: 'over', used: 11, over: 1 });
});

test('a card can run out of games', () => {
  assert.equal(Rules.card([], 6).state, 'empty');
  assert.equal(Rules.card([], 6, true).state, 'short');
  assert.equal(Rules.card([], 5).state, 'short');
  assert.equal(Rules.card([2], 5).state, 'short');
  assert.equal(Rules.card([2, 1, 1, 1, 1, 1], 1).state, 'under');
  assert.equal(Rules.card([2, 1, 1, 1, 1, 1], 0).state, 'short');
});

test('a pick that never went in is missed, not lost', () => {
  const open = {}, started = { started: true }, over = { started: true, final: true };
  assert.equal(Rules.stage(null, open), 'lean');
  assert.equal(Rules.stage(null, started), 'none');
  assert.equal(Rules.stage({ number: null }, open), 'pick');
  assert.equal(Rules.stage({ number: null }, started), 'missed');
  assert.equal(Rules.stage({ number: null }, over), 'missed');
  assert.equal(Rules.stage({ number: -2.5 }, open), 'in');
  assert.equal(Rules.stage({ number: -2.5 }, started), 'live');
  assert.equal(Rules.stage({ number: -2.5 }, over), 'graded');
});

test('the second grade: all four outcomes', () => {
  assert.deepEqual(Rules.review('won', 0.55), { good: true, outcome: 'goodWon' });
  assert.deepEqual(Rules.review('lost', 0.55), { good: true, outcome: 'goodLost' });
  assert.deepEqual(Rules.review('won', 0.46), { good: false, outcome: 'lucky' });
  assert.deepEqual(Rules.review('lost', 0.46), { good: false, outcome: 'wrong' });
});

test("exactly even at kickoff, to a tenth of a percent, isn't better than even", () => {
  assert.equal(Rules.review('won', 0.5).good, false);
  assert.equal(Rules.review('won', 0.5004).good, false);
  assert.equal(Rules.review('won', 0.5006).good, true);
});

test('a push has a second grade but no outcome', () => {
  assert.deepEqual(Rules.review('push', 0.55), { good: true, outcome: null });
  assert.deepEqual(Rules.review('push', 0.45), { good: false, outcome: null });
});

test('no kickoff price or no result means no second grade', () => {
  for (const [state, kick] of [['won', null], ['lost', undefined], ['covering', 0.6], [undefined, 0.6]]) {
    assert.deepEqual(Rules.review(state, kick), { good: null, outcome: null });
  }
});

test('staked units are won, live, to come, lost, pushed or void, and add up', () => {
  const p = (stage, state, units) => ({ stage, state, units });
  const got = Rules.stakes([p('graded', 'won', 3), p('graded', 'lost', 2), p('graded', 'push', 1), p('live', 'short', 1), p('live', undefined, 1), p('in', undefined, 1), p('graded', 'won', 1), p('missed', undefined, 2), p('graded', 'void', 2)]);
  assert.deepEqual(got, { won: 4, live: 2, toCome: 1, lost: 2, pushed: 1, void: 2 });
  assert.equal(Object.values(got).reduce((a, b) => a + b), 12);
  assert.deepEqual(Rules.stakes([p('live', 'covering', null)]), { won: 0, live: 0, toCome: 0, lost: 0, pushed: 0, void: 0 });
});

test('a bigger size can still finish a card that is out of games', () => {
  // Five 1s in, a sixth that isn't, and one game left.
  assert.deepEqual(Rules.plan([1, 1, 1, 1, 1], [1], 1), { change: [[0, 3]], add: [2] });
  // With no game left, only the 5 gets there.
  assert.deepEqual(Rules.plan([1, 1, 1, 1, 1], [1], 0), { change: [[0, 5]], add: [] });
  assert.equal(Rules.plan([1, 1, 1, 1, 1], [1], 0, true), null);
  assert.equal(Rules.plan([1, 1, 1, 1, 1, 1], [], 1), null);
});

test('a plan leaves a legal card alone, and always ends at ten', () => {
  assert.deepEqual(Rules.plan([2, 2], [1, 1, 1, 1, 1, 1], 0), { change: [], add: [] });
  for (const kept of [[], [1], [2], [3, 1], [1, 1, 1]]) for (const free of [[], [1], [null], [2, 1], [1, 1, 1, null]]) for (const open of [0, 2, 5]) {
    const p = Rules.plan(kept, free, open);
    if (!p) continue;
    const sizes = free.map((u, i) => p.change.find(c => c[0] == i)?.[1] ?? (p.change.some(c => c[0] == i) ? 0 : u)).filter(Boolean);
    assert.equal(Rules.card([...kept, ...sizes, ...p.add]).state, 'complete');
    assert.ok(p.add.length <= open);
  }
});

// What counts as a pick. A save holds the team, and separately the details you added to it.
const teams = ['CAR', 'PIT'];
const plain = { side: 'CAR', units: null, reason: '', number: null, at: null };

test('a side you took is a pick, whatever else is saved with it', () => {
  assert.deepEqual(Rules.readPick('CAR', undefined, teams), plain);
  assert.deepEqual(Rules.readPick('CAR', { side: 'CAR', units: 3, reason: 'Right side of 3', number: -2.5, at: 5 }, teams), { side: 'CAR', units: 3, reason: 'Right side of 3', number: -2.5, at: 5 });
});

test('no side, or a team that is not in the game, is no pick', () => {
  for (const side of [undefined, null, '', 'KC', 7]) assert.equal(Rules.readPick(side, undefined, teams), null);
});

test('details that are damaged, or belong to the other side, are left out', () => {
  for (const more of [7, null, 'x', { side: 'PIT', units: 3 }, { side: 'CAR', units: 4, reason: 9, number: '-2.5', at: 3 }]) assert.deepEqual(Rules.readPick('CAR', more, teams), plain);
  assert.equal(Rules.readPick('CAR', { side: 'CAR', reason: 'x'.repeat(200) }, teams).reason.length, 140);
});

test("a forgotten pick stays forgotten, unless it's in", () => {
  assert.equal(Rules.readPick('CAR', { side: 'CAR', forgot: true }, teams).forgot, true);
  assert.equal('forgot' in Rules.readPick('CAR', { side: 'CAR', forgot: true, number: -2.5 }, teams), false);
  assert.equal(Rules.stage({ number: null, forgot: true }, { started: true }), 'missed');
});

// When a number locks.
test('a number follows Splash until the pick is in, then holds', () => {
  assert.equal(Rules.numberOf(plain, -2.5), -2.5);
  assert.equal(Rules.numberOf(plain, -3), -3);
  assert.equal(Rules.numberOf({ ...plain, number: -2.5 }, -3), -2.5);
  assert.equal(Rules.numberOf({ ...plain, number: 0 }, -3), 0);
  assert.equal(Rules.numberOf(null, -3), -3);
});

// How a grade is worked out.
test('a pick is graded on its own number, not where Splash went', () => {
  const score = final(17, 20), at = (pick, splash) => Rules.grade({ side: 'away', number: Rules.numberOf(pick, splash) }, score).state;
  assert.equal(at({ ...plain, number: -2.5 }, -3.5), 'won');
  assert.equal(at({ ...plain, number: -3 }, -2.5), 'push');
  assert.equal(at({ ...plain, number: -3.5 }, -2.5), 'lost');
});

test('the first pick listed is the one that changes', () => {
  assert.deepEqual(Rules.plan([], [3, 1, 1, 1, 1, 1, 1], 9, true), { change: [[1, 2]], add: [] });
  assert.deepEqual(Rules.plan([3], [3, 1, 1, 1, 1, 1], 0, true), { change: [[0, 2]], add: [] });
});

test('the headline is the most urgent thing that is true', () => {
  const at = o => Rules.headline({ in: [], out: [], open: 9, superUsed: true, ...o });
  assert.equal(at({}), 'empty');
  assert.equal(at({ out: [2, 1] }), 'under');
  assert.equal(at({ out: [3, 2, 1, 1, 1, 1, 1] }), 'ten');
  assert.equal(at({ in: [3, 2, 1, 1, 1, 1, 1] }), 'done');
  assert.equal(at({ out: [3, 3, 1, 1, 1, 1, 1] }), 'over');
  assert.equal(at({ out: [3, 1, 1, 1, 1, 1, 1] }), 'mix');
  assert.equal(at({ in: [1, 1, 1, 1, 1], out: [1], open: 1 }), 'few');
  assert.equal(at({ in: [1, 1], open: 2 }), 'dead');
  assert.equal(at({ out: [3, 2, 1, 1, 1, 1, 1], missed: 1 }), 'missed');
  assert.equal(at({ out: [3, 2, 1, 1, 1, 1, 1], missed: 1, minutes: 60 }), 'hour');
  assert.equal(at({ out: [3, 2, 1, 1, 1, 1, 1], minutes: 61 }), 'ten');
});

test('a lean switches only when the other side is clearly past even', () => {
  assert.equal(Rules.leanAfter('CAR', 'PIT', .55), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .5), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .495), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .494), 'PIT');
});
