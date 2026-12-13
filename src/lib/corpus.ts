/**
 * English sentences with a Vietnamese translation written by a person (Tatoeba, CC BY 2.0 FR), shipped with the app
 * as public/data/tatoeba-en-vi.json and loaded on first use. Searching it needs no network and is near-instant,
 * so it is asked before the Tatoeba API, and its translations are preferred over machine translation.
 */
import type { Example } from './types';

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

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Sentences that contain the phrase as whole words ("make a decision" in "We made… " does not count; exact words only),
 * medium-length ones (about 9 words) first. Each has a human Vietnamese translation.
 */
export function searchCorpus(list: CorpusPair[], phrase: string, max = 8, maxWords = 20): Example[] {
  const p = norm(phrase);
  if (!p || !list.length) return [];
  const re = new RegExp(`(^|[^a-z0-9'-])${esc(p).replace(/ /g, '\\s+')}($|[^a-z0-9-])`, 'i');
  const hits: { p: CorpusPair; n: number }[] = [];
  for (const x of list) {
    if (!x.low.includes(p.split(' ')[0]) || !re.test(x.low)) continue;
    const n = x.en.split(/\s+/).length;
    if (n <= maxWords) hits.push({ p: x, n });
  }
  hits.sort((a, b) => Math.abs(a.n - 9) - Math.abs(b.n - 9) || a.p.id - b.p.id);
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
