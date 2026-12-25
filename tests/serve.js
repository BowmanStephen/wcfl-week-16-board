// Serves the board to a test browser from this folder. `files` replaces files by name: text to serve instead, or null to refuse.
// Anything outside the board is refused, so a test never reaches a real feed.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const HOST = 'http://board.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };

module.exports = {
  HOST,
  serve: (context, files = {}) => context.route('**/*', route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1) || 'index.html', contentType = TYPES[path.extname(name)];
    if (url.origin != HOST || files[name] === null) return route.abort();
    const file = path.join(root, name), body = files[name] ?? (fs.existsSync(file) ? fs.readFileSync(file) : null);
    return body == null ? route.fulfill({ status: 404 }) : route.fulfill({ body, contentType });
  }),
};
