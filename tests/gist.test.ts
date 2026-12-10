import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '../src/lib/db';
import { connectGist, getGistConfig, syncGist } from '../src/lib/gist';

/** A fake GitHub gist API holding one gist in memory. */
function fakeGitHub() {
  const gists: Record<string, { files: Record<string, { content: string }> }> = {};
  const calls: string[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url.replace('https://api.github.com', '')}`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes('/gists?')) return json(Object.entries(gists).map(([id, g]) => ({ id, files: g.files })));
    if (method === 'POST') { gists.g1 = JSON.parse(init.body as string); return json({ id: 'g1' }); }
    const id = url.split('/gists/')[1];
    if (method === 'PATCH') { Object.assign(gists[id].files, JSON.parse(init.body as string).files); return json({ id }); }
    return json({ id, files: Object.fromEntries(Object.entries(gists[id].files).map(([k, f]) => [k, { ...f, truncated: false }])) });
  });
  return { gists, calls, fetchMock };
}

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open(); });

describe('gist sync', () => {
  it('creates the gist on the first device, then the second device finds it and both end up with all words', async () => {
    const gh = fakeGitHub();
    vi.stubGlobal('fetch', gh.fetchMock);
    // Device A
    localStorage.setItem('device-id', 'A');
    const d = await db.decks.add({ name: 'Main', createdAt: 1 });
    await db.words.add({ deckId: d, term: 'force', termKey: 'force', meaning: 'lực', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 1 });
    expect(await connectGist(' tok ')).toBe('created');
    expect(getGistConfig()).toEqual({ token: 'tok', gistId: 'g1' });

    // Device B (fresh browser)
    localStorage.clear(); await db.delete(); await db.open();
    localStorage.setItem('device-id', 'B');
    const d2 = await db.decks.add({ name: 'Main', createdAt: 1 });
    await db.words.add({ deckId: d2, term: 'beam', termKey: 'beam', meaning: 'dầm', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 1 });
    expect(await connectGist('tok')).toBe('found');
    const r = await syncGist();
    expect(r.added).toBe(1);
    expect(r.uploaded).toBe(true);
    expect((await db.words.toArray()).map(w => w.term).sort()).toEqual(['beam', 'force']);
    const stored = JSON.parse(gh.gists.g1.files['hoc-tu-vung-sync.json'].content);
    expect(stored.tables.words.map((w: { term: string }) => w.term).sort()).toEqual(['beam', 'force']);

    // Nothing changed: no upload.
    gh.calls.length = 0;
    const again = await syncGist();
    expect(again.uploaded).toBe(false);
    expect(gh.calls.filter(c => c.startsWith('PATCH'))).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});
