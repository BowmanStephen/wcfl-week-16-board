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
