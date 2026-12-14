import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { countMissing, exampleItems, fillWordExamples, mergeExamples, missingItems, recentlyNotFound } from '../src/lib/examples';
import type { Word } from '../src/lib/types';

beforeEach(async () => { await db.delete(); await db.open(); localStorage.clear(); });

const base = (extra: Partial<Word> = {}): Word => ({
  deckId: 1, term: 'carry', termKey: 'carry', meaning: 'mang', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 1, ...extra,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Fake network: Tatoeba sentences by quoted query, Google translations by text. */
function net(sentences: Record<string, { text: string; vi?: string }[]>, vi: Record<string, string>) {
  return (async (url: string) => {
    const u = new URL(String(url));
    if (u.host === 'api.tatoeba.org') {
      const q = (u.searchParams.get('q') ?? '').replace(/"/g, '');
      return json({ data: (sentences[q] ?? []).map(s => ({ text: s.text, translations: s.vi ? [[{ lang: 'vie', text: s.vi }]] : [] })) });
    }
    if (u.host === 'translate.googleapis.com') return json([[[vi[u.searchParams.get('q') ?? ''] ?? '', 'x']]]);
    return json({ responseStatus: 200, responseData: { translatedText: '' } });
  }) as unknown as typeof fetch;
}

describe('exampleItems / missingItems', () => {
  it('lists collocations, phrasal verbs and single-word forms', () => {
    const w = base({ collocations: [{ phrase: 'carry out', meaning: '' }, { phrase: 'carry weight', meaning: '' }], forms: [{ word: 'carrier', pos: 'noun', meaning: '' }, { word: 'carry-on bag', pos: 'noun', meaning: '' }] });
    expect(exampleItems(w).map(({ kind, phrase }) => ({ kind, phrase }))).toEqual([{ kind: 'pv', phrase: 'carry out' }, { kind: 'coll', phrase: 'carry weight' }, { kind: 'form', phrase: 'carrier' }]);
    const withEx = { ...w, examples: [{ en: 'They carried out the test.', vi: '' }] };
    expect(missingItems(withEx).map(i => i.phrase)).toEqual(['carry weight', 'carrier']);
    expect(countMissing([withEx])).toEqual({ items: 2, translations: 1, negative: 0, words: 1 });
  });
});

describe('fillWordExamples', () => {
  it('adds a sentence per missing item and translates sentences without Vietnamese', async () => {
    const id = await db.words.add(base({
      collocations: [{ phrase: 'carry out', meaning: 'tiến hành' }, { phrase: 'carry weight', meaning: 'có trọng lượng' }],
      forms: [{ word: 'carrier', pos: 'noun', meaning: 'hãng vận chuyển' }],
      examples: [{ en: 'Carry the box.', vi: '' }],
    }));
    const f = net(
      { 'carry out': [{ text: 'We carry out tests every day.', vi: 'Chúng tôi tiến hành kiểm tra mỗi ngày.' }], carrier: [{ text: 'The carrier lost my bag.' }] },
      { 'The carrier lost my bag.': 'Hãng vận chuyển làm mất túi của tôi.', 'Carry the box.': 'Mang cái hộp.' },
    );
    const r = await fillWordExamples(id, f);
    expect(r).toMatchObject({ added: 2, translated: 1 });
    const w = (await db.words.get(id))!;
    expect(w.examples).toEqual([
      { en: 'Carry the box.', vi: 'Mang cái hộp.' },
      { en: 'We carry out tests every day.', vi: 'Chúng tôi tiến hành kiểm tra mỗi ngày.' },
      { en: 'The carrier lost my bag.', vi: 'Hãng vận chuyển làm mất túi của tôi.' },
    ]);
    // "carry weight" had no sentence: remembered, so it is not counted or searched again this week.
    expect(recentlyNotFound('carry weight')).toBe(true);
    expect(missingItems(w)).toEqual([]);
    expect(missingItems(w, true).map(i => i.phrase)).toEqual(['carry weight']);
  });
  it('does not mark an item as having no sentence when the network fails', async () => {
    const id = await db.words.add(base({ collocations: [{ phrase: 'carry on', meaning: '' }] }));
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await fillWordExamples(id, f)).toMatchObject({ added: 0, translated: 0 });
    expect(recentlyNotFound('carry on')).toBe(false);
  });
});

describe('mergeExamples', () => {
  it('keeps local edits, fills Vietnamese and appends new sentences', () => {
    const local = [{ en: 'A.', vi: '' }, { en: 'B.', vi: 'b sửa' }];
    const stored = [{ en: 'A.', vi: 'a' }, { en: 'B.', vi: 'b' }, { en: 'C.', vi: 'c' }];
    expect(mergeExamples(local, stored)).toEqual([{ en: 'A.', vi: 'a' }, { en: 'B.', vi: 'b sửa' }, { en: 'C.', vi: 'c' }]);
  });
});
