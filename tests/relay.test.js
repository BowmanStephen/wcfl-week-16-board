const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const week16 = require('../weeks/16.json');

const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch });

// Each test gets a fresh copy of the relay, because it remembers week files between calls.
let copy = 0, asked, files, kalshi;
const load = () => import(`../relay/api/kalshi.js?copy=${copy++}`);
const ask = (relay, query = '') => relay.GET(new Request('https://relay.test/api/kalshi' + query));
const toKalshi = () => asked.filter(u => u.startsWith('https://external-api.kalshi.com/'));

beforeEach(() => {
  asked = [];
  files = { 'index.json': { weeks: ['16'] }, '16.json': week16 };
  kalshi = url => Response.json({ markets: new URL(url).searchParams.get('tickers').split(',').map(ticker => ({ ticker, yes_bid_dollars: '0.40', yes_ask_dollars: '0.44' })) });
  globalThis.fetch = async url => {
    asked.push(url);
    if (url.startsWith('https://external-api.kalshi.com/')) return kalshi(url);
    const file = files[url.split('/weeks/')[1]];
    return file ? Response.json(file) : new Response('', { status: 404 });
  };
});

test('Week 16 answers with a price for every market in its file', async () => {
  const r = await ask(await load());
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const { t, m } = await r.json();
  assert.ok(Date.parse(t));
  assert.equal(Object.keys(m).length, 57);
  assert.equal(m['KXNFLGAME-26DEC27CARPIT-CAR'], 0.42);
});

test('a new week needs only its file', async () => {
  files['index.json'] = { weeks: ['16', '17'] };
  files['17.json'] = { markets: { 1: { k: { w: 'KXNFLGAME-NEW-A', c: [[1.5, 'KXNFLSPREAD-NEW-A2', 0]] } }, 2: {} } };
  const relay = await load();
  assert.deepEqual(Object.keys((await (await ask(relay)).json()).m), ['KXNFLGAME-NEW-A', 'KXNFLSPREAD-NEW-A2']);
  assert.equal(Object.keys((await (await ask(relay, '?week=16')).json()).m).length, 57);
});

test('anything outside the week files is refused, and Kalshi is never asked', async () => {
  const relay = await load();
  for (const q of ['?week=99', '?week=', '?week=../../x', '?tickers=KXOTHER', '?week=16&tickers=KXOTHER', '?week=16&week=16']) {
    assert.equal((await ask(relay, q)).status, 400, q);
  }
  assert.deepEqual(toKalshi(), []);
});

test('a week with no Kalshi markets gives no prices and does not ask for all of them', async () => {
  files['16.json'] = { markets: { 1: {} } };
  const r = await ask(await load());
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).m, {});
  assert.deepEqual(toKalshi(), []);
});

test('Kalshi being down is an error that is not kept', async () => {
  kalshi = () => new Response('', { status: 503 });
  const r = await ask(await load());
  assert.equal(r.status, 502);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('settled and thin markets', async () => {
  const { price } = await load();
  assert.equal(price({ result: 'yes' }), 1);
  assert.equal(price({ result: 'no' }), 0);
  assert.equal(price({ yes_bid_dollars: '0.10', yes_ask_dollars: '0.90' }), null);
  assert.equal(price({ yes_bid_dollars: '0', yes_ask_dollars: '0' }), null);
});
