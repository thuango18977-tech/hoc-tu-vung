/**
 * Word formation, synonyms and antonyms from free, keyless, CORS-enabled APIs:
 * - Datamuse: words spelled like the term's stem (with part of speech + frequency), and WordNet synonyms/antonyms.
 * - Free Dictionary API (dictionaryapi.dev, Wiktionary data): extra synonyms/antonyms.
 */
import { cachedFetch } from './httpcache';
import type { WordForm } from './types';

type Fetch = typeof fetch;
export interface DmWord { word: string; score?: number; tags?: string[] }

const POS: Record<string, string> = { n: 'noun', v: 'verb', adj: 'adj', adv: 'adv' };
const SUFFIXES = ['ization', 'isation', 'ational', 'fulness', 'iveness', 'ability', 'ibility', 'ically', 'ation', 'ition',
  'ement', 'iness', 'ingly', 'ously', 'ively', 'ments', 'ness', 'ment', 'ence', 'ance', 'ency', 'ancy', 'able', 'ible', 'ical',
  'ally', 'ious', 'eous', 'ive', 'ful', 'ion', 'ity', 'ize', 'ise', 'ify', 'ous', 'ent', 'ant', 'ist', 'ism', 'ing', 'al', 'ic',
  'ly', 'ed', 'er', 'or', 'es', 'y', 'e', 's'];
// Prefixes that make a related form (mostly negatives): inefficient, unstable, disagree, nonlinear…
const PREFIXES = ['', 'un', 'in', 'im', 'il', 'ir', 'dis', 'non', 'non-', 'mis', 'de', 're', 'over', 'under'];

/** Strips one common suffix, keeping a stem of at least 4 letters (efficiency → efficien, deformation → deform). */
export function stemOf(term: string): string {
  const t = term.trim().toLowerCase();
  for (const suf of SUFFIXES) if (t.endsWith(suf) && t.length - suf.length >= 4) return t.slice(0, -suf.length);
  return t;
}

const freq = (w: DmWord) => Number((w.tags ?? []).find(t => t.startsWith('f:'))?.slice(2) ?? 0);
const posOf = (w: DmWord) => (w.tags ?? []).map(t => POS[t]).find(Boolean) ?? '';

/** Keeps single words that are the stem plus a suffix, optionally with a known prefix, used often enough. */
export function buildForms(term: string, candidates: DmWord[], minFreq = 0.2, max = 10): Omit<WordForm, 'meaning'>[] {
  const t = term.trim().toLowerCase();
  const stem = stemOf(t);
  const words = new Set(candidates.map(c => c.word.toLowerCase()));
  const out: (Omit<WordForm, 'meaning'> & { f: number })[] = [];
  for (const c of candidates) {
    const w = c.word.toLowerCase();
    if (w === t || !/^[a-z-]+$/.test(w) || freq(c) < minFreq || !posOf(c)) continue;
    const i = w.indexOf(stem);
    if (i < 0 || !PREFIXES.includes(w.slice(0, i))) continue;
    if (w.endsWith('s') && (words.has(w.slice(0, -1)) || words.has(w.slice(0, -2)))) continue; // plural/3rd person
    if (w.endsWith('ed') && (words.has(w.slice(0, -2)) || words.has(w.slice(0, -1)))) continue; // past tense
    if (w.endsWith('ing') && (words.has(w.slice(0, -3)) || words.has(w.slice(0, -3) + 'e'))) continue; // -ing of a listed verb
    out.push({ word: c.word, pos: posOf(c), f: freq(c) });
  }
  return out.sort((a, b) => b.f - a.f).slice(0, max).map(({ word, pos }) => ({ word, pos }));
}

/** Merges word lists, most frequent first, without duplicates or the term itself. */
export function mergeWords(term: string, lists: DmWord[][], max = 12): string[] {
  const t = term.trim().toLowerCase();
  const best = new Map<string, number>();
  for (const list of lists) for (const w of list) {
    const k = w.word.trim();
    if (!k || k.toLowerCase() === t) continue;
    best.set(k, Math.max(best.get(k) ?? -1, freq(w)));
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([w]) => w);
}

async function getJson(f: Fetch, url: string): Promise<any> {
  const r = await f(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function fetchForms(term: string, f: Fetch = cachedFetch): Promise<Omit<WordForm, 'meaning'>[]> {
  const t = term.trim();
  if (!t || /\s/.test(t)) return [];
  const list = await getJson(f, `https://api.datamuse.com/words?md=pf&max=200&sp=${encodeURIComponent(`*${stemOf(t)}*`)}`);
  return buildForms(t, list);
}

/** Synonyms and antonyms from Datamuse (WordNet) plus the Free Dictionary API. */
export async function fetchSynAnt(term: string, f: Fetch = cachedFetch): Promise<{ synonyms: string[]; antonyms: string[] }> {
  const t = term.trim();
  if (!t) return { synonyms: [], antonyms: [] };
  const q = encodeURIComponent(t);
  const [syn, ant, dict] = await Promise.all([
    getJson(f, `https://api.datamuse.com/words?md=f&max=30&rel_syn=${q}`).catch(() => []),
    getJson(f, `https://api.datamuse.com/words?md=f&max=30&rel_ant=${q}`).catch(() => []),
    getJson(f, `https://api.dictionaryapi.dev/api/v2/entries/en/${q}`).catch(() => []),
  ]);
  const dSyn: DmWord[] = [], dAnt: DmWord[] = [];
  for (const e of Array.isArray(dict) ? dict : []) for (const m of e?.meanings ?? []) {
    for (const s of [...(m.synonyms ?? []), ...(m.definitions ?? []).flatMap((d: any) => d.synonyms ?? [])]) dSyn.push({ word: s });
    for (const a of [...(m.antonyms ?? []), ...(m.definitions ?? []).flatMap((d: any) => d.antonyms ?? [])]) dAnt.push({ word: a });
  }
  return { synonyms: mergeWords(t, [syn, dSyn]), antonyms: mergeWords(t, [ant, dAnt]) };
}

export function addForm(forms: WordForm[] | undefined, form: WordForm): WordForm[] {
  const cur = forms ?? [];
  return cur.some(x => x.word.toLowerCase() === form.word.toLowerCase()) ? cur : [...cur, form];
}

export function addWord(list: string[] | undefined, w: string): string[] {
  const cur = list ?? [];
  return cur.some(x => x.toLowerCase() === w.toLowerCase()) ? cur : [...cur, w];
}
