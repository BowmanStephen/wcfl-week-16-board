# My picks' states

What you have on Splash, how it's going, and what the market says about each pick. The words are in [GLOSSARY.md](../../GLOSSARY.md). `node tests/flows.js` reaches each state below on the page, and `node tests/picks.js` tries everything you can do there.

The board opens here. The board's record is beside yours, but its leans and edges aren't on this page. Those are under Games. In links and in the code this place is still `card`.

## Page states

| State | What you see | Your one main action | What moves it on |
|---|---|---|---|
| No picks yet | "No picks here", and what the page is for. If this browser isn't linked, it says to open your private link once. It never asks you to pick | Nothing | A link of picks, or taking a side under Games |
| Put in from a link | How many picks the link put in, and Undo. If one doesn't fit this week, that nothing changed | Undo, or carry on | Any other press |
| Units left | The meter with room in it, how many are left, and your picks | Nothing | You take another side, or change a size |
| Ten used | A full meter, and nothing left to do | Nothing | A kickoff |
| Ten, not a legal mix | A note that these sizes aren't a legal mix. It doesn't stop you | Change a size | The sizes make a legal mix |
| Over ten | How many units over. Only a damaged or older save, or two devices, can get here | Make one smaller | Ten or under |
| Just removed | "Removed", the team, and Undo | Undo, or carry on | Any other press |
| Some settled | Your record and the board's, and units won, live, to come, lost, pushed and void | Review the week | The last final |

Picks are in up to three groups: Playing, Open and Settled. An empty group isn't shown.

The meter has a block for each unit, in its team's color: settled picks first, then playing, then to come.

Chances are at your number, not Splash's. The books are only asked about Splash's number, so theirs is a dash if you changed yours. When each source's prices are from is at the foot of the page, and beside a price only if that one is older.

## One pick's states

| State | What you see | Can go to |
|---|---|---|
| Open | Team, your number, who they play, when, and units. Under it, the gap to the market, and the chance to cover from the books, Polymarket and Kalshi | Being changed, removed, playing at kickoff |
| Open, no units | The same, with "Set units" | The same |
| Being changed | The line opens: sizes, half-point steps for your number, a link to the game, and Remove | Open when you tap the line again |
| Playing | The score, whether it's covering, and the chance to cover now from any live exchange price | Won, lost or pushed |
| Playing, no score yet | That it started and has no score yet | Playing |
| Won, lost or pushed | The final, with a mark and a word | The end |
| Called off | "Canceled" or "Postponed". Its units are void | The end |

After kickoff a line can't be changed. Tapping it opens the game.

## Events

- **Open a link of picks.** `#put=16/PIT+2.5x2,LV-3x1` is Steelers +2.5 for two and Raiders -3 for one in Week 16. It replaces the week's card with the one you have on Splash, even after kickoff. It's all or nothing. Undo takes back only what the link did: a pick you've changed since in another tab or on another device stays as it is. An Undo for a pick you removed before the link goes. The picks stay in the browser, because what follows `#` is never sent. A real card's link is private: never put one in the repo or a pull request.
- **Open the board just after a merge.** The browser can still hold an old script beside the new page. If that stops the first draw, the board gets every file again and reloads once, and a link of picks still works. If it still can't draw, it says "The board didn't load", that your picks are still saved, and gives you Try again.
- **Take a side.** On any game before its kickoff. It counts from that moment, and there's nothing to confirm. It takes today's number and keeps it when Splash moves.
- **Change the size.** 1, 2, 3 or 5. A size that would go past ten is grayed out.
- **Change the number.** Half a point at a time, for when Splash gave you something else.
- **Switch sides.** Tap the other team on the game. The size stays and the number is the new side's.
- **Remove it.** Undo brings it back as it was, even just after kickoff. Tapping the same side again does too, before kickoff.
- **Kickoff.** Sizes, numbers and Remove go. If the keyboard was on one, it moves to the pick's line.
- **A push.** Earns 0, and the units stay used.
- **Canceled.** The week file says so. The pick is void and earns 0.
- **Postponed.** Moved inside the contest week, it keeps your pick and takes the new kickoff. Moved outside it, it's the same as canceled.
- **An older save.** A pick that was never marked as in counts now, at the contest's number. One you'd marked as forgotten stays out.

## Not settled

- Whether a pick you forgot to add before kickoff should be addable afterwards. Right now it isn't.
