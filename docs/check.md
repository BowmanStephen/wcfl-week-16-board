# The check

How a change to the board is tested before the owner merges it. Run it on a flow in [flows/](flows/).

## 1. Prove the check can fail

Give it a wrong case and watch it fail. `node tests/record.js` does this on every run: it breaks a copy of the board so your record counts the Panthers when you picked the Steelers, and fails if that goes unnoticed. The first time this was tried, the fault was planted in code the record doesn't use, and the check passed. Plant the fault in the code the page really runs.

## 2. Run the tests

`npm test`, then `npm run practice`. Look at the pictures from `node tests/states.js` in light and with `--dark`.

`node tests/plan.js` checks everything the first plan and its 47 tickets promised, one check each. It also lists what's missing or only partly there, and fails if one of those gets built and the list isn't updated. `node tests/plan.js --break` breaks a copy of the board for each promise and fails if a check doesn't notice.

`node tests/flows.js` reaches every state on the maps for Find, Live and Review, and fails if a map and the board disagree. When you add a state, add it to both.

`node tests/gaps.js` checks what stays in view on Card, what an open game does at kickoff, and what the board says when Kalshi or the scores are missing.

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

These found most of the bugs in Card:

- Press the same spot twice, and press Enter again after every action.
- Let a kickoff, a price move or another tab change the page while a button is held or a reason is half typed.
- A card where only one size fits.
- Undo after a change that touched more than one pick.
