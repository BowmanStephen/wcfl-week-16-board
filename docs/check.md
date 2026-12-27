# The check

How a change to the board is tested before the owner merges it. Run it on a flow in [flows/](flows/).

## 1. Prove the check can fail

Give it a wrong case and watch it fail. `node tests/record.js` does this on every run: it breaks a copy of the board so your units count the Panthers when you picked the Steelers, and fails if that goes unnoticed. The first time this was tried, the fault was planted in code the record doesn't use, and the check passed. Plant the fault in the code the page really runs.

## 2. Run the tests

`npm test` runs everything: lint, types, unit tests, the page rules, every browser test and the practice Sunday. If something fails it prints the command that runs only that again. Look at the pictures from `node tests/picks.js <folder>`, which has My picks at three widths, light and dark.

GitHub runs the same on every pull request and reports it as "All checks passed".

The page rules in `tests/guards/rules.js` are true of any version of the board: no text overflows, a second tap never touches another pick, every price says how old it is. They find things by their words and by what's saved, not by class names, and fail if they find nothing to look at. A rule that fails on a planned change needs a look at the change first, then at the rule.

**Fixing a bug?** Take the first of these that would have caught it:

1. A type in `tests/static/board.d.ts`, or a lint rule in `eslint.config.mjs`.
2. A line in the page rule it breaks, worded so it would catch the next bug like it.
3. A test of its own.

Then add it to `tests/replay/bugs.js` with the commits before and after the fix. `node tests/replay/run.js` runs today's rules on those old boards and says which bugs they'd have stopped. Give it words from a bug's name to run only that one.

`node tests/plan.js` checks everything the first plan and its 47 tickets promised, one check each. It also lists what's missing or only partly there, and fails if one of those gets built and the list isn't updated. `node tests/plan.js --break` breaks a copy of the board for each promise and fails if a check doesn't notice.

`node tests/flows.js` reaches every state on the maps for My picks, Games, Live and Review, and fails if a map and the board disagree. When you add a state, add it to both.

`node tests/gaps.js` checks what an open game does at kickoff, and what the board says when Kalshi or the scores are missing.

## 3. Three agents who didn't write the change

Give each its own clone, the goal in the owner's words and the flow's page. Don't tell them what earlier rounds found.

- **User run.** The whole task from empty, at 390 and 1280 wide, once by keyboard and once by touch, then every state. They compare the page with the save.
- **Critic.** The method in `/impeccable critique`, ending in the single most important problem.
- **Breaker.** The method in `/pstack:interrogate`, reporting only what they can show happening, and whether it was there before.

If those skills aren't installed, their text is public: `pbakaus/impeccable` and `cursor/plugins` on GitHub.

Fix the top problem and go again. Three rounds at most. Keep the best version, not the last.

## 4. Report

A pass or fail table, what's still wrong, and what couldn't be tested. So far that's a real phone and its keyboard, Safari, Firefox, a screen reader, Splash itself, live prices and syncing between devices.

## Worth trying every time

These found most of the bugs in the old Card:

- Press the same spot twice, and press Enter again after every action.
- Let a kickoff, a price move or another tab change the page while a button is held or an answer is half typed.
- Ten units, or one short of it.
- Undo after a change that touched more than one pick.
