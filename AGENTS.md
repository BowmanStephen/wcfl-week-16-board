# Working on this board

One static page, `index.html`, served by GitHub Pages from `main`. There's no build step. `relay/` is a small Kalshi price relay, deployed separately.

## Read first

- [GLOSSARY.md](GLOSSARY.md): the words. Use them on the page and in code. If you need one it doesn't have, ask the owner.
- [docs/flows/](docs/flows/): what each flow must do, state by state, and what isn't settled. Update it in the same change.
- [docs/check.md](docs/check.md): how a change is tested before it's merged.

## Rules

- **The owner merges.** Open a pull request and stop there. If they ask to see changes first, don't commit until they've answered.
- **The repo is public.** Never commit keys, private links, other people's details or paid component code.
- **A new page can run with an old script** for ten minutes after a merge. If that stops the first draw, `index.html` gets every file again and reloads once. Anything subtler than an error it can't see.
- **Older saves must keep loading.** They live in the browser under `wcfl-week-16`. Read them only through `readPick`.
- **Talk like a bettor.** The owner is sharp, so don't explain betting terms.

## Where things are

- `rules.js`: units, legal mixes, stages and grading. Nothing about the page.
- `watch.js`: the Watch place: price moves, ESPN news and injuries, and what you saw last time (`wcfl-watch-16`, never synced).
- `card.js`: My picks, which the board opens on. The owner wants the depth without the steps: only their own picks, each with what the market says, their record beside the board's, and nothing to confirm. Leans go under Games.
- `parts.js`: pick tile and its result, the ten-unit meter, gap bars, price with its age, next kickoff. Watch, Live and Review draw a pick with the tile, so change how one looks here. Each one must read well with nothing passed in.
- `index.html`: everything else. `PLACES` lists the three places and their views. A new view goes inside a place.
- `sync.js` and `relay/api/picks.js`: picks shared between the owner's devices.
- `weeks/`: one file per week. [weeks/README.md](weeks/README.md) says how to add one.

## Run it

- `npm start`, then http://localhost:8016. It won't open straight from disk.
- `npm install` once, then `npm test`, which runs every check there is. `npm test -- lint types` runs only the ones you name. If a tile or the record reads differently, update `tests/practice/moments.js`.
- Read and change saved picks only through `readPick`, `setPick` and `dropPick`. Lint and types enforce it.
- Fixing a bug? Add the check that would have caught it, in the order [docs/check.md](docs/check.md) gives.
- In a browser test, stop the clock with `page.clock.install({time})` before `goto`, because most bugs show up near a kickoff. After a press, wait with `settle` from `tests/serve.js`: the page ignores presses for a moment after things move.
- Look at 390 and 1280 wide, in light and dark.
