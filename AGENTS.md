# Working on this board

One static page, `index.html`, served by GitHub Pages from `main`. There is no build step. `relay/` is a small Kalshi price relay that is deployed separately.

- **Words.** Read [GLOSSARY.md](GLOSSARY.md) first and use its words, in the page and in code. If you need a word it doesn't have, ask the owner and add it.
- **Public repo.** Never commit keys, private details or paid component code.
- **Open it.** Run `npm start` and open http://localhost:8016. The page loads its games from `weeks/`, so it won't open straight from disk. [weeks/README.md](weeks/README.md) says how to add a week. Live prices come from outside services, and the page falls back to saved ones when they can't be reached.
- **Test it.** Run `npm install` once, then `npm test`. `npm run practice` plays a made-up Sunday and saves screenshots. `node tests/states.js` takes a phone and a desktop picture of every Card state. If you change what a tile or the record says, update `tests/practice/moments.js`.
- **Places.** The board has four: Find, Card, Live and Review. `PLACES` in `index.html` says which views each one holds, and the address follows, as in `#find/nfl` or `#live/CAR-PIT`. A new view goes inside a place, not in the top bar.
- **Card.** The Card place is `card.js`: the slip, sizes, reasons, marking picks in, and missed picks. [docs/flows/card.md](docs/flows/card.md) says what each state means. `Rules.headline` picks the state, and the panel at the top shows it with one solid button.
- **Parts.** `parts.js` draws the pick tile, gap bar, price with its age, units meter and next kickoff from plain values. Reuse them, and keep each one readable with nothing passed in.
- **Rules.** Units, legal cards, stages and grading live in `rules.js`, with nothing about the page in them.
- **Set the clock.** Most bugs show up near a kickoff. In Playwright, call `page.clock.install({time})` before `goto`. Useful times: `2026-12-25T05:00Z` (nothing started today), `2026-12-27T17:59:35Z` (just before six games kick off).
- **Look at both sizes.** Check 1280x800 and a 390x844 phone, in light and dark.
- **Saved picks.** They live in the browser under `wcfl-week-16`, one key per game. Older saves must keep loading.
- **Shared picks.** `sync.js` shares them between the owner's devices through `relay/api/picks.js` and one private file. Each device gets its key from a private link. Never put that link or key in this repo, a pull request or a test.
- **Known problems.** [docs/audit.md](docs/audit.md) lists them in order.
