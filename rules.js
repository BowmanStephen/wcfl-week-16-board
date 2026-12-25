// The contest's scoring rules, with nothing about the page in them. index.html and the tests both load this file.
// They follow the league's 2026 rules: a win earns its units, and a loss, a push or a voided game earns 0.
const Rules = {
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

  // Wins, losses, pushes and units earned, from a list of {state, units}. Anything not finished is left out.
  record(picks) {
    const count = state => picks.filter(p => p.state == state).length;
    const units = picks.reduce((sum, p) => sum + (p.state == 'won' ? p.units || 0 : 0), 0);
    return { won: count('won'), lost: count('lost'), push: count('push'), units };
  },
};
if (typeof module != 'undefined') module.exports = Rules;
