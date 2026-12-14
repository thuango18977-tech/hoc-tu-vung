/**
 * Every collocation, phrasal verb and word form of a word should have an example sentence that contains it,
 * with a Vietnamese translation. This finds what is missing, fetches sentences (Tatoeba) and translations
 * (Google / MyMemory), and adds them to the word's examples.
 */
import { cachedFetch } from './httpcache';
import { db } from './db';
import { fetchSentences, mapLimit, translateVi } from './suggest';
import { findSentences } from './corpus';
import { rankBySense, senseScore } from './sense';
import { examplesForForm, examplesForPhrase } from './wordpractice';
import { PHRASAL_VERBS } from '../data/phrasal-verbs';
import { isNegativeExample } from './tone';
import type { Example, Word } from './types';

export type ItemKind = 'coll' | 'pv' | 'form';
/** `meaning`: the Vietnamese meaning of the item (and of the word), used to pick a sentence in that sense. */
export interface ExampleItem { kind: ItemKind; phrase: string; meanings?: string[] }

const PV = new Set(PHRASAL_VERBS.map(p => p.phrase));
export const isPhrasalVerb = (phrase: string) => PV.has(phrase.trim().toLowerCase());

/** The word's collocations (phrasal verbs told apart) and single-word forms. */
export function exampleItems(word: Pick<Word, 'collocations' | 'forms'> & Partial<Pick<Word, 'meaning'>>): ExampleItem[] {
  const out: ExampleItem[] = [];
  const m = (x?: string) => [x ?? '', (word as Partial<Word>).meaning ?? ''].filter(Boolean);
  for (const c of word.collocations) if (c.phrase.trim()) out.push({ kind: isPhrasalVerb(c.phrase) ? 'pv' : 'coll', phrase: c.phrase.trim(), meanings: m(c.meaning) });
  for (const f of word.forms ?? []) if (f.word.trim() && !/\s/.test(f.word.trim())) out.push({ kind: 'form', phrase: f.word.trim(), meanings: m(f.meaning) });
  return out;
}

/** The word's own example sentences that contain this item. */
export function examplesOf(word: Word, item: ExampleItem): Example[] {
  return item.kind === 'form' ? examplesForForm(word, item.phrase) : examplesForPhrase(word, item.phrase);
}

// Items for which no sentence was found recently: skipped for a week so the backfill does not keep retrying them.
// v2: marks saved before 2026-12-13 may come from requests that failed, not from a real search with no result.
const NONE_KEY = 'examples:none2';
const WEEK = 7 * 864e5;
function noneMap(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(NONE_KEY) ?? '{}'); } catch { return {}; }
}
function markNone(phrase: string) {
  try { const m = noneMap(); m[phrase.toLowerCase()] = Date.now(); localStorage.setItem(NONE_KEY, JSON.stringify(m)); } catch { /* ignore */ }
}
export function recentlyNotFound(phrase: string): boolean {
  const at = noneMap()[phrase.toLowerCase()];
  return !!at && Date.now() - at < WEEK;
}

/** Items that have no example sentence yet (by default leaving out those searched in vain this week). */
export function missingItems(word: Word, includeNotFound = false): ExampleItem[] {
  return exampleItems(word).filter(it => !examplesOf(word, it).length && (includeNotFound || !recentlyNotFound(it.phrase)));
}

/** Examples that have English but no Vietnamese (negative ones are left out: they are to be removed, not translated). */
export const untranslated = (word: Word) => word.examples.filter(e => e.en.trim() && !e.vi?.trim() && !isNegativeExample(e, word.term));

/** The word's saved examples that are negative or pessimistic (see tone.ts); its own term does not count against them. */
export const negativeExamples = (word: Word) => word.examples.filter(e => e.en.trim() && isNegativeExample(e, word.term));

/** Removes the word's negative examples; returns how many were removed. The fill that follows finds warm ones instead. */
export async function removeNegativeExamples(id: number): Promise<number> {
  return db.transaction('rw', db.words, async () => {
    const cur = await db.words.get(id);
    if (!cur) return 0;
    const bad = negativeExamples(cur);
    if (bad.length) await db.words.update(id, { examples: cur.examples.filter(e => !bad.includes(e)) });
    return bad.length;
  });
}

type Fetch = typeof fetch;

/** One example sentence for the item (Tatoeba, those with a Vietnamese translation first), translated when it has none. */
export async function fetchExampleFor(item: ExampleItem, f: Fetch = cachedFetch): Promise<Example | null> {
  // Throws on a network error or timeout (so the item is not marked as having no sentence); null when none exists.
  // Among a few candidates, the one whose translation carries the item's meaning wins (free sense check).
  const meanings = item.meanings ?? [];
  const local = await findSentences(item.phrase, 5);
  const pick = (list: Example[]) => rankBySense(list, meanings)[0] ?? null;
  const fits = (e: Example | null) => !!e && (senseScore(e.vi, meanings) ?? 1) > 0;
  let ex = pick(local);
  if (!fits(ex)) {
    const more = await fetchSentences(item.phrase, f, 5).catch(e => { if (ex) return [] as Example[]; throw e; });
    ex = pick([...local, ...more]);
  }
  // No guessing: a sentence whose translation shows another sense is not used (the item counts as having none).
  if (ex && meanings.length && senseScore(ex.vi, meanings) === 0) return null;
  if (!ex) return null;
  if (ex.vi?.trim()) return ex;
  const vi = await translateVi(ex.en, f);
  return meanings.length && senseScore(vi, meanings) === 0 ? null : { en: ex.en, vi };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export interface FillResult { added: number; translated: number; word?: Word }

/**
 * Adds a sentence for each item of the word that has none, and translates examples that have no Vietnamese.
 * Network work happens first; the word is then re-read and updated, so edits made meanwhile are kept.
 */
export async function fillWordExamples(id: number, f: Fetch = cachedFetch, signal?: { stopped: boolean }): Promise<FillResult> {
  const word = await db.words.get(id);
  if (!word) return { added: 0, translated: 0 };
  // Sentences and translations are fetched a few at a time in parallel (instead of one after another).
  const found: Example[] = [];
  const vi = new Map<string, string>();
  await Promise.all([
    mapLimit(missingItems(word), 3, async item => {
      if (signal?.stopped) return;
      const ex = await fetchExampleFor(item, f).catch(() => undefined);
      if (ex === null) markNone(item.phrase);
      if (ex && !found.some(x => same(x.en, ex.en))) found.push(ex);
    }),
    mapLimit(untranslated(word), 3, async e => {
      if (signal?.stopped) return;
      const t = await translateVi(e.en, f);
      if (t) vi.set(e.en, t);
    }),
  ]);
  if (!found.length && !vi.size) return { added: 0, translated: 0, word };
  let added = 0, translated = 0;
  const next = await db.transaction('rw', db.words, async () => {
    const cur = await db.words.get(id);
    if (!cur) return undefined;
    const examples = cur.examples.map(e => {
      const t = !e.vi?.trim() && vi.get(e.en);
      if (t) { translated++; return { ...e, vi: t }; }
      return e;
    });
    for (const ex of found) if (!examples.some(e => same(e.en, ex.en))) { examples.push(ex); added++; }
    await db.words.update(id, { examples });
    return { ...cur, examples };
  });
  return { added, translated, word: next };
}

/** Puts back examples added in the background into an edited copy of the word (form state), without losing local edits. */
export function mergeExamples(local: Example[], stored: Example[]): Example[] {
  const out = local.map(e => {
    if (e.vi?.trim()) return e;
    const s = stored.find(x => same(x.en, e.en));
    return s?.vi ? { ...e, vi: s.vi } : e;
  });
  for (const s of stored) if (!out.some(e => same(e.en, s.en))) out.push(s);
  return out;
}

/** How much is missing across words: items without a sentence, sentences without Vietnamese, negative sentences to replace. */
export function countMissing(words: Word[]): { items: number; translations: number; negative: number; words: number } {
  let items = 0, translations = 0, negative = 0, n = 0;
  for (const w of words) {
    const a = missingItems(w).length, b = untranslated(w).length, c = negativeExamples(w).length;
    items += a; translations += b; negative += c;
    if (a || b || c) n++;
  }
  return { items, translations, negative, words: n };
}
