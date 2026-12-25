// The made-up Sunday, at seven moments. Every score here is invented, and none of it is loaded by the board.
// Scores are away first, the way Polymarket sends them. `end` is a final. `at` is Eastern time.
// `picks` are yours: a team you only tapped, or [team, units] for one that went in at the contest number. `expect` is what the board has to say, worked out by hand from the scores and the contest numbers.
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
  ATL: 'On the number', NYJ: 'Short by 6.5', TEN: 'Take it', KC: 'Take it',
};

module.exports = [
  {
    name: '1-before-kickoff', at: '2026-12-27T12:20:00-05:00', scores: beforeSunday,
    expect: {
      record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Take it', ATL: 'Take it', NYJ: 'Take it', TEN: 'Take it', KC: 'Take it' },
    },
  },
  {
    name: '2-mid-afternoon', at: '2026-12-27T14:20:00-05:00', scores: afternoon,
    expect: { record: 'The board 2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'], tiles: afternoonTiles },
  },
  {
    // 4:26 PM: the Chiefs have kicked off and nobody has reported a score yet.
    name: '3-late-kickoff', at: '2026-12-27T16:26:00-05:00',
    scores: { ...beforeSunday, ...earlyFinals, 'TEN@LV': ['7-0', 'Q1', '3:30'] },
    expect: {
      record: 'The board 3-2-1', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Lost', ATL: 'Push', NYJ: 'Won', TEN: 'Covering by 10', KC: 'No score yet' },
    },
  },
  {
    name: '4-all-final', at: '2026-12-29T00:30:00-05:00', scores: { ...beforeSunday, ...earlyFinals, ...lateFinals },
    expect: {
      record: 'The board 4-3-1', feeds: ['Kalshi live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Lost', ATL: 'Push', NYJ: 'Won', TEN: 'Won', KC: 'Lost' },
    },
  },
  {
    // Everything stops at 2:20 PM and the board stays open for five more minutes.
    name: '5-feeds-down', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['polymarket', 'kalshi', 'books'],
    expect: { record: 'The board 2-1', feeds: ['Polymarket as of 2:20 PM ET', 'Kalshi as of 2:20 PM ET', 'Sportsbooks as of 2:20 PM ET'], tiles: afternoonTiles },
  },
  {
    // One feed up and one down.
    name: '6-polymarket-down', at: '2026-12-27T14:20:00-05:00', scores: afternoon, cut: ['polymarket'],
    expect: { record: 'The board 2-1', feeds: ['Polymarket as of 2:20 PM ET', 'Kalshi live', 'Sportsbooks live'], tiles: afternoonTiles },
  },
  {
    // Four picks went in: the Steelers against the board's Panthers, Tulane, which the board never leaned to, and two leans.
    // The Jets were never marked in, so that pick was missed at 1:00 and stays off the record.
    name: '7-your-own-picks', at: '2026-12-27T16:26:00-05:00',
    picks: { 'CAR@PIT': ['PIT', 1], 'WYO@TULN': ['TULN', 2], 'MINN@UCF': ['MINN', 1], 'TB@ATL': ['ATL', 1], 'NE@NYJ': 'NYJ' },
    scores: { ...beforeSunday, ...earlyFinals, 'CAR@PIT': ['24-10', F] },
    expect: {
      record: 'You 2-1-1, 3 units won The board 4-1-1, 5 units won', feeds: ['Polymarket live', 'Kalshi live', 'Sportsbooks live'],
      tiles: { UNLV: 'Won', UNC: 'Lost', MINN: 'Won', CAR: 'Won', PIT: 'Lost', TULN: 'Won', ATL: 'Push', NYJ: 'Won', TEN: 'No score yet', KC: 'No score yet' },
      alerts: ['Missed: Jets'],
    },
  },
];
