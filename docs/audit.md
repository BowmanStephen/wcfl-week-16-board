# Card audit

This audit asks one question: can you turn the board's leans into your own card of exactly ten units, with a reason for each pick, and mark them entered on Splash?

Not yet. The biggest reason is that the Card tab shows the board's card and never yours. On top of that, the page can change or lose picks without telling you.

It builds on the [design audit](https://claude.ai/artifact/2roEjgyb55BZVQ1jFnoqLF) and doesn't repeat it. That audit already found that your picks have no units, reason or entered mark, and that the board's card can't be copied in one go.

## How to read this

- **Words.** A *lean* is the side the board prefers. A *pick* is a side you chose. An *entry* is a pick confirmed on Splash. Your *card* is your picks for the week. The *number* is the contest spread, and the *market* is the sportsbooks' line.
- **The rule used here.** From the league's 2026 rulebook. A card is exactly ten units in one of three mixes: 2-2 and six 1s, 3-2 and five 1s, or a 5 and five 1s. The 5 can be used once a season. You can change a pick until its game kicks off.
- **What was tested.** `index.html` at commit `cefb0d6`, in Chromium at 1280x800 and at 390x844 with touch, with the clock set to different points in the week.
- **Checked twice** means a second script reproduced it. **Checked once** means only the first run did. **Simulated** means part of the page or its data was changed for the test.
- Four separate passes (flow, words and data, look, access) found 43 problems. Merging duplicates left 23. They are ranked by how much each hurts the goal.

[PR 3](https://github.com/BowmanStephen/wcfl-week-16-board/pull/3) was still open when this was written. Findings 1 to 5, 11 and 15, the hidden lean in 9 and the wrong facts in 10 were rerun on it, and all are still there. It improves parts of 6 and 7, noted below.

**Since fixed:** 2, 3 and 5, in the same pull request as this file, with tests in `tests/card.js`. It also adds one tap to take all the board's open leans. The findings below describe the board as it was.

| # | Problem | Hurts the goal |
|---|---|---|
| 1 | The Card tab never shows your card | High |
| 2 | The page jumps at kickoff and a click can save the wrong team | High |
| 3 | Removing a pick can flip another one | High |
| 4 | The board says "Ten units" when fewer can still be picked | High |
| 5 | Saved picks can disappear without a message | High |
| 6 | You can't tell if the board's number is still Splash's | High |
| 7 | Nothing explains a pick's size, and most notes give no clear reason | High |
| 8 | The path to Splash ends at a list without units | High |
| 9 | Picking against the lean hides the lean | Medium |
| 10 | Two facts behind the leans are wrong | Medium |
| 11 | Your chosen side is hard to see in dark mode and contrast themes | Medium |
| 12 | A lean's percentage ignores live prices | Medium |
| 13 | A failed copy leaves you nothing to copy | Medium |
| 14 | Picks stay on the device where you made them | Medium |
| 15 | The picks bar hides or misreports what changed | Medium |
| 16 | A 3 or 5-unit pick would look like a 2 | Medium |
| 17 | It's a long way from a lean to its team button | Medium |
| 18 | The sticky bars cover the button you're on | Medium |
| 19 | Team buttons and games are poorly named for screen readers | Medium |
| 20 | "Best cover price" points to a price with $700 behind it | Medium |
| 21 | The market is written for the home team, not the lean | Low |
| 22 | One team can have two colours in dark mode | Low |
| 23 | The focus ring on Copy picks is faint in dark mode | Low |

## High

### 1. The Card tab never shows your card

The largest thing on the page is the board's card. Your own picks are 14px chips at the bottom.

- **Steps:** On desktop, open Card. Pick Steelers and 49ers, against both 2-unit leans. Scroll back to the tiles.
- **Seen:** The tiles still say Panthers -2.5 and Chiefs +3.5, 2 units each, with no sign that you disagree. Tapping a chip in the bar does nothing. My picks shows full game panels, so 12 picks run 6,986px on desktop and 11,184px on a phone.
- **Where:** `units()` reads `g.card` and never your picks. Checked twice.

![Panthers and Chiefs tiles unchanged while the bar shows Steelers and 49ers picked](audit/01-tiles-ignore-your-picks.jpg)

### 2. The page jumps at kickoff and a click can save the wrong team

Just before 1 PM ET Sunday is a busy time to finish a card.

- **Steps:** On desktop, set the clock to 12:59:35 PM ET Sunday. Open NFL and rest the pointer on Titans. Let 1 PM pass, then click without moving.
- **Seen:** Six games shrink as they close. Titans moves up 1,008px and the click saves Jaguars -3.5. On a phone, the same game moved 1,153px on Card and 2,190px on NFL.
- **Also:** Buttons stayed live for 1 to 4 seconds after kickoff, and a pick made then can't be removed. If a button has keyboard focus when its game closes, focus is lost with no announcement. Both checked once.
- **Where:** `draw()` and `put()` don't hold the scroll position. The click handler doesn't check kickoff. The jump was checked twice.

![Before kickoff the pointer is on Titans; afterwards Jaguars is picked](audit/02-page-jumps-at-kickoff.jpg)

### 3. Removing a pick can flip another one

- **Steps:** On a phone, pick Panthers, Falcons, Cardinals and Jets. Open My picks. Tap Falcons twice in the same spot.
- **Seen:** The first tap removes Falcons, and its game disappears. Cardinals at Saints slides under your finger. The second tap changes Cardinals +6.5 to Saints -6.5. There is no undo.
- **By keyboard:** Removing a pick here drops focus off the page. The other team's button goes too, so swapping sides means leaving My picks.
- **Where:** The My picks filter redraws the list right away. Checked twice.

![After the first tap, Cardinals sits where Falcons was](audit/03-second-tap-flips-next-game.jpg)

### 4. The board says "Ten units" when fewer can still be picked

- **Steps:** Open Card at each time below and count units on leans you can still pick.

| Time (ET) | Units still open on the board's card | Games still open on the whole board |
|---|---|---|
| Fri 12 AM | 9 | 22 |
| Sat 4 PM | 8 | 16 |
| Sun 12:45 PM | 7 | 12 |
| Sun 1:05 PM | 3 | 6 |
| Sun 4:10 PM | 2 | 5 |

- **Seen:** The page says "Ten units, drawn to size" at every time checked, and Card still counts 8 games. Best prices doesn't help, because every open game in it is already on the card.
- **Why it matters:** The two everyday mixes need 7 or 8 games. If you start from nothing, 1 PM ET Sunday is the last chance for either, because only 6 games are open after it. The 5-unit mix still fits until 4:05 PM, if you haven't used it this season. The page mentions none of this. At 12:45 PM the header names one closing game, though six close then.
- **Where:** `units()`, `next()` and the Best prices filter. Checked twice.

![Card still shows eight tiles at 12:45 PM Sunday; Best prices opens on a closed game](audit/04-ten-units-with-seven-open.jpg)

### 5. Saved picks can disappear without a message

This only happens in two situations, but it can cost you the whole week.

- **Blocked storage:** On a phone where the browser can't save, pick Panthers and Chiefs, then reload. The bar first says "2 picked", as if they were saved. After the reload it says "Tap a team to build your list".
- **Two tabs:** Open the board twice. Pick Panthers and Chiefs in the first tab and Jets in the second. Reload the first. Only Jets is left.
- **Where:** `pi.state` ignores save errors, reads storage once, and then writes over everything. Checked twice.

![Two picks before a reload, none after](audit/05-blocked-storage-loses-picks.jpg)
![The first tab before and after the second tab saved](audit/05-second-tab-erases-picks.jpg)

### 6. You can't tell if the board's number is still Splash's

Every percentage depends on the number, and so does the entry.

- **Steps:** On All, read the notes for James Madison at Pittsburgh and Texans at Eagles. Then read the caption under the Card tiles.
- **Seen:** Both notes say Splash moved its line. The caption says the lines are from "about 2 PM ET Thursday", and only Card shows it. Nothing says whether they can still move.
- **Simulated:** A saved pick stores only the team. With Chiefs +3.5 saved, changing the game's number to 3 made the pick read Chiefs +3, with no sign it had changed. Checked once.
- **PR 3** adds times to the sportsbook numbers, but it doesn't compare the board's number with Splash's.

![A note saying Splash has moved to James Madison -5](audit/06-number-moved.jpg)

### 7. Nothing explains a pick's size, and most notes give no clear reason

- **Steps:** On Card, compare the units and "to cover" on the eight tiles. Then read each game's note. On All, compare Panthers at Steelers with Giants at Lions, and Packers at Bears with Titans at Raiders.
- **Size:** UNLV has the best sportsbook chance on the card, 53.8%, at 1 unit. Panthers and Chiefs have 53.5% at 2 units.
- **Place on the card:** Packers +3.5 is off it with 51.3%, 52.5% and 52.5%, and all three writers agreeing. Titans +3 is on it with 51.1%, 50.6% and 50.6%, and no writer agreeing.
- **Strength:** A 50.0% lean on the Lions has three coloured "better" bars. The 53.5% Panthers lean has two long grey "worse" bars.
- **Reasons:** Only the UNLV, Panthers and Chiefs notes clearly explain the price. The Minnesota note mostly lists its problems, and the North Carolina note never says its -6.5 beats a -7 market.
- **PR 3** opens each upcoming game with a line such as "Half a point better than the market" and moves the model bars into details. That fixes the bars and gives you the start of a reason. Size is still unexplained.
- Checked once, by reading the page and its data.

![Panthers at 53.5% and Lions at 50.0% shown with the same weight](audit/07-strong-lean-looks-like-a-coin-flip.jpg)

### 8. The path to Splash ends at a list without units

Entering the picks is the step most easily forgotten, and the board stops reminding you after your first pick.

- **Steps:** Pick the seven open leans, tap Copy picks and paste. Then look for the next step.
- **Seen:** Each line looks like `Panthers at Steelers: CAR -2.5`. It has no units (even the board's own), total, kickoff, week or time copied. If you change a pick afterwards, nothing says the copy is out of date.
- **Also:** "Enter it on Splash yourself" shows only while the bar is empty. There is no link to Splash.
- **Where:** The `#cp` handler and the bar text in `draw()`. The missing reminder and link were checked twice, the copied text once.

## Medium

### 9. Picking against the lean hides the lean

- **Steps:** On All, open Packers at Bears and pick Bears. Then pick 49ers against Chiefs.
- **Seen:** "Packers +3.5 to cover, 51.3%" becomes "Bears -3.5 to cover, 48.7%". Nothing says the board leaned the other way. The 49ers side drops to 46.5%, 45.5% and 45.5% with no warning, while the note still argues for the Chiefs.
- **Scope:** 15 of the 22 open games have no tag showing a lean. On those, going against it leaves no trace outside the closed details.
- **Where:** `focusTeam()`, `read()` and `card()`. The Bears case was checked twice.

![49ers picked; only a small tag still names the Chiefs](audit/09-lean-gone-when-you-disagree.jpg)

### 10. Two facts behind the leans are wrong

- **Jets note:** It says six of seven books have -2.5, and 16% of tickets are on the Jets. The board's own data has four at -2.5, three at -3, and 12%. The real market is further in the Jets' favour than the note says.
- **Panthers take:** Moody has Carolina 23-20, marked "Push". At your -2.5 that covers, so two of three writers have the Panthers covering, not one.
- **Steps:** On Card, open each game. For the Jets, compare the note with the Public line under it. For the Panthers, open both details panels.
- **Where:** The saved data for games `401873151` and `401873144`. Checked twice.

![The Jets note says 16% while the line below implies 12%](audit/10-jets-note-wrong.jpg)

[Panthers details screenshot](audit/10-panthers-cover-marked-push.jpg)

### 11. Your chosen side is hard to see in dark mode and contrast themes

- **Steps:** In dark mode, open All and pick Steelers, Bears and Raiders. Then emulate `forced-colors: active` and pick Chiefs.
- **Dark mode:** The chosen background is under 3:1 against the unchosen one for 39 of 50 teams, and under 1.5:1 for 26. Steelers is 1.40, Minnesota 1.12.
- **Contrast themes:** Chosen and unchosen buttons are identical.
- **Where:** `.side[aria-pressed=true]` changes only the background. A tick or the word "Picked" would fix both. Checked twice.

![The lower team is picked in each of these three games](audit/11-dark-chosen-side.jpg)

[Contrast theme screenshot](audit/11-forced-colours.jpg)

### 12. A lean's percentage ignores live prices

- **Steps (simulated):** At 11 AM ET Sunday, answer the Polymarket request with a Chiefs cover price 15 points lower. Wait 10 seconds.
- **Seen:** The tile still says 2 units and 53.5% to cover. The game below it says 39.5%, tagged "Against".
- **Where:** `units()` uses a fixed Thursday sportsbook figure. A drop this large is unlikely, but a small one is ignored too. Checked once.

### 13. A failed copy leaves you nothing to copy

- **Steps:** Block both clipboard methods, pick seven games and tap Copy picks.
- **Seen:** The button says "Copy failed" for 1.5 seconds. It gives no reason and never shows the list as text. Success and failure aren't announced to screen readers either.
- Checked once.

[Screenshot](audit/13-copy-failed.jpg)

### 14. Picks stay on the device where you made them

- **Steps:** Pick Panthers on a computer. Open the board on a phone.
- **Seen:** The phone starts empty. The copied text can't be loaded back into the board.
- Checked once.

### 15. The picks bar hides or misreports what changed

- **Steps:** On a phone, pick eight games on All and watch the bar.
- **Seen:** It shows one whole chip. The eighth starts at 687px on a 390px screen, and the bar doesn't scroll to it. Checked twice.
- **By screen reader:** Adding one pick can announce all seven. Removing one never names it. Read from the page's live region, checked once.
- **Where:** `#txt` and the end of `draw()`.

[Screenshot](audit/15-newest-pick-hidden.jpg)

### 16. A 3 or 5-unit pick would look like a 2

- **Steps (simulated):** Give the tiles the 3-2 mix, then the 5 mix, and call `draw()` each time.
- **Seen:** The 3 and 5-unit tiles are 444x255, the same as a 2, so "drawn to size" stops being true. The 3-2 mix leaves one gap in the second row, and the 5 mix leaves three.
- **Where:** `.unit.u2` covers every size above 1. This isn't visible today, but it gets in the way of two of the three mixes. Checked once.

![Simulated 3-2 mix above, simulated 5 mix below; the 3 and the 5 are drawn like a 2](audit/16-three-and-five-units-simulated.jpg)

### 17. It's a long way from a lean to its team button

- **Steps:** Open Card and find the first team you can pick. Then, by keyboard, open the Chiefs tile and Tab to its button.
- **Seen:** The first live button is 1,374px down on desktop and 2,216px on a phone, checked twice. Tapping a tile only scrolls. By keyboard it takes 29 more Tabs. An open game on a phone is about 835px tall, and the two team buttons are 18% of it.

### 18. The sticky bars cover the button you're on

- **Steps:** On Card, press Tab 45 times to reach the Chiefs button, then Shift+Tab upwards. Repeat at 320x200, which matches 400% zoom.
- **Seen:** In five games the upper team sits under the top bar, with its name hidden. At 400% zoom, 8 of 40 stops are fully covered.
- **Where:** `scroll-margin-top` is set on games but not on the buttons. Checked once.

![Panthers has focus but is under the top bar](audit/18-focus-under-nav.jpg)

### 19. Team buttons and games are poorly named for screen readers

- **Steps:** Read the accessibility tree on Card.
- **Seen:** A button reads "TEN Titans 3-11, ATS 7-7 +3". It leaves out the opponent, that pressing it makes a pick, and whether it's the lean. The games have no name or heading of their own.
- **Where:** `card()`. The button name was checked twice. No real screen reader was used.

### 20. "Best cover price" points to a price with $700 behind it

- **Steps:** Open Live markets, read the first tile, then open it.
- **Seen:** The tile promotes North Carolina at 54.5%. The game says only $700 had traded and to trust the sportsbooks more. The Chiefs have the same 54.5% with $4,084 traded.
- **Where:** `pmTable()`. Checked once.

[Screenshot](audit/20-thin-best-price.jpg)

## Low

### 21. The market is written for the home team, not the lean

- **Steps:** On Card, compare the tag with the Market line on Panthers, Minnesota and Titans.
- **Seen:** "CAR -2.5" sits beside "Market PIT +3", so you have to flip the sign to see the half point. Checked once.

### 22. One team can have two colours in dark mode

- **Steps:** In dark mode, pick Bears against Packers.
- **Seen:** The Bears button is navy and the Bears bars are orange. The two colours differ for 35 of 50 teams. Checked once. The screenshot in finding 11 shows it.

### 23. The focus ring on Copy picks is faint in dark mode

- **Steps:** In dark mode, pick a team and Tab to Copy picks.
- **Seen:** The ring is 2.67:1 against the bar. The usual minimum is 3:1. Checked once.

## Every name for the same thing

The last column is a suggestion. The final words aren't settled yet.

| Thing | Words on the page today | Suggested |
|---|---|---|
| The spread you play | Contest spreads, Splash lines, your number, contest line, contest number, "Your -2.5" | Number |
| The sportsbooks' line | Market, sportsbook lines, books, the line, Vegas, the final line | Market |
| The side the board prefers | Card, Card pick, on the card, the side the board leans to, best price, price pick | Lean |
| A side you chose | My picks, your pick, "3 picked", your list | Pick |
| All your picks for the week | None. "Card" and "Ten units" mean the board's | Card |
| A pick confirmed on Splash | None. "Enter it on Splash yourself" is the closest | Entry |
| A writer's or model's view | ESPN picks, pickers, writers, betting column, models, top five, ratings, system | Take |
| Chance to beat the spread | To cover, chance to cover your number, cover chance, cover price, cover figure | To cover |
| Result against the spread | ATS, covered, missed, covering by, short by, against the spread | Covered or missed |
| Evidence | For, against, even, context, better, worse, right on your number | For, against or even |
| Units | 1 unit, 2 units, "Ten units, drawn to size". Never on your own picks | Units |
| A game you can't pick | Closed, final, kickoff, before kickoff | Closed |
| Polymarket and Kalshi | Live markets, the exchanges, prices, one more book | Exchanges |

## Every number with no age beside it

"Header" means the time appears at the top of the page but not beside the number. PR 3 adds times to the sportsbook and exchange percentages in each game.

| Number | Real time | Updates? |
|---|---|---|
| Contest number | About 2 PM ET Thursday, in the Card caption only | No |
| Sportsbook "to cover" on tiles and games | Thu 5:29 PM ET, header | No |
| Market line and range of books | Thu 5:29 PM ET, header | No |
| DraftKings odds, total and moneyline | Not recorded | No |
| "First posted at" line | Not recorded | No |
| Polymarket "to cover" and "to win" | Thu 9:35 PM ET, header | Until kickoff |
| Kalshi "to cover" | Thu 10:07 PM ET, header. The details panel shows only Polymarket's time | Until kickoff |
| Models, top five and FPI | Not recorded | No |
| Public bets and money | Not recorded | No |
| Injuries | Not recorded. Text says "missed Wednesday" | No |
| Weather | Not recorded | No |
| Writers' scores | Not recorded | No |
| Team records and last five | Not recorded | No |
| The board's units | Not recorded | No |

## What already works

- Tapping the other team switches sides, and tapping the same team removes the pick.
- Picks survive a normal reload.
- The board's own leans are in a legal mix of exactly ten, and every tile matches its game.
- Text on team colours is at least 4.72:1.
- In Card, picking and changing by keyboard keeps your place.
- Picking still works when the live feeds don't.

## Not tested

- Splash itself, including whether its lines still move.
- Live prices and scores, which the test machine couldn't reach.
- Real phones, Safari, screen readers and Windows contrast themes.

## The one change that would help most

**Make the Card tab your card.**

It would open with the board's leans marked as suggestions. One tap takes all the open ones, and you change only what you disagree with. Each tile then shows your team, your units and whether it's entered. A line above them counts to ten and names the next kickoff with a pick not entered.

This fixes finding 1 directly. It also gives 4, 8, 9 and 17 a place to be solved: a real count, an entered mark, your side next to the lean, and picking from the tile. It's also what makes units, reasons and entries possible at all.

Fix 2, 3 and 5 first or with it. A better card doesn't help if a tap can change it or a second tab can erase it.
