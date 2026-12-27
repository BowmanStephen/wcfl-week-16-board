// Serves the board to a test browser from this folder. `files` replaces files by name: text to serve instead, or null to refuse.
// Anything outside the board is refused, so a test never reaches a real feed.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const HOST = 'http://board.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };

// Go to a view the way a person does: its place first, then its filter.
const PLACE = { watch: 'watch', card: 'card', review: 'card' };
async function go(page, view, press = 'click') {
  await page.locator(`[data-place=${PLACE[view] || 'find'}]`)[press]();
  if (view == 'review') return page.evaluate(() => visit('review')); // its button is only there once a game has ended
  if (await page.locator(`#sub [data-f=${view}]`).count()) await page.locator(`#sub [data-f=${view}]`)[press]();
}

// The board ignores presses for a moment after things move. Wait for that instead of guessing how long.
const settle = page => page.waitForFunction(() => !bounced());

module.exports = {
  HOST,
  go,
  settle,
  serve: (context, files = {}) => context.route('**/*', route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1) || 'index.html', contentType = TYPES[path.extname(name)];
    if (url.origin != HOST || files[name] === null) return route.abort();
    const file = path.join(root, name), body = files[name] ?? (fs.existsSync(file) ? fs.readFileSync(file) : null);
    return body == null ? route.fulfill({ status: 404 }) : route.fulfill({ body, contentType });
  }),
};
