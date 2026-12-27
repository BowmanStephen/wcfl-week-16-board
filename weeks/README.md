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

## Refreshing a week

Sportsbook lines, prices, scores and news are live on the page. These aren't, so refresh them for games still to play:

- `note`, `inj`, `pub`, `wx`, `ew`, `mod`, `fpi`, `books`, and DraftKings' `ms`, `ho`, `ao`, `tot`, `hml` and `aml`. Set `at` on the game to the time you gathered them.
- `history`, and `polymarketAt`. End a game that has started at its last price before kickoff, and set its `k` to 1.

Leave `cs`, `card`, `mk`, `p` and `linesAt` alone. Watch counts line moves from them.

## A game that's canceled or moved

Edit its line in `games`, and refresh the board.

- **Canceled:** add `"off": "canceled"`.
- **Moved outside the contest's week:** add `"off": "postponed"`.
- **Moved inside the week:** change `t` to the new kickoff, and leave `off` out. Picks stay as they are.

With `off` set, the game closes right away and everything on it is void: no win or loss, and a pick's units stay used. The board's lean on it isn't counted either. The board can't spot a canceled game by itself.

`npm test` checks that every listed week is complete.
