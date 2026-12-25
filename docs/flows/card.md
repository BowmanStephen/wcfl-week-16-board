# A pick's week

What can happen to one pick, and what the card says about all of them. The words are in [GLOSSARY.md](../../GLOSSARY.md). The rules are in `rules.js`, tested in `tests/rules.test.js`.

## Stages

| Stage | Means | Can go to |
|---|---|---|
| Lean | The board likes a side and you have no pick | Pick. At kickoff it ends, with nothing to record |
| Pick | You took a side, and it isn't marked in | Lean if you drop it, In, Missed at kickoff |
| In | It's on Splash and the number is frozen | Pick if you take it back out, Live at kickoff |
| Live | The game is on | Graded |
| Graded | Win, loss, push or void | The end |
| Missed | Kickoff came and it wasn't marked in | Live or graded, if you say it was in |

## Events

- **Take a side.** Before kickoff only. Changing sides keeps the size and drops the reason and the number.
- **Drop it.** Before kickoff only, and only when it isn't in. Undo, or taking the same side again, brings back its size and reason.
- **Size it.** 1, 2, 3 or 5 units. A size that no legal card has room for can't be chosen, so shrink or drop another pick first.
- **Mark it in.** Freezes Splash's number at that moment.
- **Splash moves.** A pick follows. A pick that's in doesn't.
- **Take it back out.** Before kickoff only. The number follows Splash again.
- **Kickoff.** Every choice closes. A pick not marked in is Missed.
- **"It was in."** After kickoff, on a missed pick. Uses the last number before kickoff unless you change it. If its units don't fit any more, shrink or drop another pick first.
- **Canceled.** The pick is void and earns 0. The units stay used.
- **Postponed.** The pick waits while the game stays in the same contest week. If it moves outside the week, it's void.

## What the card says

| State | When |
|---|---|
| Empty | No sizes yet, and enough open games to finish |
| Under ten | Can still become a legal card |
| Complete | One of the three legal mixes |
| Over ten | Can't be reached by choosing sizes. Only a damaged or older save could hold it |
| Wrong mix | A full card had one of its locks made smaller. The card names a change that fixes it |
| Too few games left | A legal mix would fit, but there aren't enough open games |

A missed pick never went in, so its units are free to use on a game that's still open.
