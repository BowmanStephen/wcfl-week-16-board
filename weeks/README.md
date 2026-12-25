# Week files

The board opens the last week listed in `index.json`. `?week=16` in the address opens an earlier one. To add a week, add its file and put its name at the end of the list. The page and the Kalshi relay need no changes.

A name is used for good: picks are saved in the browser as `wcfl-week-<name>`. Next season needs new names, such as `2027-1`.

| In the file | What it is |
|---|---|
| `title`, `splashAt` | "Week 16", and when the contest numbers were taken, in words |
| `season` | The year the season started. The season view adds up weeks that share it |
| `linesAt`, `polymarketAt`, `kalshiAt` | When the saved sportsbook, Polymarket and Kalshi figures are from |
| `games` | One line per game. `cs` is the home team's contest number, `mk` the market's, `card` the board's side and units |
| `history`, `polymarketBase` | A week of Polymarket prices per game. Hours count from `polymarketBase` |
| `markets` | Market ids per game: Polymarket, and `k` for Kalshi. Leave `k` out if Kalshi has no market |
| `kalshi` | Optional. Kalshi prices to show until live ones arrive |
| `bookTeams` | The odds feed's id for each home team |
| `colors` | Two colors for every team |

`npm test` checks that every listed week is complete.
