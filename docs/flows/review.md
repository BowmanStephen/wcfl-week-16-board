# Review's states

The week looked back on, and the season. The words are in [GLOSSARY.md](../../GLOSSARY.md). `node tests/flows.js` reaches each state below on the page.

"Review the week" at the foot of My picks opens it once a pick is settled. Before that, "See your season" is there if there are earlier weeks.

## This week

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| No picks | That there are none | Go to My picks | You make a pick |
| Nothing finished | How many picks are still to finish | Go to Live | A final |
| Partly finished | The big number so far, your record, and what's left | Answer the question | The last final |
| Finished | Good numbers out of all of them, your record, and a sentence on what that means | Answer the question | Next week |
| Finished, no kickoff prices | Units won, and that there's only the result to go on | Answer the question | Nothing. A kickoff price can't be added later |
| Only void | That your picks were called off | Nothing | Next week |
| Only pushes | Your record, with no question to answer | Nothing | Another final |

## One pick's groups

| State | When | Can go to |
|---|---|---|
| Good number, won | Better than even at kickoff, and it covered | The end |
| Good number, lost | Better than even at kickoff, and it didn't | The end |
| Lucky | Even or worse at kickoff, and it covered | The end |
| Wrong | Even or worse at kickoff, and it didn't | The end |
| Push | It landed on your number | The end |
| No kickoff price | Nobody saw a price near kickoff | The end |
| Void | The week file says the game was canceled or postponed. It's no win or loss, and the season leaves it out | The end |
| Still to finish | There's no final yet | Any group above |

## Season

Weeks from before the board come from Splash. They're saved with your picks, never in the repo, as `wcfl-week-splash-<season>`: `was:<week>` lists `{game, side, number, units, state}`. They count in your record and units, and add a table of how each size has done. A week with its own file counts from that file instead.

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| Season, loading | "Loading the season" | Wait | Earlier weeks arrive or fail |
| Season, didn't load | That earlier weeks didn't load, and that your picks are still saved | Try again | They load |
| Season, nothing finished | 0-0, and the board's own record | Go to This week | Your first graded pick |
| Season, no picks in this browser | "No picks here", how to get them from your other devices, and the board's own record | Open your private link | Your picks arriving |
| Season, too few | Your record, and that it's too soon to judge | Copy the history | 30 graded picks |
| Season, enough | The same without the warning | Copy the history | Nothing |

Under both, one line says whether your picks are shared between devices. Those states are checked in `tests/sync.js`.

## Events

- **Start an answer.** Two or three ways to begin, by how the pick went. Tapping one puts it in the box and leaves anything you wrote. It isn't saved until you add to it.
- **Answer the question.** Saves as you type, and shows up in another tab.
- **A final is corrected.** After a refresh, the new score replaces the saved one and the grade follows.
- **Change a number after the game.** The result is graded again on the new number. The kickoff price only counts for the number it was kept for.
- **A damaged save.** Anything that can't be read counts as not set.

## What breaks

Nothing known right now.
