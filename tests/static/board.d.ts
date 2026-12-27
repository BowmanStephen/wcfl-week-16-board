// What the board's data looks like, for the type check. Nothing here reaches the page.

interface Team { ab: string; nm: string; logo: string; su: string; all: string; l5: string; avg: number; last: { d: string; op: string; ha: string; n: boolean; sp: number; pf: number; pa: number; m: number; r: string }[] }
/** One game in weeks/<week>.json. Every spread is the home team's. */
interface Game {
  id: string; lg: 'NFL' | 'CFB'; t: string;
  /** Set when the game won't count: canceled, or moved outside the contest's week. */
  off?: 'canceled' | 'postponed';
  /** When the note, injuries, public betting, weather and models were refreshed, if after the week was put together */
  at?: string;
  bowl: string; ven: string; city: string; h: Team; a: Team;
  /** The contest's number for the home side, and what it was on another site. */
  cs: number; ms: number; ho: number; ao: number; tot: number; hml: number; aml: number; open: string;
  /** The side the board leans to and its chance to cover, then the board's own pick if it has one. */
  side: string; p: number; card: { s: string; u: number } | null;
  fpi: (string | number)[]; picks: { w: string; s: string; p: string }[]; note: string; inj: string; roof: string; bn?: string | null;
  wx: { t: number; fl: number; w: number; g: number; pp: number; pr: number } | null; ew: { t: number; g: number; p: number } | null;
  /** The market's number for the home side, the lowest and highest, how many books, and when they were read. */
  mk: number; mk0?: number; rng: number[]; nb: number; bt?: number; books: number[][];
  pub: { t: number; m: number; n: number }; mod: { avg: number; sd: number; top: number; tv: (string | number)[][]; nf: number };
}
type Rung = [spread: number, token: string, paysHome: 0 | 1];
interface Market { s: string; w: string; c: Rung[]; k?: { w: string; c: Rung[] } }
interface Week { id?: string; title: string; season: number; splashAt: string; linesAt: string; polymarketAt: string; polymarketBase: number; kalshiAt: string; games: Game[]; history: Record<string, { k: number; v: number; h: number[][]; c: number[][] }>; markets: Record<string, Market>; kalshi: Record<string, number[]>; bookTeams: Record<string, number>; colors: Record<string, string[]> }
/** A saved pick, once Rules.readPick has checked it. `number` is the one you took it at. A save from an older board can have none, and readPick in index.html fills in the contest's. */
interface Pick_ { side: string; units: number | null; reason: string; number: number | null; at: number | null }
/** A pick in Review. The last four are there once its game is over. */
interface Entry { g: Game; p: Pick_; stage: string; state?: string; margin?: number; good?: boolean | null; outcome?: string | null; k?: { p: number; at: number } | null }
interface Score { a: number; h: number; p?: string; c?: string; end?: boolean; at?: number }

// The page reads fields off whatever was clicked, typed in or focused.
interface EventTarget { closest(q: string): HTMLElement | null; matches(q: string): boolean; getAttribute(n: string): string | null; dataset: DOMStringMap; value: string }
interface Element { dataset: DOMStringMap; focus(o?: FocusOptions): void; value: string; disabled: boolean; hidden: boolean; open: boolean; selectionStart: number; setSelectionRange(a: number, b: number): void; innerText: string }

/** Everything saved for a week. Its picks are read through readPick, which checks them first. */
type Save = Record<string, any>;
