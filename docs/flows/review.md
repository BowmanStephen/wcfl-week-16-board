# Review's states

The week looked back on, and the season. The words are in [GLOSSARY.md](../../GLOSSARY.md). `node tests/flows.js` reaches each state below on the page.

The board opens here once your last game is over. Only entries are graded, so a pick you never marked in shows as missed.

## This week

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| No entries | That there are none, and how one gets here | Go to Card | You mark a pick in |
| Nothing went in | How many picks got to kickoff without being marked in | Settle them on Card | You say one was in |
| Nothing finished | How many entries are still to finish | Go to Live | A final |
| Partly finished | The big number so far, your record, and what's left | Answer the question | The last final |
| Finished | Good numbers out of all of them, your record, and a sentence on what that means | Answer the question | Next week |
| Finished, no kickoff prices | Units won, and that there's only the result to go on | Answer the question | Nothing. A kickoff price can't be added later |
| Only pushes | Your record, with no question to answer | Nothing | Another final |

## One entry's groups

| State | When | Can go to |
|---|---|---|
| Good number, won | Better than even at kickoff, and it covered | The end |
| Good number, lost | Better than even at kickoff, and it didn't | The end |
| Lucky | Even or worse at kickoff, and it covered | The end |
| Wrong | Even or worse at kickoff, and it didn't | The end |
| Push | It landed on your number | The end |
| No kickoff price | Nobody saw a price near kickoff | The end |
| Still to finish | It's in, and there's no final yet | Any group above |
| Missed | Kickoff came and it wasn't marked in. It can also say "Forgot it" | Any group above if you say it was in |

## Season

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| Season, loading | "Loading the season" | Wait | Earlier weeks arrive or fail |
| Season, didn't load | That earlier weeks didn't load, and that your picks are still saved | Try again | They load |
| Season, nothing finished | 0-0, and the board's own record | Go to This week | Your first graded entry |
| Season, too few | Your record, and that it's too soon to judge | Copy the history | 30 graded entries |
| Season, enough | The same without the warning | Copy the history | Nothing |

Under both, one line says whether your picks are shared between devices. Those states are checked in `tests/sync.js`.

## Events

- **Start an answer.** Two or three ways to begin, by how the pick went. Tapping one puts it in the box and leaves anything you wrote. It isn't saved until you add to it.
- **Answer the question.** Saves as you type, and shows up in another tab.
- **A final is corrected.** After a refresh, the new score replaces the saved one and the grade follows.
- **Change a number after the game.** The result is graded again on the new number. The kickoff price only counts for the number it was kept for.
- **A damaged save.** Anything that can't be read counts as not set.

## What breaks

1. **It says you're covering from an old score.** With the score feed down, an entry still reads "Covering by 0.5" long after Live has stopped saying so. Ticket 60.
2. **The season doesn't say when your own game has no score.** It counts the games the board leaned on, and leaves out an entry of yours on any other game. Ticket 61.
3. **Three more, found on Dec 27.** A changed number says the board wasn't open near kickoff. Clearing the answer box moves the question to another game. An entry with no size says 0 units won. These are being fixed now.
