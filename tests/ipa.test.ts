import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/lib/db';
import { ensureIpa, fillMissingIpa, findIpa, formatIpa, simplifyIpa } from '../src/lib/ipa';
import type { Word } from '../src/lib/types';

const free: Record<string, unknown> = {
  current: [{ phonetics: [{ text: '/ˈkʌɹənt/', audio: 'x-uk.mp3' }, { text: '/ˈkɝənt/', audio: 'x-us.mp3' }], meanings: [] }],
  digital: [{ phonetics: [{ text: '/ˈdɪd͡ʒɪtl̩/' }], meanings: [] }],
  citizen: [{ phonetics: [{ text: '[ˈsɪɾɪzən]' }, { text: '/ˈsɪtɪzən/' }], meanings: [] }],
  silent: [{ phonetics: [], meanings: [] }],
};
const wiki: Record<string, string> = { silent: '==English==\n* {{IPA|en|/ˈsaɪlənt/}}\n===Adjective===\n' };
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
const net = vi.fn(async (url: any) => {
  const u = new URL(String(url));
  if (u.host === 'api.dictionaryapi.dev') { const k = decodeURIComponent(u.pathname.split('/').pop()!); return free[k] ? json(free[k]) : json({}, 404); }
  return json({ parse: { wikitext: wiki[u.searchParams.get('page')!] ?? '' } });
}) as unknown as typeof fetch;
const word = (term: string, ipa?: string): Word => ({ deckId: 1, term, termKey: term, meaning: 'x', ipa, collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0, updatedAt: 500 });

beforeEach(async () => { await db.words.clear(); });

describe('IPA', () => {
  it('formats and simplifies', () => {
    expect(formatIpa('biːm')).toBe('/biːm/');
    expect(formatIpa(' ')).toBe('');
    expect(simplifyIpa('/ˈkʰʌɹ.ənt/')).toBe('/ˈkʌrənt/');
  });
  it('finds a word: US first, plain before narrow, Wiktionary as fallback, none for unknown', async () => {
    expect(await findIpa('Current', net)).toBe('/ˈkɝənt/');
    expect(await findIpa('to current (n)', net)).toBe('/ˈkɝənt/');
    expect(await findIpa('citizen', net)).toBe('/ˈsɪtɪzən/');
    expect(await findIpa('silent', net)).toBe('/ˈsaɪlənt/');
    expect(await findIpa('zzxq', net)).toBe('');
  });
  it('puts a phrase together from its words, or leaves it out when one is unknown', async () => {
    expect(await findIpa('a digital citizen', net)).toBe('/ə ˈdɪdʒɪtl̩ ˈsɪtɪzən/');
    expect(await findIpa('digital zzxq', net)).toBe('');
  });
  it('saves it on the word without making this copy look newer than an edit elsewhere', async () => {
    const id = await db.words.add(word('current'));
    expect(await ensureIpa((await db.words.get(id))!, net)).toBe('/ˈkɝənt/');
    expect(await db.words.get(id)).toMatchObject({ ipa: '/ˈkɝənt/', updatedAt: 501 });
  });
  it('fills all words that have none and leaves the others alone', async () => {
    await db.words.bulkAdd([word('silent'), word('beam', '/biːm/'), word('zzxq'), word('citizen')]);
    expect(await fillMissingIpa(net, 0)).toBe(2);
    expect((await db.words.toArray()).map(w => w.ipa)).toEqual(['/ˈsaɪlənt/', '/biːm/', undefined, '/ˈsɪtɪzən/']);
  });
  it('stops when offline and tries again later', async () => {
    const down = vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;
    await db.words.bulkAdd(['aa', 'bb', 'cc', 'dd', 'citizen'].map(t => word(t)));
    expect(await fillMissingIpa(down, 0)).toBe(0);
    expect(down).toHaveBeenCalledTimes(6);
    expect(await fillMissingIpa(net, 0)).toBe(1);
  });
});
