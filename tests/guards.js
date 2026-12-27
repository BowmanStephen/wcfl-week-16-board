// Holds the board to the rules in guards/rules.js, in a real browser.
// Run: node tests/guards.js                     every rule
//      node tests/guards.js kickoff record      only the rules with these words in their names
//      node tests/guards.js --root <folder>     another copy of the board
//      node tests/guards.js --json              the findings as data
const { chromium } = require('playwright');
const site = require('./guards/site.js');
const rules = require('./guards/rules.js');

const args = process.argv.slice(2), json = args.includes('--json'), at = args.indexOf('--root'), root = at < 0 ? undefined : args[at + 1];
const words = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i != at + 1));
const names = Object.keys(rules).filter(n => !words.length || words.some(w => n.includes(w)));
if (!names.length) throw Error('No rule has those words in its name');

(async () => {
  const browser = await chromium.launch(), results = {};
  for (const name of names) {
    const found = new Map(), start = Date.now();
    let looked = 0;
    const say = (what, where) => found.set(what, [...(found.get(what) || []), where]);
    const open = async (o = {}) => { const b = await site.open(browser, { ...o, root }), close = b.close; b.close = async () => { for (const e of new Set(b.errors)) say('A script error', e); await close() }; return b };
    try { await rules[name]({ open, say, saw: n => looked += n }) } catch (e) { say('The rule stopped', e.stack.split('\n').slice(0, 4).join(' ').slice(0, 500)) }
    if (!looked) say('The rule found nothing to look at', 'Something it looks for has been renamed. Update tests/guards/rules.js');
    results[name] = Object.fromEntries(found);
    if (json) continue;
    console.log(`${found.size ? 'FAIL' : 'ok  '} ${name} (${looked} looked at, ${Math.round((Date.now() - start) / 1000)}s)`);
    for (const [what, L] of found) { console.log(`     ${what}`); for (const w of [...new Set(L)].slice(0, 5)) console.log(`       ${w}`); if (new Set(L).size > 5) console.log(`       and ${new Set(L).size - 5} more`) }
  }
  await browser.close();
  if (json) console.log(JSON.stringify(results));
  process.exitCode = Object.values(results).some(r => Object.keys(r).length) ? 1 : 0;
})();
