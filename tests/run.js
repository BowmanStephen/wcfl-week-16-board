// Runs every check there is, several at a time. A new file in tests/ is picked up by itself, so none can be left out.
// Run: npm test                        everything
//      npm test -- lint types card     only the checks with these words in their names
//      npm test -- --part 1/4          one of four even shares, for running them on four machines
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawn } = require('node:child_process');

const root = path.join(__dirname, '..'), args = process.argv.slice(2), at = args.indexOf('--part');
const [part, parts] = at < 0 ? [1, 1] : args[at + 1].split('/').map(Number), words = args.filter((a, i) => at < 0 || i != at && i != at + 1);

const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !['run.js', 'guards.js'].includes(f));
const isTool = f => fs.readFileSync(path.join(__dirname, f), 'utf8').includes('module.exports'); // shared by the tests, not one itself
const checks = [
  ['lint', ['node_modules/eslint/bin/eslint.js', '.']],
  ['types', ['tests/static/types.js']],
  ['unit tests', ['--test', ...files.filter(f => f.endsWith('.test.js')).map(f => 'tests/' + f)]],
  ...Object.keys(require('./guards/rules.js')).map(name => ['guard: ' + name, ['tests/guards.js', name]]),
  ...files.filter(f => !f.endsWith('.test.js') && !isTool(f)).map(f => ['test: ' + f.replace('.js', ''), ['tests/' + f]]),
  ['practice Sunday', ['tests/practice/run.js']],
];
if (part < 1 || part > parts || !Number.isInteger(parts)) throw Error('--part needs something like 1/4');
const mine = checks.filter(([name], i) => i % parts == part - 1 && (!words.length || words.some(w => name.includes(w))));
if (!mine.length) throw Error('No check has those words in its name');

function run([name, command]) {
  const start = Date.now();
  return new Promise(done => {
    const child = spawn(process.execPath, command, { cwd: root, timeout: 10 * 60e3 });
    let out = '';
    child.stdout.on('data', d => out += d); child.stderr.on('data', d => out += d);
    child.on('close', code => {
      // A test that prints FAIL has failed, even if it forgets to say so when it ends.
      const failed = code !== 0 || /^FAIL/m.test(out);
      console.log(`${failed ? 'FAIL' : 'ok  '} ${name} (${Math.round((Date.now() - start) / 1000)}s)`);
      if (failed) console.log(out.split('\n').filter(l => !/^ok /.test(l)).slice(0, 80).map(l => '     ' + l).join('\n') + (code === null ? '\n     stopped after ten minutes' : ''));
      done(failed && name);
    });
  });
}

(async () => {
  const queue = [...mine], failed = [];
  await Promise.all(Array.from({ length: Math.max(1, Math.min(3, os.availableParallelism() - 1)) }, async () => { for (let c; (c = queue.shift());) { const f = await run(c); if (f) failed.push(f) } }));
  console.log(failed.length ? `\n${failed.length} of ${mine.length} failed. To run them again: npm test -- ${failed.map(f => `"${f}"`).join(' ')}` : `\nAll ${mine.length} passed`);
  process.exitCode = failed.length ? 1 : 0;
})();
