// The scripts the board runs, as plain files, so lint and types can read them. The one inside index.html comes out with its line numbers kept.
const fs = require('node:fs'), path = require('node:path');

// The script written in the page itself, with every other line left blank.
function inline(html) {
  const out = html.replace(/[^\n]/g, ' ').split('');
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) for (let i = 0, at = m.index + '<script>'.length; i < m[1].length; i++) out[at + i] = m[1][i];
  const text = out.join('');
  if (!text.trim()) throw Error('No script found in index.html. If it has moved to a file, add that file to the page instead.');
  return text;
}
// The files the page loads, in order, so a new one is checked as soon as it's used.
const loaded = html => [...html.matchAll(/<script\b[^>]*\bsrc="([^":]+\.js)"/g)].map(m => m[1]);

// Copies them all into one folder.
function unpack(root, to) {
  fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // Node's exports line would make each file a module of its own, and in the page they share one set of names.
  for (const f of loaded(html)) fs.writeFileSync(path.join(to, f), fs.readFileSync(path.join(root, f), 'utf8').replace(/^if \(typeof module .*$/m, ''));
  fs.writeFileSync(path.join(to, 'index.html.js'), inline(html));
}
module.exports = { inline, loaded, unpack };
