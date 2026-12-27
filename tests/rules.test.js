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

test('a pick is open, then live, then graded', () => {
  assert.equal(Rules.stage({ started: false, final: false }), 'open');
  assert.equal(Rules.stage({ started: true, final: false }), 'live');
  assert.equal(Rules.stage({ started: true, final: true }), 'graded');
  assert.equal(Rules.stage({ started: false, final: false, off: true }), 'graded');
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

test('one marked as forgotten on an older board is no pick, unless it had a number', () => {
  assert.equal(Rules.readPick('CAR', { side: 'CAR', units: 2, forgot: true }, teams), null);
  assert.equal(Rules.readPick('CAR', { side: 'CAR', forgot: true, number: -2.5 }, teams).number, -2.5);
});

// How a grade is worked out.
test('a pick is graded on its own number, to the half point', () => {
  const score = final(17, 20), at = number => Rules.grade({ side: 'away', number }, score).state;
  assert.equal(at(-2.5), 'won');
  assert.equal(at(-3), 'push');
  assert.equal(at(-3.5), 'lost');
});

test('a lean switches only when the other side is clearly past even', () => {
  assert.equal(Rules.leanAfter('CAR', 'PIT', .55), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .5), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .495), 'CAR');
  assert.equal(Rules.leanAfter('CAR', 'PIT', .494), 'PIT');
});
