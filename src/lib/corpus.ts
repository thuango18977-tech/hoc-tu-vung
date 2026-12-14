/**
 * English sentences with a Vietnamese translation written by a person (Tatoeba, CC BY 2.0 FR), shipped with the app
 * as public/data/tatoeba-en-vi.json and loaded on first use. Searching it needs no network and is near-instant,
 * so it is asked before the Tatoeba API, and its translations are preferred over machine translation.
 */
import type { Example } from './types';
import { ARTICLES, formsOf, SLOT, usesPhrase } from './wordpractice';
import { isNegative, positivity } from './tone';

export interface CorpusPair { id: number; en: string; vi: string; low: string }

let pairs: CorpusPair[] | null = null;
let byEn: Map<string, CorpusPair> | null = null;
let loading: Promise<CorpusPair[]> | null = null;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Sets the corpus directly (tests, or data already parsed). */
export function setCorpus(list: [number, string, string][] | null) {
  pairs = list ? list.map(([id, en, vi]) => ({ id, en, vi, low: en.toLowerCase() })) : null;
  byEn = pairs ? new Map(pairs.map(p => [norm(p.en), p])) : null;
  loading = null;
}

/** Loads the bundled file once; an empty list if it is missing or the app is offline before it was ever cached. */
export function loadCorpus(): Promise<CorpusPair[]> {
  if (pairs) return Promise.resolve(pairs);
  loading ??= (async () => {
    try {
      const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
      const r = await fetch(`${base}data/tatoeba-en-vi.json`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      setCorpus(Array.isArray(j?.pairs) ? j.pairs : []);
    } catch {
      pairs = []; byEn = new Map();
    }
    return pairs!;
  })();
  return loading;
}

/**
 * Sentences that use the phrase the way the practice pages count it: each word may be inflected ("make a decision"
 * matches "made a decision"), articles may change, placeholders (sth, one's) stand for a few words. Sentences with
 * the exact phrase come first, then warm ones, then medium-length ones (about 9 words). Negative or pessimistic
 * sentences are left out (see tone.ts). Each has a human Vietnamese translation.
 */
export function searchCorpus(list: CorpusPair[], phrase: string, max = 8, maxWords = 20): Example[] {
  const p = norm(phrase);
  if (!p || !list.length) return [];
  // Quick filter: the sentence must contain some form of the longest real word of the phrase.
  const words = p.split(' ').map(w => w.replace(/[()]/g, '')).filter(w => w && !ARTICLES.has(w) && !SLOT.has(w));
  if (!words.length) return [];
  const key = [...words].sort((x, y) => y.length - x.length)[0];
  const forms = [...formsOf(key)];
  const hits: { p: CorpusPair; n: number; exact: boolean; warm: number }[] = [];
  for (const x of list) {
    if (!forms.some(f => x.low.includes(f))) continue;
    const n = x.en.split(/\s+/).length;
    if (n > maxWords || !usesPhrase(x.en, p) || isNegative(x.en, x.vi, p)) continue;
    hits.push({ p: x, n, exact: x.low.includes(p), warm: Math.min(2, positivity(x.en)) });
  }
  hits.sort((a, b) => Number(b.exact) - Number(a.exact) || b.warm - a.warm || Math.abs(a.n - 9) - Math.abs(b.n - 9) || a.p.id - b.p.id);
  return hits.slice(0, max).map(h => ({ en: h.p.en, vi: h.p.vi }));
}

export async function findSentences(phrase: string, max = 8): Promise<Example[]> {
  return searchCorpus(await loadCorpus(), phrase, max);
}

/** The human translation of exactly this English sentence, if the corpus has it. */
export async function humanVi(en: string): Promise<string> {
  await loadCorpus();
  return byEn?.get(norm(en))?.vi ?? '';
}

export async function corpusSize(): Promise<number> {
  return (await loadCorpus()).length;
}
