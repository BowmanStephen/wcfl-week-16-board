# Games' states

Every game on the slate, to compare and pick from. In links and in the code this place is still `find`. The words are in [GLOSSARY.md](../../GLOSSARY.md). `node tests/flows.js` reaches each state below on the page.

Games has eight filters: All, NFL, College, Live, Edges, Leans, Markets and What works. It opens on All. Live has its own page, [live.md](live.md). A filter with no games in it isn't offered.

## Page states

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| Loading | "Loading the games" | Wait | The week file arrives or fails |
| Didn't load | That the games didn't load, and that your picks are still saved | Try again | The week file loads |
| Edges, with some | Games where your number beats the market, biggest gap first, then the rest | Open one, or take a side | A line moves, a game kicks off, or lines get a day old |
| Edges, none | "Nothing is off the market right now" | Look at All | A line moves |
| Edges, old lines | How many games have lines more than a day old, and that they don't count | Wait for fresh lines | The sportsbook feed answers |
| Edges, closed | "Every game has closed" | Go to All | Next week |
| Markets | Polymarket against Kalshi for each open game, with four ways to sort | Open a game's prices | Kickoffs take games out |
| Markets, closed | "Every game has closed" | Go to All | Next week |
| What works | The tests behind the edge labels | Read it | Nothing |

Leans lists the sides the board likes, soonest first, with their units and the board's own record. They stay the board's until you take them: tap one to see its game, or add every open one at once. Undo is there straight after.

All, NFL and College show the same list, narrowed. Playing comes first, then upcoming by day, then finished.

## One game's states

| State | What you see | Can go to |
|---|---|---|
| The board's lean | "Lean", the side and its chance to cover | Your side, or closed at kickoff |
| A lean that switched | The new side, with where it switched from and when once the game is open | The same as any lean |
| Your side, with the board | "Your" and the side | Lean if you remove it, against the board if you switch, closed at kickoff |
| Your side, against the board | Your side, and "board leans" the other | The same |
| Your number, frozen | The number you took it at, and where Splash is now if it moved | Closed at kickoff |
| Closed | Kickoff time and "closed", until there's a score | See [live.md](live.md) |

Any game can also be open or shut, and more than one can be open. An open game keeps what it said before kickoff under "How it looked before kickoff".

## Events

- **Take a side.** Goes to My picks with today's number, at the board's units if it's the lean and one unit if not. Tapping it again removes it. Tapping the other side switches, and takes that side's number.
- **Open a game.** The address becomes that game's link, so Back and refresh return to it.
- **Follow a link.** If the filter in the link no longer holds that game, it opens in All. A link to a game that isn't there opens the usual start page.
- **Lines move.** Prices change in place. If the sportsbooks put the board's side clearly under even, its lean switches. A pick you took stays where it is. A game doesn't change places while you're touching the list.
- **A feed stops.** The last price stays, with its time. Markets names a split only when both exchanges have a price.
- **Kickoff.** The game leaves Edges and Markets. One you have open on Edges stays where it is, closed, until you close it or leave. In the other filters it moves up to Playing.

## Not settled

- **What a lean does when the market turns.** Switching sides was picked so the work could go on, and the owner hasn't confirmed it. The rule is `leanAfter` in `rules.js`. The others were to stay with a warning, or to drop off.
