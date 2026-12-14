/**
 * Which preposition usually follows a word, from Datamuse "frequent followers" (rel_bga, Google Books n-grams).
 * This works for any word, not only those in the hand-made lists: "claim" → "to", "depend" → "on".
 * The request is the same one the collocation suggestions make, so it is shared through the HTTP cache.
 */
import { cachedFetch } from './httpcache';
import { PREPOSITIONS } from './prepositions';

export interface Follower { word: string; score?: number }
type Fetch = typeof fetch;

export const followersUrl = (word: string) => `https://api.datamuse.com/words?md=p&max=60&rel_bga=${encodeURIComponent(word.trim().toLowerCase())}`;

export async function fetchFollowers(word: string, f: Fetch = cachedFetch): Promise<Follower[]> {
  try {
    const r = await f(followersUrl(word));
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch { return []; }
}

/** Prepositions that follow the word, most frequent first, with their share of all preposition followers. */
export function prepFollowers(list: Follower[]): { prep: string; share: number }[] {
  const preps = list.filter(x => PREPOSITIONS.has(x.word.toLowerCase()) && (x.score ?? 0) > 0);
  const total = preps.reduce((s, x) => s + (x.score ?? 0), 0);
  return preps.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map(x => ({ prep: x.word.toLowerCase(), share: (x.score ?? 0) / total }));
}

/**
 * The one preposition that clearly goes with the word: the most frequent, at least twice as frequent as the next.
 * "to" counts only when the word is not usually followed by a verb ("decide to go") — the caller passes `toOk`.
 */
export function usualPrep(list: Follower[], toOk = true): string {
  const p = prepFollowers(list).filter(x => toOk || x.prep !== 'to');
  if (!p.length) return '';
  // With "to" set aside, what is left must still be a real share of everything that follows the word.
  if (!toOk && p[0].share < 0.25) return '';
  if (p.length > 1 && p[0].share < 2 * p[1].share) return '';
  // "of" follows almost every noun ("accuracy of", "load of"): only when it is nearly the only one.
  if (p[0].prep === 'of' && p[0].share < 0.6) return '';
  return p[0].prep;
}

/** Prepositions common enough after the word to be a real pair (at least 5% of its prepositions). */
export function commonPreps(list: Follower[]): Set<string> {
  return new Set(prepFollowers(list).filter(x => x.share >= 0.05).map(x => x.prep));
}
