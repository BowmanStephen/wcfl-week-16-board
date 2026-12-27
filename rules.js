// The contest's scoring rules, with nothing about the page in them. index.html and the tests both load this file.
// They follow the league's 2026 rules: a win earns its units, and a loss, a push or a voided game earns 0.
const Rules = {
  // A pick is worth 1, 2 (a lock), 3 (a mortal lock) or 5 (a super mortal lock, once a season).
  SIZES: [1, 2, 3, 5],
  // The only ways to spend ten units.
  MIXES: [[2, 2, 1, 1, 1, 1, 1, 1], [3, 2, 1, 1, 1, 1, 1], [5, 1, 1, 1, 1, 1]],

  // What counts as a pick. A save holds the team you took, and `more` holds the details you added to that side.
  // Anything damaged, or left over from the other side, reads as not set. A team that isn't in the game is no pick.
  readPick(side, more, teams) {
    if (!teams.includes(side)) return null;
    const m = more && more.side == side ? more : {}, number = Number.isFinite(m.number) ? m.number : null;
    // An older board let you say a pick never went in on Splash. That isn't a pick.
    if (m.forgot === true && number == null) return null;
    return {
      side, units: Rules.SIZES.includes(m.units) ? m.units : null, reason: typeof m.reason == 'string' ? m.reason.slice(0, 140) : '',
      number, at: number != null && Number.isFinite(m.at) ? m.at : null,
    };
  },

  // What a lean does when the market turns. `chance` is what the sportsbooks give the leaned side to cover, 0 to 1.
  // It switches to the other side, and only once that side is clearly past even, so it can't flicker. This is the whole rule: change it here.
  leanAfter: (side, other, chance) => (chance < .495 ? other : side),

  // Where a pick is in its week.
  /** @param {{started: boolean, final: boolean, off?: boolean}} game */
  stage: ({ started, final, off }) => (off || final ? 'graded' : started ? 'live' : 'open'),

  // What a set of sizes adds up to. `open` is how many games could still be added, and `superUsed` means the 5 is gone.
  //   empty, under   can still become a legal card. `needs` lists the sizes that would finish it.
  //   complete       a legal card
  //   over           more than ten
  //   mix            no legal card contains these sizes
  //   short          a legal card would fit, but there aren't enough open games to finish one
  card(sizes, open = Infinity, superUsed = false) {
    const used = sizes.reduce((a, b) => a + b, 0);
    if (used > 10) return { state: 'over', used, over: used - 10 };
    const needs = Rules.MIXES.filter(m => !(superUsed && m[0] == 5)).map(m => {
      const rest = [...m];
      return sizes.every(s => rest.includes(s) && rest.splice(rest.indexOf(s), 1)) ? rest : null;
    }).filter(Boolean);
    if (needs.some(n => !n.length)) return { state: 'complete', used };
    if (!needs.length) return { state: 'mix', used };
    const reachable = needs.filter(n => n.length <= open);
    return { state: reachable.length ? (sizes.length ? 'under' : 'empty') : 'short', used, left: 10 - used, needs: reachable.length ? reachable : needs };
  },

  // The contest number for one side, given the home team's.
  numberFor: (side, homeNumber) => (side == 'home' ? homeNumber : -homeNumber),

  // How a pick stands. `margin` is how far the side is past its number, so below 0 is losing.
  // Null until there is a score.
  grade({ side, number }, score) {
    if (!score || score.home == null || score.away == null) return null;
    const lead = side == 'home' ? score.home - score.away : score.away - score.home;
    const margin = lead + number;
    const [ahead, behind, level] = score.final ? ['won', 'lost', 'push'] : ['covering', 'short', 'even'];
    return { state: margin > 0 ? ahead : margin < 0 ? behind : level, margin };
  },

  // The second grade: was the number better than even at kickoff? `kick` is the side's chance to cover then, or null if nobody saw it.
  // Judged to a tenth of a percent, as the page shows it, and exactly 50.0% isn't better than even.
  // A push or a pick with no kickoff price has no outcome, but a push still has `good`.
  review(state, kick) {
    const good = kick == null || !['won', 'lost', 'push'].includes(state) ? null : Math.round(kick * 1000) > 500;
    const outcome = good == null || state == 'push' ? null : good ? (state == 'won' ? 'goodWon' : 'goodLost') : state == 'won' ? 'lucky' : 'wrong';
    return { good, outcome };
  },

  // Wins, losses, pushes and units earned, from a list of {state, units}. Anything not finished is left out.
  record(picks) {
    const count = state => picks.filter(p => p.state == state).length;
    const units = picks.reduce((sum, p) => sum + (p.state == 'won' ? p.units || 0 : 0), 0);
    return { won: count('won'), lost: count('lost'), push: count('push'), units };
  },
};
if (typeof module != 'undefined') module.exports = Rules;
