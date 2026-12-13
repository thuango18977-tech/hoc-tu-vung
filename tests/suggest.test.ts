import { describe, it, expect } from 'vitest';
import { addPicked, buildSuggestions, fetchExample, fetchSuggestions, looksVietnamese, pickExample, translateVi } from '../src/lib/suggest';

const before = [
  { word: 'the', score: 209853, tags: ['adv'] }, { word: 'a', score: 80375, tags: ['n', 'adj'] },
  { word: 'full', score: 18254, tags: ['adj', 'n'] }, { word: 'heavy', score: 13938, tags: ['adj'] },
  { word: 'its', score: 9882, tags: ['n'] }, { word: 'maximum', score: 9451, tags: ['adj', 'n'] },
  { word: 'under', score: 8593, tags: ['adv', 'adj'] }, { word: 'his', score: 50, tags: ['n'] },
  { word: 'Smith', score: 40, tags: ['prop'] }, { word: '.', score: 30 },
];
const after = [{ word: 'of', score: 9999, tags: ['v'] }, { word: 'capacity', score: 5000, tags: ['n'] }, { word: 'loads', score: 4000, tags: ['n'] }];

describe('buildSuggestions', () => {
  it('drops function words and ranks by bigram frequency', () => {
    const s = buildSuggestions('load', before, after).map(x => x.phrase);
    expect(s).toEqual(['full load', 'heavy load', 'maximum load', 'under load', 'load capacity']);
  });
  it('respects max', () => expect(buildSuggestions('load', before, after, 2)).toHaveLength(2));
});

describe('pickExample', () => {
  it('prefers a sentence with a Vietnamese translation', () => {
    const ex = pickExample('heavy load', [
      { text: 'He panted under a heavy load.' },
      { text: 'The heavy load broke the old wooden bridge in half yesterday.', translations: [{ text: 'Tải nặng làm gãy cầu.', lang: 'vie' }] },
    ]);
    expect(ex).toEqual({ en: 'The heavy load broke the old wooden bridge in half yesterday.', vi: 'Tải nặng làm gãy cầu.' });
  });
  it('ignores sentences that do not contain the phrase', () => {
    expect(pickExample('heavy load', [{ text: 'It is heavy.' }])).toBeNull();
  });
});

const res = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

describe('fetchers', () => {
  it('fetchSuggestions queries Datamuse before/after', async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return res(u.includes('rel_bgb') ? before : after); }) as typeof fetch;
    const s = await fetchSuggestions('load', f);
    expect(urls.every(u => u.startsWith('https://api.datamuse.com/'))).toBe(true);
    expect(s[0].phrase).toBe('full load');
  });
  it('fetchExample uses one request and prefers a Vietnamese translation', async () => {
    let calls = 0;
    const f = (async () => { calls++; return res({ data: [
      { text: 'He panted under a heavy load.', translations: [{ text: 'Il haletait.', lang: 'fra' }] },
      { text: 'A heavy load.', translations: [{ text: 'Một tải nặng.', lang: 'vie' }] },
    ] }); }) as typeof fetch;
    expect(await fetchExample('heavy load', f)).toEqual({ en: 'A heavy load.', vi: 'Một tải nặng.' });
    expect(calls).toBe(1);
  });
  it('fetchExample returns null on network error', async () => {
    const f = (async () => { throw new Error('offline'); }) as typeof fetch;
    expect(await fetchExample('x y', f)).toBeNull();
  });
  it('translateVi returns empty on quota warning', async () => {
    const f = (async () => res({ responseStatus: 200, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' } })) as typeof fetch;
    expect(await translateVi('heavy load', f)).toBe('');
    const g = (async () => res({ responseStatus: 200, responseData: { translatedText: 'tải trọng lớn' } })) as typeof fetch;
    expect(await translateVi('heavy load', g)).toBe('tải trọng lớn');
  });
});

describe('translateVi sources', () => {
  const route = (google: unknown, mymemory: unknown) => (async (url: string) =>
    res(String(url).includes('translate.googleapis.com') ? google : mymemory)) as unknown as typeof fetch;
  it('uses Google first and joins its segments', async () => {
    const f = route([[['Vòng tròn ', 'Inner '], ['thân cận', 'circle']]], { responseStatus: 200, responseData: { translatedText: 'x' } });
    expect(await translateVi('inner circle', f)).toBe('Vòng tròn thân cận');
  });
  it('falls back to MyMemory when Google fails', async () => {
    const f = route({ error: 1 }, { responseStatus: 200, responseData: { translatedText: 'vòng luẩn quẩn' } });
    expect(await translateVi('vicious circle', f)).toBe('vòng luẩn quẩn');
  });
  it('rejects answers that are not Vietnamese (e.g. "Description") or echo the input', async () => {
    expect(await translateVi('inner circle', route(null, { responseStatus: 200, responseData: { translatedText: 'Description' } }))).toBe('');
    expect(await translateVi('inner circle', route([[['inner circle', 'inner circle']]], { responseStatus: 200, responseData: { translatedText: 'inner circle' } }))).toBe('');
  });
  it('looksVietnamese', () => {
    expect(looksVietnamese('thế kỷ XX')).toBe(true);
    expect(looksVietnamese('đi')).toBe(true);
    expect(looksVietnamese('khoan dung')).toBe(true);
    expect(looksVietnamese('Inner circle')).toBe(false);
    expect(looksVietnamese('Description')).toBe(false);
    expect(looksVietnamese('')).toBe(false);
  });
});

describe('addPicked', () => {
  it('replaces empty rows, skips duplicates', () => {
    const w = { collocations: [{ phrase: '', meaning: '' }], examples: [] };
    const a = addPicked(w, { phrase: 'heavy load', meaning: 'tải nặng' }, { en: 'A heavy load.', vi: '' });
    expect(a.collocations).toEqual([{ phrase: 'heavy load', meaning: 'tải nặng' }]);
    expect(a.examples).toHaveLength(1);
    const b = addPicked({ collocations: a.collocations!, examples: a.examples! }, { phrase: 'Heavy load', meaning: '' }, { en: 'a heavy load.', vi: '' });
    expect(b.collocations).toHaveLength(1);
    expect(b.examples).toHaveLength(1);
  });
});
