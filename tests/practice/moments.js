// The made-up Sunday, at ten moments. Every score here is invented, and none of it is loaded by the board.
// Scores are away first, the way Polymarket sends them. `end` is a final. `at` is Eastern time.
// `picks` are the sides you tapped, if any. `expect` is what the board has to say, worked out by hand from the scores and the contest numbers.
// `lists` is the headings down the game list, each with how many games it holds.
const F = 'end';

const beforeSunday = {
  'WYO@TULN': ['20-24', F], 'SDSU@UNLV': ['25-47', F], 'HOU@PHI': ['17-20', F], 'GB@CHI': ['21-27', F],
  'BUF@DEN': ['23-20', F], 'LAR@SEA': ['13-30', F], 'UVA@NU': ['28-14', F], 'JMU@PITT': ['17-31', F],
  'ILL@UNC': ['24-27', F], 'CIN@IND': ['31-16', F], 'MRSH@CMU': ['10-13', F], 'MINN@UCF': ['20-21', F], 'WSH@MIN': ['14-24', F],
};
const earlyGames = {
  'CAR@PIT': ['10-7', 'Q2', '1:10'], 'TB@ATL': ['10-7', 'HT', ''], 'ARI@NO': ['0-14', 'Q2', '4:02'],
  'CLE@BAL': ['3-6', 'Q2', '0:41'], 'LAC@MIA': ['17-13', 'HT', ''], 'NE@NYJ': ['14-10', 'Q2', '2:15'],
};
const earlyFinals = {
  'CAR@PIT': ['20-18', F], 'TB@ATL': ['20-17', F], 'ARI@NO': ['10-31', F],
  'CLE@BAL': ['9-23', F], 'LAC@MIA': ['27-13', F], 'NE@NYJ': ['17-24', F],
};
const lateFinals = {
  'TEN@LV': ['28-21', F], 'SF@KC': ['27-20', F], 'JAX@DAL': ['30-33', F],
  'ARMY@VT': ['24-20', F], 'DUKE@ARIZ': ['14-38', F], 'NYG@DET': ['16-34', F],
};

const afternoon = { ...beforeSunday, ...earlyGames };
const afternoonTiles = {
  UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Covering by 0.5',
  ATL: 'On the number', NYJ: 'Short by 6.5', TEN: 'to cover', KC: 'to cover',
};

// The same tiles once the scores are more than two minutes old. Finals still stand.
const staleTiles = {
  ...afternoonTiles, CAR: 'Score from 2:20 PM ET', ATL: 'Score from 2:20 PM ET', NYJ: 'Score from 2:20 PM ET',
};

module.exports = [
  {
    name: '1-before-kickoff', at: '2026-12-27T12:20:00-05:00', scores: beforeSunday,
    expect: { lists: { 'Sunday, Dec 27': 5, Finished: 3 },
      record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'to cover', ATL: 'to cover', NYJ: 'to cover', TEN: 'to cover', KC: 'to cover' },
    },
  },
  {
    name: '2-mid-afternoon', at: '2026-12-27T14:20:00-05:00', scores: afternoon,
    expect: { lists: { 'Playing now': 3, 'Sunday, Dec 27': 2, Finished: 3 }, record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'], tiles: afternoonTiles },
  },
  {
    // 4:26 PM: the Chiefs have kicked off and nobody has reported a score yet.
    name: '3-late-kickoff', at: '2026-12-27T16:26:00-05:00',
    scores: { ...beforeSunday, ...earlyFinals, 'TEN@LV': ['7-0', 'Q1', '3:30'] },
    expect: { lists: { 'Playing now': 2, Finished: 6 },
      record: 'The board 3-2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Lost', ATL: 'Push', NYJ: 'Won', TEN: 'Covering by 10', KC: 'No score yet' },
    },
  },
  {
    name: '4-all-final', at: '2026-12-29T00:30:00-05:00', scores: { ...beforeSunday, ...earlyFinals, ...lateFinals },
    expect: { lists: { Finished: 8 },
      record: 'The board 4-3-1', feeds: ['Kalshi live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Lost', ATL: 'Push', NYJ: 'Won', TEN: 'Won', KC: 'Lost' },
    },
  },
  {
    // Everything stops at 2:20 PM and the board stays open for five more minutes.
    name: '5-feeds-down', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['polymarket', 'scores', 'kalshi', 'books'],
    expect: { record: 'The board 2-1', feeds: ['Polymarket as of 2:20 PM ET', 'Kalshi as of 2:20 PM ET', 'Sportsbooks as of 2:20 PM ET'], tiles: staleTiles },
  },
  {
    // One feed up and one down.
    name: '6-polymarket-down', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['polymarket', 'scores'],
    expect: { record: 'The board 2-1', feeds: ['Polymarket as of 2:20 PM ET', 'Kalshi live', 'Sportsbooks live'], tiles: staleTiles },
  },
  {
    // You took the Steelers against the board's Panthers, and Tulane, which isn't on the board's card at all.
    name: '7-your-own-picks', at: '2026-12-27T16:26:00-05:00',
    picks: { 'CAR@PIT': 'PIT', 'WYO@TULN': 'TULN', 'MINN@UCF': 'MINN', 'TB@ATL': 'ATL', 'JAX@DAL': 'DAL' },
    scores: { ...beforeSunday, ...earlyFinals, 'CAR@PIT': ['24-10', F] },
    expect: {
      record: 'You 2-1-1 The board 4-1-1, 5 units won', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Won', ATL: 'Push', NYJ: 'Won', TEN: 'No score yet', KC: 'No score yet' },
    },
  },
  {
    // Only the scores stop. Under two minutes is not worth a warning.
    name: '8-scores-late', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['scores'], cutFor: 110,
    expect: { record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'], tiles: afternoonTiles },
  },
  {
    name: '9-scores-stopped', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['scores'], cutFor: 130,
    expect: { lists: { 'Playing now': 3, 'Sunday, Dec 27': 2, Finished: 3 }, record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'], tiles: staleTiles },
  },
  {
    name: '10-scores-back', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['scores'], cutFor: 300, back: true,
    expect: { record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'], tiles: afternoonTiles },
  },
];
