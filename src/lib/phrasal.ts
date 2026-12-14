/**
 * Phrasal-verb suggestions for a word, taken only from the built-in, hand-checked list
 * (src/data/phrasal-verbs.ts). Nothing is guessed from word statistics: "certain about" is an
 * adjective + preposition, not a phrasal verb, so a word with no entry in the list gets no suggestions.
 */
import { PHRASAL_VERBS } from '../data/phrasal-verbs';
import { normPos } from './wordpractice';
import type { WordForm } from './types';

export interface PhrasalSuggestion { phrase: string; meaning: string }

/** The verbs a word brings: the term itself when it is a single word (or "to x"), plus its forms marked as verbs. */
export function verbsOf(term: string, forms: WordForm[] = []): string[] {
  const t = term.trim().toLowerCase().replace(/^to\s+/, '');
  const out = new Set<string>();
  if (t && !/\s/.test(t)) out.add(t);
  for (const f of forms) { const w = f.word.trim().toLowerCase(); if (w && !/\s/.test(w) && normPos(f.pos) === 'verb') out.add(w); }
  return [...out];
}

/** Phrasal verbs from the list whose verb is one of these verbs. */
export function buildPhrasal(verbs: string[], max = 20): PhrasalSuggestion[] {
  const out: PhrasalSuggestion[] = [];
  const seen = new Set<string>();
  for (const pv of PHRASAL_VERBS) if (verbs.includes(pv.verb) && !seen.has(pv.phrase)) { seen.add(pv.phrase); out.push({ phrase: pv.phrase, meaning: pv.meaning }); }
  return out.slice(0, max);
}

/** Phrasal verbs of a word (and of its verb forms); empty when the list has none, e.g. for "certain". */
export function phrasalOf(term: string, forms: WordForm[] = []): PhrasalSuggestion[] {
  return buildPhrasal(verbsOf(term, forms));
}
