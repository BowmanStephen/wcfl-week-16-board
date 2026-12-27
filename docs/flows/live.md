# Live's states

What's playing now, with your entries on top. The words are in [GLOSSARY.md](../../GLOSSARY.md). `node tests/flows.js` reaches each state below on the page.

The board opens here while one of your games is on.

## Page states

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| Nothing yet | The next kickoff | Go to Card | The first kickoff |
| Yours to come | The next kickoff, then your picks | Put in what isn't in | Kickoff |
| Others playing | "Playing now", with none of yours in it | Watch | One of yours kicks off |
| Yours playing | "Your live picks", closest to flipping first, then the others. Units won, live and to come | Watch | A final |
| Between games | "Nothing is playing" and the next kickoff, above the finished games | Look at the finals | The next kickoff |
| All over | "Every game is over", your record and the board's | Go to Review | Next week |

## One game's states

| State | What you see | Can go to |
|---|---|---|
| Closed, no score | Kickoff time and "closed" | Any state below. After five hours it's taken as over, unless you have an entry on it |
| Covering | "Covering by" and the margin on your number | Short, on the number, old score, final |
| Short | "Short by" and the margin | The same |
| On the number | "On the number", which is a push if it ends there | The same |
| Old score | The last score and when it was seen. It stops saying you're covering | Any live state when the feed answers |
| Missed, playing | "Missed" and the side. It isn't with your live picks | Your live pick if you say it was in |
| Final | One line: the score, and won, lost or push. It still opens | The end |
| Called off | "Canceled" or "Postponed" in Finished, with no score. Your units on it read void | The end |
| Over, no score | "No score" on one line | Final if the feed has it later |

## Events

- **A score arrives.** The margin changes in place. Games trade places only when nobody is touching the list.
- **The score feed stops.** After two minutes each live score shows its time. After two missed tries, one line at the top says scores aren't coming in and since when. It goes when the feed answers.
- **A game ends.** Your entry leaves your live picks only on a final, so the list and your units agree. It moves to Finished and the page holds still. The final is saved, so a refresh without the feed keeps it.
- **Midnight.** Nothing changes for a game that's still on.
- **Kickoff price.** Kept from the last 15 minutes before kickoff, if the board was open with live prices.

## What breaks

Nothing known right now.
