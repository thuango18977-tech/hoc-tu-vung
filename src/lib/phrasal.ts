/**
 * Phrasal-verb suggestions for a word: from the built-in list (with Vietnamese meanings) and from Datamuse,
 * which shows which particles most often follow the verb in Google Books ("carry" → out, on, over…).
 */
import { cachedFetch } from './httpcache';
import { PARTICLES, PHRASAL_VERBS } from '../data/phrasal-verbs';
import { normPos } from './wordpractice';
import type { WordForm } from './types';
import type { DatamuseWord } from './suggest';

type Fetch = typeof fetch;
export interface PhrasalSuggestion { phrase: string; meaning: string; known: boolean }

/** The verbs a word brings: the term itself when it is a single word (or "to x"), plus its forms marked as verbs. */
export function verbsOf(term: string, forms: WordForm[] = []): string[] {
  const t = term.trim().toLowerCase().replace(/^to\s+/, '');
  const out = new Set<string>();
  if (t && !/\s/.test(t)) out.add(t);
  for (const f of forms) { const w = f.word.trim().toLowerCase(); if (w && !/\s/.test(w) && normPos(f.pos) === 'verb') out.add(w); }
  return [...out];
}

/** Built-in phrasal verbs of these verbs, then the extra "verb + particle" pairs Datamuse ranks highly. */
export function buildPhrasal(verbs: string[], datamuse: Record<string, DatamuseWord[]>, max = 12): PhrasalSuggestion[] {
  const out: PhrasalSuggestion[] = [];
  const seen = new Set<string>();
  for (const pv of PHRASAL_VERBS) if (verbs.includes(pv.verb) && !seen.has(pv.phrase)) { seen.add(pv.phrase); out.push({ phrase: pv.phrase, meaning: pv.meaning, known: true }); }
  for (const v of verbs) {
    const after = (datamuse[v] ?? []).filter(w => PARTICLES.includes(w.word.toLowerCase())).slice(0, 5);
    for (const w of after) {
      const phrase = `${v} ${w.word.toLowerCase()}`;
      if (seen.has(phrase) || (w.score ?? 0) < 200) continue;
      seen.add(phrase);
      out.push({ phrase, meaning: '', known: false });
    }
  }
  return out.slice(0, max);
}

export async function fetchPhrasal(term: string, forms: WordForm[] = [], f: Fetch = cachedFetch): Promise<PhrasalSuggestion[]> {
  const verbs = verbsOf(term, forms).slice(0, 3);
  const dm: Record<string, DatamuseWord[]> = {};
  await Promise.all(verbs.map(async v => {
    try {
      const r = await f(`https://api.datamuse.com/words?max=100&rel_bga=${encodeURIComponent(v)}`);
      dm[v] = r.ok ? await r.json() : [];
    } catch { dm[v] = []; }
  }));
  return buildPhrasal(verbs, dm);
}
