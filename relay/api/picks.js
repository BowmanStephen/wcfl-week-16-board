// Your saved picks, in one private file on Vercel Blob. The rules are in lib/picks.js.
import { get, put, head, BlobPreconditionFailedError } from '@vercel/blob';
import { picks } from '../lib/picks.js';

const FILE = 'picks.json';
const strong = etag => etag.replace(/^W\//, ''); // a compressed answer can carry a weak form of the same etag

async function read() {
  const r = await get(FILE, { access: 'private', useCache: false });
  return r && { data: await new Response(r.stream).json(), etag: strong(r.blob.etag) };
}

async function write(text, etag) {
  try {
    const saved = await put(FILE, text, { access: 'private', contentType: 'application/json', ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) });
    return strong(saved.etag);
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) return null;
    // The first save is refused if the other device got there first.
    if (!etag && await head(FILE).catch(() => null)) return null;
    throw e;
  }
}

export const { OPTIONS, GET, PUT } = picks({ key: process.env.PICKS_KEY, read, write });
