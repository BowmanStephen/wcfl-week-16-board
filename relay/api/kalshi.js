// Reads public Kalshi prices for one week of the board's games. Kalshi's API can't be called from a web page, so the board calls this.
// The tickers come from the board's own published week files, never from the caller, so this can't be used to reach anything else.
// GET /api/kalshi            the latest week
// GET /api/kalshi?week=16    a week listed in weeks/index.json. Any other question is refused.
const BOARD = 'https://bowmanstephen.github.io/wcfl-week-16-board/weeks/';
const KEEP_FOR = 5 * 60 * 1000; // how long a week file is reused before it is read again

const kept = new Map();
async function weekFile(name) {
  const had = kept.get(name);
  if (had && Date.now() - had.at < KEEP_FOR) return had.data;
  try {
    const r = await fetch(BOARD + name, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`The board answered ${r.status} for ${name}`);
    const data = await r.json();
    kept.set(name, { at: Date.now(), data });
    return data;
  } catch (e) {
    if (had) return had.data; // an older copy still has the right tickers
    throw e;
  }
}

// Every Kalshi ticker in a week file: each game's winner market and its spread markets.
export const tickersIn = week => Object.values(week.markets)
  .flatMap(m => (m.k ? [m.k.w, ...m.k.c.map(c => c[1])] : []))
  .filter(t => /^KX[A-Z0-9.-]+$/.test(t));

// The price a side would trade at: the midpoint of the best buy and sell, or 1 and 0 once settled.
export function price(m) {
  if (m.result === 'yes') return 1;
  if (m.result === 'no') return 0;
  const bid = +m.yes_bid_dollars, ask = +m.yes_ask_dollars;
  return ask > 0 && ask - bid <= 0.2 ? +((bid + ask) / 2).toFixed(4) : null;
}

const answer = (body, status, cache) => Response.json(body, { status, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': cache } });

export async function GET(request) {
  try {
    const asked = new URL(request.url).searchParams;
    const { weeks } = await weekFile('index.json');
    const week = asked.get('week') ?? weeks.at(-1);
    if ([...asked].length > asked.has('week') || !weeks.includes(week)) return answer({ error: 'Only the weeks on the board can be asked for.' }, 400, 'no-store');

    const tickers = tickersIn(await weekFile(`${week}.json`));
    let markets = [];
    // Kalshi reads an empty ticker list as every market, so don't ask.
    if (tickers.length) {
      const r = await fetch(`https://external-api.kalshi.com/trade-api/v2/markets?limit=200&tickers=${tickers.join(',')}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`Kalshi answered ${r.status}`);
      ({ markets } = await r.json());
    }
    return answer({ t: new Date().toISOString(), m: Object.fromEntries(markets.map(m => [m.ticker, price(m)])) }, 200, 'public, max-age=0, s-maxage=10, stale-while-revalidate=20');
  } catch (e) {
    return answer({ error: String(e.message) }, 502, 'no-store');
  }
}
