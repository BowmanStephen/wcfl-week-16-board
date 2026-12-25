import { createHash, timingSafeEqual } from 'node:crypto';

// The rules for the one private file that shares picks between the owner's devices. api/picks.js connects it to storage.
//   GET             -> {data, etag}          etag is null until something is saved
//   PUT {data, etag} -> {etag}, or 409 if the file changed since that etag
// Both need `Authorization: Bearer <PICKS_KEY>`. Nothing touches storage without it.
const BOARD = 'https://bowmanstephen.github.io';
const LONGEST = 500_000;
const CORS = { 'Access-Control-Allow-Origin': BOARD, 'Cache-Control': 'no-store' };

const digest = s => createHash('sha256').update(s).digest();
const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isWeeks = x => plain(x) && Object.entries(x).every(([name, week]) => /^[\w-]{1,20}$/.test(name) && plain(week));
const answer = (body, status = 200) => Response.json(body, { status, headers: CORS });

// read() -> {data, etag} or null. write(text, etag or null) -> the new etag, or null if the file had changed.
export function picks({ key, read, write }) {
  const guard = then => async request => {
    const given = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    if (!key || key.length < 32 || !timingSafeEqual(digest(given), digest(key))) return answer({ error: 'That key is not right.' }, 401);
    try { return await then(request) } catch (e) {
      console.error(e);
      return answer({ error: 'The saved picks could not be reached.' }, 502);
    }
  };
  return {
    OPTIONS: () => new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' } }),
    GET: guard(async () => answer(await read() ?? { data: {}, etag: null })),
    PUT: guard(async request => {
      const text = await request.text();
      if (text.length > LONGEST) return answer({ error: 'Too much to save.' }, 413);
      let body;
      try { body = JSON.parse(text) } catch { return answer({ error: 'Not JSON.' }, 400) }
      if (!isWeeks(body?.data) || !(body.etag === null || typeof body.etag === 'string')) return answer({ error: 'Not saved picks.' }, 400);
      const etag = await write(JSON.stringify(body.data), body.etag);
      return etag ? answer({ etag }) : answer({ error: 'Changed on another device.' }, 409);
    }),
  };
}
