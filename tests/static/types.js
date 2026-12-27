// Checks the board's types with TypeScript, straight from the JavaScript. What a week file and a save hold is written down in board.d.ts.
// Run: node tests/static/types.js [folder of another copy]
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const { unpack } = require('./page.js');

const root = path.resolve(process.argv[2] || path.join(__dirname, '../..')), to = path.join(__dirname, '../../node_modules/.cache/board-types');
unpack(root, to);
fs.copyFileSync(path.join(__dirname, 'board.d.ts'), path.join(to, 'board.d.ts'));
fs.writeFileSync(path.join(to, 'tsconfig.json'), JSON.stringify({ compilerOptions: { allowJs: true, checkJs: true, noEmit: true, strict: false, skipLibCheck: true, target: 'es2024', module: 'preserve', moduleDetection: 'legacy', lib: ['es2024', 'dom', 'dom.iterable'], types: [] }, include: ['*.js', '*.d.ts'] }));
const tsc = path.join(__dirname, '../../node_modules/typescript/bin/tsc'), r = spawnSync(process.execPath, [tsc, '-p', to, '--pretty', 'false'], { encoding: 'utf8', cwd: to });
const text = (r.stdout + r.stderr).replaceAll('index.html.js', 'index.html').trim();
console.log(text || 'Types are right');
process.exitCode = r.status || 0;
