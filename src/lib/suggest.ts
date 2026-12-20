/**
 * Collocation suggestions from free, keyless, CORS-enabled web APIs:
 * - Datamuse (api.datamuse.com): word pairs that often appear together (Google Books n-grams).
 * - Tatoeba (api.tatoeba.org): real example sentences (CC BY 2.0 FR), with Vietnamese translations when they exist.
 * - Google Translate web endpoint, then MyMemory (api.mymemory.translated.net): machine translation to Vietnamese.
 */
import { cachedFetch } from './httpcache';
import { findSentences, humanVi } from './corpus';
import { isNegative, positivity } from './tone';
import { PLACES } from './patterns';
import type { Collocation, Example, Word } from './types';

export interface DatamuseWord { word: string; score?: number; tags?: string[] }
/** `side`: where the other word sits around the term; `tags`: its Datamuse part-of-speech tags (for grouping by pattern). */
export interface Suggestion { phrase: string; score: number; side?: 'before' | 'after'; other?: string; tags?: string[] }
type Fetch = typeof fetch;

const STOP = new Set(('a an the this that these those its it his her their our your my of to and or but for in on at by with from as into onto ' +
  'is are was were be been being has have had do does did can could may might must shall should will would not no nor so than then ' +
  'which who whom whose what when where why how there here all any each every some such same other more most less much many very ' +
  'also only just even own one two three i you he she we they me him us them s t also about over after before up down out off ' +
  'if while because although though per via upon among between through during without against toward towards ' +
  'like new good great little first last whose whether regarding concerning due based taken made he i along within ' +
  'any each every such own one another certain further earlier recent current previous').split(/\s+/));
// Prepositions that commonly form collocations before a noun ("under load", "within tolerance").
const PREP_BEFORE = new Set(['under', 'within', 'beyond', 'without']);
const CONTENT_TAGS = new Set(['adj', 'n', 'v']);

/** `before`: word placed in front of the term (adjective, noun or verb: "plastic deformation", "improve efficiency").
 *  `after`: word placed after the term; only nouns/adjectives ("load capacity"), not verbs ("load is", "load occurs"). */
function isContent(w: DatamuseWord, side: 'before' | 'after', verb = false): boolean {
  const word = w.word.toLowerCase();
  if (!/^[a-z][a-z-]*$/.test(word) || word.length < 2) return false;
  // After a verb, an -ing or -ed form is its own pattern: "go swimming", "get married".
  if (verb && side === 'after' && (w.tags ?? []).includes('v') && /..(ing|ed)$/.test(word) && !STOP.has(word)) return true;
  if (side === 'before' && PREP_BEFORE.has(word)) return true;
  if (side === 'after' && PLACES.has(word)) return true; // "get home", "go abroad"
  if (STOP.has(word)) return false;
  const tags = (w.tags ?? []).filter(t => !t.startsWith('f:'));
  if (!tags.length || tags.includes('prop') || tags.includes('N')) return false; // Datamuse marks function words with "N"
  if (side === 'after') return (tags.includes('n') || tags.includes('adj')) && !(tags.includes('v') && word.endsWith('s'));
  return tags.some(t => CONTENT_TAGS.has(t));
}

function sameWord(a: string, term: string): boolean {
  const x = a.toLowerCase(), t = term.toLowerCase();
  return x === t || x === t + 's' || x === t + 'es' || t === x + 's';
}

/** Combines Datamuse "words before" and "words after" the term into ranked phrases. */
export function buildSuggestions(term: string, before: DatamuseWord[], after: DatamuseWord[], max = 15, verb = false): Suggestion[] {
  const t = term.trim();
  const out = new Map<string, Suggestion>();
  const tagsOf = (w: DatamuseWord) => (w.tags ?? []).filter(x => !x.startsWith('f:'));
  const add = (s: Suggestion) => { const k = s.phrase.toLowerCase(); if (!out.has(k)) out.set(k, s); };
  for (const w of before) if (isContent(w, 'before') && !sameWord(w.word, t)) add({ phrase: `${w.word} ${t}`, score: w.score ?? 0, side: 'before', other: w.word.toLowerCase(), tags: tagsOf(w) });
  for (const w of after) if (isContent(w, 'after', verb) && !sameWord(w.word, t)) add({ phrase: `${t} ${w.word}`, score: (w.score ?? 0) * 0.8, side: 'after', other: w.word.toLowerCase(), tags: tagsOf(w) });
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, max);
}

export interface TatoebaSentence { text: string; translations?: { text: string; lang: string }[] | { text: string; lang: string }[][] }

/** Picks the best example: never a negative one; prefers one with a Vietnamese translation, then a warm, medium-length sentence. */
export function pickExample(phrase: string, sentences: TatoebaSentence[]): Example | null {
  const p = phrase.toLowerCase();
  const vi = (s: TatoebaSentence) => (s.translations ?? []).flat().find(x => x.lang === 'vie')?.text ?? '';
  const ok = sentences.filter(s => s.text.toLowerCase().includes(p) && !isNegative(s.text, vi(s), phrase));
  if (!ok.length) return null;
  const words = (s: TatoebaSentence) => s.text.split(/\s+/).length;
  const rank = (s: TatoebaSentence) => (vi(s) ? 0 : 100) - 3 * Math.min(2, positivity(s.text)) + Math.abs(words(s) - 9);
  const best = [...ok].sort((a, b) => rank(a) - rank(b))[0];
  return { en: best.text, vi: vi(best) };
}

/** Tatoeba's API sometimes hangs for a long time: give up after this long so the page can say so. */
export const TATOEBA_TIMEOUT = 12000;

async function getJson(f: Fetch, url: string, timeoutMs = 0): Promise<any> {
  const r = await (timeoutMs && typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
    ? f(url, { signal: AbortSignal.timeout(timeoutMs) }) : f(url));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Single words are queried directly; for a multi-word term we look at its edge words. */
export async function fetchSuggestions(term: string, f: Fetch = cachedFetch, verb = false, max = 15): Promise<Suggestion[]> {
  const t = term.trim();
  if (!t) return [];
  const parts = t.split(/\s+/);
  const base = 'https://api.datamuse.com/words?md=p&max=60';
  const [before, after] = await Promise.all([
    getJson(f, `${base}&rel_bgb=${encodeURIComponent(parts[0])}`),
    getJson(f, `${base}&rel_bga=${encodeURIComponent(parts[parts.length - 1])}`),
  ]);
  return buildSuggestions(t, before, after, max, verb);
}

export async function fetchExample(phrase: string, f: Fetch = cachedFetch): Promise<Example | null> {
  // The bundled sentences (human Vietnamese, no network) first.
  const local = (await findSentences(phrase, 1))[0];
  if (local) return local;
  // One request (Tatoeba can take ~10 s): English sentences with all their translations; pickExample prefers a Vietnamese one.
  const url = `https://api.tatoeba.org/unstable/sentences?lang=eng&sort=relevance&limit=10&showtrans=all&q=${encodeURIComponent(`"${phrase}"`)}`;
  try {
    const j = await getJson(f, url, TATOEBA_TIMEOUT);
    return pickExample(phrase, j.data ?? []);
  } catch { return null; }
}

/** Sentences from the Tatoeba API that contain `word` as a whole word (none negative), those with a Vietnamese translation first. */
export async function fetchSentencesOnline(word: string, f: Fetch = cachedFetch, max = 8): Promise<Example[]> {
  const w = word.trim();
  if (!w) return [];
  const url = `https://api.tatoeba.org/unstable/sentences?lang=eng&sort=relevance&limit=20&showtrans=all&q=${encodeURIComponent(`"${w}"`)}`;
  const j = await getJson(f, url, TATOEBA_TIMEOUT);
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${esc}\\b`, 'i');
  const vi = (s: TatoebaSentence) => (s.translations ?? []).flat().find(x => x.lang === 'vie')?.text ?? '';
  const list: TatoebaSentence[] = (j.data ?? []).filter((s: TatoebaSentence) => re.test(s.text) && s.text.split(/\s+/).length <= 20 && !isNegative(s.text, vi(s), w));
  return list.map(s => ({ en: s.text, vi: vi(s) })).sort((a, b) => Number(!a.vi) - Number(!b.vi)).slice(0, max);
}

/** Merges sentence lists, keeping the first copy of each English sentence. */
export function mergeExampleLists(max: number, ...lists: Example[][]): Example[] {
  const out: Example[] = [];
  for (const list of lists) for (const x of list) if (!out.some(e => e.en.toLowerCase() === x.en.toLowerCase())) out.push(x);
  return out.slice(0, max);
}

/**
 * Several sentences that contain `word`: the bundled ones (instant, human Vietnamese) first; the Tatoeba API is asked
 * only when they are fewer than `max`. Throws only when the API fails and nothing was found locally.
 */
export async function fetchSentences(word: string, f: Fetch = cachedFetch, max = 8): Promise<Example[]> {
  const local = await findSentences(word, max);
  if (local.length >= max) return local;
  try {
    return mergeExampleLists(max, local, await fetchSentencesOnline(word, f, max));
  } catch (e) {
    if (local.length) return local;
    throw e;
  }
}

const VI_LETTER = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
/** A Vietnamese syllable written without marks: onset + vowels + one of the few allowed endings ("khoan", "dung"). */
const VI_SYLLABLE = /^(ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|[bcdghklmnpqrstvx])?[aeiouy]+(ch|ng|nh|[cmnpt])?$/;

/** True when the text reads as Vietnamese: it has a Vietnamese letter (ă â đ ê ô ơ ư or a tone mark),
 *  or every word could be a Vietnamese syllable written without marks. "Description" is not. */
export function looksVietnamese(s: string): boolean {
  const t = (s ?? '').trim();
  if (!t) return false;
  if (VI_LETTER.test(t)) return true;
  const words = t.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.length > 0 && words.every(w => VI_SYLLABLE.test(w));
}

/** A machine translation is kept only when it is Vietnamese and not just the English text echoed back
 *  (MyMemory sometimes returns unrelated English from its memory, e.g. "Description" for "inner circle"). */
function plausibleVi(en: string, vi: string): string {
  const out = (vi ?? '').trim();
  if (!out || /MYMEMORY WARNING/i.test(out) || out.toLowerCase() === en.trim().toLowerCase() || !looksVietnamese(out)) return '';
  return out;
}

/** Google Translate's free web endpoint (no key). Returns '' on any failure. */
async function googleVi(text: string, f: Fetch): Promise<string> {
  try {
    const j = await getJson(f, `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(text)}`);
    if (!Array.isArray(j) || !Array.isArray(j[0])) return '';
    return j[0].map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : '')).join('');
  } catch { return ''; }
}

async function myMemoryVi(text: string, f: Fetch): Promise<string> {
  try {
    const j = await getJson(f, `https://api.mymemory.translated.net/get?langpair=en|vi&q=${encodeURIComponent(text)}`);
    const out = j?.responseData?.translatedText;
    return j?.responseStatus === 200 && typeof out === 'string' ? out : '';
  } catch { return ''; }
}

/** English → Vietnamese: a person's translation from the bundled Tatoeba sentences if this exact sentence is there,
 *  else machine translation, Google first, MyMemory as fallback. Returns '' when neither gives
 *  plausible Vietnamese, so the user can type it. */
export async function translateVi(text: string, f: Fetch = cachedFetch): Promise<string> {
  const t = text.trim();
  if (!t) return '';
  const human = await humanVi(t);
  if (human) return human;
  return plausibleVi(t, await googleVi(t, f)) || plausibleVi(t, await myMemoryVi(t, f));
}

/** Runs async tasks with limited parallelism (to be polite to free APIs). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>, onEach?: (r: R, i: number) => void): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); onEach?.(out[i], i); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Adds a picked suggestion, filling an empty row first and skipping duplicates. */
export function addPicked(w: Pick<Word, 'collocations' | 'examples'>, c: Collocation, ex: Example | null): Partial<Word> {
  const has = w.collocations.some(x => x.phrase.trim().toLowerCase() === c.phrase.toLowerCase());
  const colls = has ? w.collocations : [...w.collocations.filter(x => x.phrase.trim()), c];
  const exHas = !ex || w.examples.some(x => x.en.trim().toLowerCase() === ex.en.toLowerCase());
  const examples = exHas ? w.examples : [...w.examples.filter(x => x.en.trim()), ex!];
  return { collocations: colls, examples };
}
