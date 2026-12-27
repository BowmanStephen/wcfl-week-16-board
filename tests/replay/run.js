// Runs today's rules on old copies of the board, to see which past bugs they'd have stopped.
// A bug is caught when its rule finds something on the board before the fix that it doesn't find on the board with the fix.
// It takes about half an hour, so it isn't part of npm test. Run it after changing tests/guards/.
// Run: node tests/replay/run.js             every bug
//      node tests/replay/run.js undo size   only the bugs with these words in their names
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFile, execFileSync } = require('node:child_process');
const repo = path.join(__dirname, '../..'), words = process.argv.slice(2).map(w => w.toLowerCase());
const all = require('./bugs.js').filter(b => !words.length || words.some(w => b.bug.toLowerCase().includes(w)));
const bugs = all.filter(b => b.rule), folder = fs.mkdtempSync(path.join(os.tmpdir(), 'old-boards-')), found = {};

// One old board can hold several bugs, so each rule runs once on each board.
const jobs = [...new Set(bugs.flatMap(b => [b.before, b.fixed].map(commit => JSON.stringify([commit, b.rule]))))];
for (const commit of new Set(bugs.flatMap(b => [b.before, b.fixed]))) {
  const to = path.join(folder, commit), tar = to + '.tar'; fs.mkdirSync(to);
  execFileSync('git', ['archive', '-o', tar, commit], { cwd: repo }); execFileSync('tar', ['-xf', tar, '-C', to]);
}

const check = job => new Promise(done => {
  const [commit, rule] = JSON.parse(job);
  execFile(process.execPath, ['tests/guards.js', rule, '--root', path.join(folder, commit), '--json'], { cwd: repo, timeout: 10 * 60e3, maxBuffer: 1e8 }, (error, out) => {
    try { found[job] = Object.entries(JSON.parse(out)[rule]).flatMap(([what, where]) => where.map(w => `${what}: ${w}`)) } catch { console.log(`Couldn't run "${rule}" on ${commit}: ${error?.message.slice(0, 200)}`); process.exitCode = 1; found[job] = null }
    done();
  });
});

(async () => {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.max(1, os.availableParallelism() - 1) }, async () => { for (let job; (job = queue.shift());) await check(job) }));
  let caught = 0;
  for (const b of all) {
    if (!b.rule) { console.log(`${b.test ? 'test  ' : 'missed'} ${b.bug}${b.test ? ` (tests/${b.test} holds the data to it)` : ''}`); continue }
    const [old, now] = [b.before, b.fixed].map(commit => found[JSON.stringify([commit, b.rule])]), only = old && now && old.find(f => b.finds.test(f) && !now.includes(f));
    if (only) caught++;
    console.log(`${only ? 'caught' : 'missed'} ${b.bug}${only ? `\n         ${only.slice(0, 160)}` : ''}`);
  }
  const data = all.filter(b => b.test).length;
  console.log(`\n${caught} of ${all.length} caught by the page rules, ${data} by a test of the week's data, ${all.length - caught - data} missed`);
  fs.rmSync(folder, { recursive: true, force: true });
})();
