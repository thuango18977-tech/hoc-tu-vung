/**
 * Phonetic transcription (IPA) for every word: shown on all practice screens, looked up in the free dictionaries
 * (dictionaryapi.dev, then English Wiktionary) when a word has none, and saved on the word.
 */
import { db } from './db';
import { normIpa, parseEnWiktionary, parseFreeDict, rankProns, type Pron } from './dictionary';
import { cachedFetch } from './httpcache';
import type { Word } from './types';

type Fetch = typeof fetch;

/** "beam", "/biːm/" and "[biːm]" all become "/biːm/"; empty when there is none. */
export function formatIpa(ipa?: string): string {
  return normIpa(ipa ?? '');
}

/** Learner's-dictionary spelling of a Wiktionary transcription: r for ɹ, no tie bars, aspiration or syllable dots. */
export function simplifyIpa(ipa: string): string {
  return formatIpa(ipa.replace(/ɹ/g, 'r').replace(/ɫ/g, 'l').replace(/[ʰ\u0361\u035c\u031a.]/g, ''));
}

/** Unstressed forms used inside a phrase ("in front of" → /ɪn frʌnt əv/); dictionaries list their strong forms first. */
const WEAK: Record<string, string> = {
  a: 'ə', an: 'ən', the: 'ðə', to: 'tə', of: 'əv', and: 'ənd', or: 'ər', for: 'fər', at: 'ət', in: 'ɪn', on: 'ɑːn', with: 'wɪð',
};
const SHORT: Record<string, string> = { sb: 'somebody', sth: 'something', smb: 'somebody', smth: 'something' };

/** US first; very detailed (narrow) or partial ("/-ɪŋ/") transcriptions only when there is nothing better. */
function best(prons: Pron[]): string {
  const whole = rankProns(prons, 20).filter(p => !/^\/-|-\/$/.test(p.ipa));
  const plain = whole.filter(p => !/[ʔɾʰ\u0303\u031a]/.test(p.ipa));
  return simplifyIpa((plain[0] ?? whole[0])?.ipa ?? '');
}

/** IPA of one dictionary entry. '' = the dictionaries have none; throws when they could not be reached. */
async function entryIpa(q: string, f: Fetch): Promise<string> {
  let failed: unknown;
  try {
    const r = await f(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(q)}`);
    if (r.ok) {
      const hit = best(parseFreeDict(await r.json()).prons);
      if (hit) return hit;
    } else if (r.status !== 404) failed = new Error(`HTTP ${r.status}`);
  } catch (e) { failed = e; }
  const r = await f(`https://en.wiktionary.org/w/api.php?action=parse&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*&page=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = (await r.json())?.parse?.wikitext;
  const hit = typeof text === 'string' ? best(parseEnWiktionary(text).ipa) : '';
  if (!hit && failed) throw failed;
  return hit;
}

/** IPA of a word or phrase. A phrase without its own entry is put together from its words, or left out if one is unknown. */
export async function findIpa(term: string, f: Fetch = cachedFetch): Promise<string> {
  const t = term.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[’]/g, "'").replace(/[^a-z0-9' -]/gi, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^to (?=\S)/, '');
  if (!t) return '';
  const words = t.split(/[ -]+/).filter(Boolean);
  if (words.length === 1 || t.includes('-')) {
    const hit = await entryIpa(t, f);
    if (hit || words.length === 1) return hit;
  }
  if (words.length > 7) return '';
  const parts: string[] = [];
  for (const w of words) {
    const ipa = WEAK[w] ?? (await entryIpa(SHORT[w] ?? w, f)).slice(1, -1);
    if (!ipa) return '';
    parts.push(ipa);
  }
  return `/${parts.join(' ')}/`;
}

type IpaWord = Pick<Word, 'term' | 'ipa'> & { id?: number };
const pending = new Map<string, Promise<string>>();

/** The word's own IPA, or the dictionaries' (saved on the word). Cards that ask for the same word share one lookup. */
export function ensureIpa(word: IpaWord, f: Fetch = cachedFetch): Promise<string> {
  const own = formatIpa(word.ipa);
  if (own) return Promise.resolve(own);
  const key = `${word.id ?? ''}|${word.term.toLowerCase()}`;
  let p = pending.get(key);
  if (!p) {
    p = findIpa(word.term, f).then(async ipa => { if (ipa && word.id !== undefined) await saveIpa(word.id, ipa); return ipa; });
    pending.set(key, p);
    p.catch(() => pending.delete(key)); // offline: try again next time
  }
  return p;
}

async function saveIpa(id: number, ipa: string) {
  await db.transaction('rw', db.words, async () => {
    const w = await db.words.get(id);
    if (!w || w.ipa?.trim()) return;
    // Not an edit by the user: moving updatedAt by 1 ms keeps a newer copy on another device the winner when syncing.
    await db.words.update(id, { ipa, updatedAt: (w.updatedAt ?? 0) + 1 });
  });
}

let filling = false;
/**
 * Looks up the IPA of all words that have none, one at a time and slowly (the free API allows about 90 a minute).
 * Stops after a few failures in a row (offline); words the dictionaries do not know are not asked again in this visit.
 */
export async function fillMissingIpa(f: Fetch = cachedFetch, gapMs = 700): Promise<number> {
  if (filling) return 0;
  filling = true;
  let added = 0, failures = 0;
  try {
    const todo = await db.words.filter(w => !w.ipa?.trim()).toArray();
    for (const w of todo) {
      try { if (await ensureIpa(w, f)) added++; failures = 0; }
      catch { if (++failures >= 3) break; }
      if (gapMs) await new Promise(r => setTimeout(r, gapMs));
    }
  } finally { filling = false; }
  return added;
}
