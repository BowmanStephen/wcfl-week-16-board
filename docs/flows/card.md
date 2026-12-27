# The Card's states

What the card can say about your week, and the one thing to do about it. The words are in [GLOSSARY.md](../../GLOSSARY.md). The sums are in `rules.js`, tested in `tests/rules.test.js`.

`Rules.headline` picks the state and `card.js` shows it. `node tests/states.js` checks each one and saves its picture.

This is the Slip: a line for each pick, with one headline on top. It was chosen over a big card for each pick and a poster of team tiles.

## Card states

More than one can be true. The headline is the first one that is true in this order, because a kickoff can't wait and a legal card can.

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| 1. Kickoff in under an hour | Which picks aren't in, and how many minutes are left | Put them in on Splash, then mark them in. If a pick's size would sink the card, change the size first | You mark them in, or kickoff turns them into Missed |
| 2. Missed | Which picks kicked off without being marked in. Their units are free again | Say if each one was in, or that you forgot it | "It was in" puts it on your record at your number. "I forgot it" settles it |
| 3. Over ten | How many units over | Make a pick smaller, or drop one | The units come back to ten or under |
| 4. Wrong mix | Your units, and that no legal card has these sizes | Make the one size change it names | The sizes fit a legal card again |
| 5. Too few games at these sizes | Units left, open games left, and the bigger sizes that still get there | Size up the pick it names | The sizes fit, a pick goes in, or another game kicks off |
| 6. Can't reach ten | Your units, and that no legal card is left | Put in the picks you still have, if Splash takes them. None if they're all in | Nothing, unless a missed pick turns out to be in |
| 6a. Take one back out | The only legal cards left need a pick that's in to change, and its game hasn't started | Take it back out at the size it names, and change it on Splash too | It goes back in |
| 7. Empty | Nothing on your card, and the board's leans | Take the leans | You take a side |
| 8. Under ten | Units used, units left, and the sizes that would finish it | Take the next lean or size one up | You reach ten, or games run out |
| 9. Exactly ten | A legal card, and how many picks still have to go in | Say why, put it in on Splash, then mark it in | All of them are in, or a kickoff is under an hour away |
| 10. Ten, all in | A legal card, and how many picks have no reason | Add a reason, or nothing if they all have one | You take a pick back out, or the games end |

A pick with no size counts as not on the card yet. It has to be sized before it can go in, and if the card has no room for it, the headline skips it.

Once the header scrolls away, one line under the places keeps your units and the next pick to put in on screen. It says when there's nothing left to put in.

## One pick's stages

| Stage | Means | Can go to |
|---|---|---|
| Lean | The board likes a side and you have no pick. It switches sides if the market turns | Pick. At kickoff it ends, with nothing to record |
| Pick | You took a side, and it isn't marked in | Lean if you drop it, In, Missed at kickoff |
| In | It's on Splash and the number is frozen | Pick if you take it back out, Live at kickoff |
| Live | The game is on | Graded |
| Graded | Win, loss, push or void | The end |
| Missed | Kickoff came and it wasn't marked in | Live or graded if you say it was in, Forgotten if you say it wasn't |
| Forgotten | You said it never went in | The end. It isn't a loss, and it earns nothing |

## Events

- **Take a side.** Before kickoff only. Changing sides keeps the size and drops the reason and the number.
- **Drop it.** Before kickoff only, and only when it isn't in. Undo, or taking the same side again, brings back its size and reason.
- **Size it.** 1, 2 or 3 units, or your 5 once a season. A size that no legal card has room for is grayed out. Tapping it says what else would have to change, and offers to do both.
- **Say why.** One line. Card asks for it, and "All in" counts the ones missing, but a blank one never blocks a pick.
- **Mark it in.** Freezes the board's Splash number at that moment. That number doesn't update, so Card says when it was taken, and half-point buttons sit beside Undo in case Splash shows something else.
- **Splash moves.** A pick follows. A pick that's in doesn't.
- **Take it back out.** Before kickoff only. The number follows Splash again.
- **Kickoff.** Every choice closes. A pick not marked in is Missed.
- **"It was in."** After kickoff, on a missed pick. Uses the last number before kickoff unless you change it. If its units don't fit any more, shrink or drop another pick first.
- **A push.** Earns 0. The units stay used, so the card's state doesn't change.
- **Canceled.** The week file says so. An entry is void and earns 0, and its units stay used. A pick that wasn't in gets its units back, and Card doesn't lead with it.
- **Postponed.** A game moved inside the contest week keeps its pick and takes the new kickoff. Moved outside the week, it's the same as canceled.

## What the board can't show

1. **Over ten.** The card is blocked at ten on one device. Two devices that each add a last pick can still go over, and so can a damaged or older save.
2. **Why a lean is the size it is.** The board gives a size and never explains it.
3. **"Mark all in" after a reload.** Copying picks offers it, and a refresh forgets it. A phone can refresh the page while you're on Splash.

In the code, a forgotten pick is a missed one with `forgot` set.

## Not settled

- Whether Splash takes a card short of ten units. The main action in "Can't reach ten" depends on it.
- Whether every pick must have a reason before it can go in. Built as asked for, never required.
- Whether Card should say "entry" for a pick that's in on Splash, as Review does. Card says "in".
