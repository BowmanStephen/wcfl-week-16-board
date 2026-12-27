const { test } = require('node:test');
const assert = require('node:assert/strict');
const { merge } = require('../sync.js');

const KEY = 'k'.repeat(40);
const week = saved => ({ 16: saved });

test('a change here is sent, and everything else comes from the file', () => {
  const base = week({ 'pick:1': 'CAR', 'pick:2': 'KC' });
  assert.deepEqual(merge(base, week({ 'pick:1': 'PIT', 'pick:2': 'KC' }), week({ 'pick:1': 'CAR', 'pick:2': 'SF', 'pick:3': 'TEN' })), week({ 'pick:1': 'PIT', 'pick:2': 'SF', 'pick:3': 'TEN' }));
});

test('a pick removed on either device stays removed', () => {
  const base = week({ 'pick:1': 'CAR', 'pick:2': 'KC' });
  assert.deepEqual(merge(base, week({ 'pick:2': 'KC' }), base), week({ 'pick:2': 'KC' }));
  assert.deepEqual(merge(base, base, week({ 'pick:2': 'KC' })), week({ 'pick:2': 'KC' }));
});

test('a week this device has lost or never opened is left alone', () => {
  const base = { 16: { 'pick:1': 'CAR' }, 17: { 'pick:9': 'SF' } };
  assert.deepEqual(merge(base, {}, base), base);
});

test('a newly linked device adds its picks and overwrites none', () => {
  assert.deepEqual(merge(null, week({ 'pick:1': 'PIT', 'pick:2': 'KC' }), week({ 'pick:1': 'CAR' })), week({ 'pick:1': 'CAR', 'pick:2': 'KC' }));
});

test('the later of two kickoff prices is kept', () => {
  const early = { home: .5, at: 100 }, late = { home: .6, at: 200 };
  assert.deepEqual(merge({}, week({ 'kick:1': early }), week({ 'kick:1': late })), week({ 'kick:1': late }));
  assert.deepEqual(merge({}, week({ 'kick:1': late }), week({ 'kick:1': early })), week({ 'kick:1': late }));
  assert.deepEqual(merge({}, week({ 'lean:1': early }), week({ 'lean:1': late })), week({ 'lean:1': late }));
});

// The file, held in memory, with a new etag for every save.
async function relay(key = KEY) {
  const { picks } = await import('../relay/lib/picks.js');
  const file = { text: null, etag: null, touched: 0 };
  const api = picks({
    key,
    read: async () => { file.touched++; return file.text && { data: JSON.parse(file.text), etag: file.etag } },
    write: async (text, etag) => { file.touched++; if (etag != file.etag) return null; file.text = text; return file.etag = String(Number(file.etag) + 1) },
  });
  const ask = (method, body, given = KEY) => api[method](new Request('https://relay.test/api/picks', { method, headers: given == null ? {} : { Authorization: 'Bearer ' + given }, body }));
  return { file, ask };
}

test('the key is needed, and nothing is read without it', async () => {
  const { file, ask } = await relay();
  for (const wrong of [null, '', 'nope', KEY + 'k']) for (const [method, body] of [['GET'], ['PUT', '{}']]) assert.equal((await ask(method, body, wrong)).status, 401);
  assert.equal(file.touched, 0);
  for (const unset of [undefined, '', 'short']) assert.equal((await (await relay(unset)).ask('GET', undefined, unset ?? '')).status, 401);
});

test('saves, reads back, and refuses a save made from an old copy', async () => {
  const { ask } = await relay();
  assert.deepEqual(await (await ask('GET')).json(), { data: {}, etag: null });
  assert.equal((await ask('PUT', JSON.stringify({ data: week({ a: 1 }), etag: null }))).status, 200);
  assert.deepEqual(await (await ask('GET')).json(), { data: week({ a: 1 }), etag: '1' });
  assert.equal((await ask('PUT', JSON.stringify({ data: week({}), etag: null }))).status, 409);
  assert.equal((await ask('PUT', JSON.stringify({ data: week({ a: 2 }), etag: '1' }))).status, 200);
});

test('only saved picks can be saved', async () => {
  const { file, ask } = await relay();
  for (const bad of ['', 'nope', '[]', '{}', '{"data":[],"etag":null}', '{"data":{"16":1},"etag":null}', '{"data":{"../x":{}},"etag":null}', '{"data":{}}']) assert.equal((await ask('PUT', bad)).status, 400, bad);
  assert.equal((await ask('PUT', 'x'.repeat(500_001))).status, 413);
  assert.equal(file.touched, 0);
});
