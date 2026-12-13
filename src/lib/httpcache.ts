/**
 * A fetch that remembers answers: every GET to the free dictionary / sentence / translation APIs is kept in IndexedDB
 * (its own database "vocab-cache", not part of backup or sync), so a word looked up once opens instantly next time,
 * also offline. Requests for the same URL that are in flight together share one network call.
 */
import Dexie, { type Table } from 'dexie';

interface Entry { url: string; status: number; body: string; at: number }

class CacheDB extends Dexie {
  http!: Table<Entry, string>;
  constructor() {
    super('vocab-cache');
    this.version(1).stores({ http: 'url,at' });
  }
}

let cdb: CacheDB | null = null;
const getDb = () => (cdb ??= new CacheDB());

const DAY = 864e5;
/** How long an answer stays fresh. Dictionaries and translations hardly change. */
export const CACHE_TTL = 60 * DAY;
const MAX_ENTRIES = 5000;

const memory = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry>>();

const toResponse = (e: Entry) => new Response(e.body, { status: e.status, headers: { 'content-type': 'application/json' } });
// 404 means "no such word" (dictionaryapi.dev): worth remembering too.
const keep = (status: number) => (status >= 200 && status < 300) || status === 404;

async function readDb(url: string): Promise<Entry | undefined> {
  try { return await getDb().http.get(url); } catch { return undefined; }
}
async function writeDb(e: Entry) {
  try {
    await getDb().http.put(e);
    if (Math.random() < 0.02) await prune();
  } catch { /* storage full or blocked: work without the cache */ }
}

/** Removes stale entries and, past the limit, the oldest ones. */
export async function prune(now = Date.now()) {
  const t = getDb().http;
  await t.where('at').below(now - CACHE_TTL).delete();
  const n = await t.count();
  if (n > MAX_ENTRIES) await t.orderBy('at').limit(n - MAX_ENTRIES).delete();
}

export async function clearHttpCache() {
  memory.clear();
  try { await getDb().http.clear(); } catch { /* ignore */ }
}

export async function httpCacheSize(): Promise<number> {
  try { return await getDb().http.count(); } catch { return 0; }
}

/** Drop-in for fetch(url) on GET requests. Network errors are thrown as usual; other statuses pass through uncached.
 *  With `refresh`, the stored answer is ignored and replaced by a new one (the "Tra lại" button). */
function makeCachedFetch(refresh: boolean): typeof fetch {
  return async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if ((init?.method ?? 'GET').toUpperCase() !== 'GET') return fetch(input, init);
  const now = Date.now();
  const mem = refresh ? undefined : memory.get(url);
  if (mem && now - mem.at < CACHE_TTL) return toResponse(mem);
  let p = refresh ? undefined : inflight.get(url);
  if (!p) {
    p = (async () => {
      const hit = refresh ? undefined : await readDb(url);
      if (hit && now - hit.at < CACHE_TTL) { memory.set(url, hit); return hit; }
      const r = await fetch(input, init);
      const e: Entry = { url, status: r.status, body: await r.text(), at: Date.now() };
      if (keep(r.status)) { memory.set(url, e); void writeDb(e); }
      return e;
    })().finally(() => inflight.delete(url));
    inflight.set(url, p);
  }
  return toResponse(await p);
  };
}

export const cachedFetch = makeCachedFetch(false);
export const refreshFetch = makeCachedFetch(true);
