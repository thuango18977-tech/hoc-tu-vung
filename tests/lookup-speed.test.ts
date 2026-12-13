import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedFetch, clearHttpCache, httpCacheSize, refreshFetch } from '../src/lib/httpcache';
import { findSentences, humanVi, searchCorpus, setCorpus } from '../src/lib/corpus';
import { fetchExample, fetchSentences, translateVi } from '../src/lib/suggest';
import { lookup } from '../src/lib/dictionary';

const PAIRS: [number, string, string][] = [
  [1, 'He made a decision.', 'Anh ấy đã đưa ra quyết định.'],
  [2, 'We have to make a decision about this before tomorrow.', 'Chúng ta phải đưa ra quyết định về việc này trước ngày mai.'],
  [3, 'Decisions are hard.', 'Quyết định thì khó.'],
  [4, 'The decision-maker left.', 'Người ra quyết định đã đi.'],
];

describe('http cache', () => {
  const real = globalThis.fetch;
  let calls = 0;
  beforeEach(async () => {
    calls = 0;
    await clearHttpCache();
    globalThis.fetch = vi.fn(async (u: any) => {
      calls++;
      return String(u).includes('missing') ? new Response('{"title":"No Definitions"}', { status: 404 }) : String(u).includes('boom')
        ? new Response('err', { status: 500 }) : new Response(JSON.stringify({ n: calls }), { status: 200 });
    }) as any;
  });
  afterEach(() => { globalThis.fetch = real; });

  it('answers a repeated request from the cache', async () => {
    const a = await (await cachedFetch('https://x.test/a')).json();
    const b = await (await cachedFetch('https://x.test/a')).json();
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(calls).toBe(1);
    await new Promise(r => setTimeout(r, 20));
    expect(await httpCacheSize()).toBe(1);
  });

  it('shares one call between requests in flight together', async () => {
    await Promise.all([cachedFetch('https://x.test/b'), cachedFetch('https://x.test/b'), cachedFetch('https://x.test/b')]);
    expect(calls).toBe(1);
  });

  it('remembers 404 but not server errors', async () => {
    expect((await cachedFetch('https://x.test/missing')).status).toBe(404);
    await cachedFetch('https://x.test/missing');
    await cachedFetch('https://x.test/boom');
    expect((await cachedFetch('https://x.test/boom')).status).toBe(500);
    expect(calls).toBe(3);
  });

  it('refresh fetches again and stores the new answer', async () => {
    await cachedFetch('https://x.test/c');
    expect(await (await refreshFetch('https://x.test/c')).json()).toEqual({ n: 2 });
    expect(await (await cachedFetch('https://x.test/c')).json()).toEqual({ n: 2 });
  });
});

describe('bundled sentences', () => {
  beforeEach(() => setCorpus(PAIRS));
  afterEach(() => setCorpus(null));

  it('finds whole words (plural too, not a hyphenated compound), medium length first', () => {
    const list = searchCorpus(PAIRS.map(([id, en, vi]) => ({ id, en, vi, low: en.toLowerCase() })), 'decision');
    expect(list.map(x => x.en)).toEqual(['We have to make a decision about this before tomorrow.', 'He made a decision.', 'Decisions are hard.']);
  });

  it('gives the human translation of a known sentence', async () => {
    expect(await humanVi('  he made a  decision. ')).toBe('Anh ấy đã đưa ra quyết định.');
    expect(await translateVi('He made a decision.', () => { throw new Error('no network'); })).toBe('Anh ấy đã đưa ra quyết định.');
  });

  it('fetchExample uses a bundled sentence without the network', async () => {
    const f = vi.fn();
    expect(await fetchExample('make a decision', f as any)).toEqual({ en: PAIRS[1][1], vi: PAIRS[1][2] });
    expect(f).not.toHaveBeenCalled();
  });

  it('fetchSentences asks Tatoeba only when bundled ones are too few, and keeps them if it fails', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ data: [{ text: 'A decision was made.', translations: [] }] })));
    expect((await fetchSentences('decision', f as any, 3)).length).toBe(3);
    expect(f).not.toHaveBeenCalled();
    expect((await fetchSentences('decision', f as any, 4)).map(x => x.en)).toEqual([PAIRS[1][1], PAIRS[0][1], PAIRS[2][1], 'A decision was made.']);
    const down = vi.fn(async () => { throw new Error('offline'); });
    expect((await fetchSentences('decision', down as any, 5)).length).toBe(3);
    expect(await findSentences('nothing here')).toEqual([]);
  });

  it('lookup reports a partial result before the slow sentence API answers', async () => {
    let release!: () => void;
    const slow = new Promise<void>(r => { release = r; });
    const f = vi.fn(async (u: string) => {
      if (u.includes('tatoeba')) { await slow; return new Response(JSON.stringify({ data: [{ text: 'Online decision here.', translations: [] }] })); }
      if (u.includes('dictionaryapi')) return new Response(JSON.stringify([{ meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'a choice' }] }] }]));
      return new Response(JSON.stringify({ parse: { wikitext: '' } }));
    });
    const parts: number[] = [];
    const done = lookup('decision', f as any, r => parts.push(r.examples.length));
    await new Promise(r => setTimeout(r, 10));
    expect(parts).toEqual([3]);
    release();
    const r = await done;
    expect(r.senses[0].en).toEqual(['a choice']);
    expect(r.examples.map(x => x.en)).toEqual([PAIRS[1][1], PAIRS[0][1], PAIRS[2][1], 'Online decision here.']);
  });
});

describe('bundled sentences: inflected phrases', () => {
  const list = [
    [5, 'She made a quick decision yesterday.', 'Cô ấy đã quyết định nhanh hôm qua.'],
    [6, 'They made the decision to leave early.', 'Họ đã quyết định rời đi sớm.'],
    [7, 'You must make a decision now.', 'Bạn phải quyết định ngay bây giờ.'],
    [8, 'Prices rose sharply last year.', 'Giá đã tăng mạnh năm ngoái.'],
  ].map(([id, en, vi]) => ({ id: id as number, en: en as string, vi: vi as string, low: (en as string).toLowerCase() }));

  it('finds inflected forms and changed articles, exact phrase first', () => {
    expect(searchCorpus(list, 'make a decision').map(x => x.en)).toEqual([
      'You must make a decision now.', 'They made the decision to leave early.',
    ]);
    expect(searchCorpus(list, 'rise sharply').map(x => x.en)).toEqual(['Prices rose sharply last year.']);
  });

  it('fetchSentences returns a bundled inflected match without the network', async () => {
    setCorpus(list.map(x => [x.id, x.en, x.vi]));
    const f = vi.fn();
    expect((await fetchSentences('rise sharply', f as any, 1))[0].vi).toBe('Giá đã tăng mạnh năm ngoái.');
    expect(f).not.toHaveBeenCalled();
    setCorpus(null);
  });
});
