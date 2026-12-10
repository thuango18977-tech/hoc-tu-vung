import { DEFAULT_W, forgettingCurve } from './srs';
import type { Grade, ReviewLog } from './types';

/**
 * A small FSRS optimizer that runs in the browser.
 * It fits the four initial stabilities (w0–w3: how long a word is remembered after the first
 * Quên / Khó / Được / Dễ), which is the part that matters most for a young collection, the same
 * idea as the "pretrain" step of the official FSRS optimizer. The other 15 weights keep their defaults.
 * A log-normal prior around the defaults keeps the result sensible when there is little data.
 */

const DAY = 86400_000;
export const MIN_POINTS = 20;

export interface FirstPair { first: Grade; days: number; recalled: boolean }

const dayIndex = (day: string) => Math.round(Date.parse(day + 'T00:00:00Z') / DAY);

/** For each word: its first rating and the outcome of the first review on a later day. */
export function firstPairs(reviews: ReviewLog[]): FirstPair[] {
  const byWord = new Map<number, ReviewLog[]>();
  for (const r of reviews) (byWord.get(r.wordId) ?? byWord.set(r.wordId, []).get(r.wordId)!).push(r);
  const out: FirstPair[] = [];
  for (const list of byWord.values()) {
    list.sort((a, b) => a.at - b.at);
    const first = list[0];
    const next = list.find(r => dayIndex(r.day) > dayIndex(first.day));
    if (next) out.push({ first: first.grade, days: dayIndex(next.day) - dayIndex(first.day), recalled: next.grade > 1 });
  }
  return out;
}

/** Share of reviews remembered (not "Quên") among reviews at least a day after the previous one, in the last `days` days. */
export function trueRetention(reviews: ReviewLog[], now: number, days = 30): { n: number; rate: number | null } {
  const byWord = new Map<number, ReviewLog[]>();
  for (const r of reviews) (byWord.get(r.wordId) ?? byWord.set(r.wordId, []).get(r.wordId)!).push(r);
  let n = 0, ok = 0;
  for (const list of byWord.values()) {
    list.sort((a, b) => a.at - b.at);
    for (let i = 1; i < list.length; i++) {
      if (list[i].at < now - days * DAY || dayIndex(list[i].day) <= dayIndex(list[i - 1].day)) continue;
      n++; if (list[i].grade > 1) ok++;
    }
  }
  return { n, rate: n ? ok / n : null };
}

function fitStability(points: FirstPair[], prior: number): number {
  const loss = (lnS: number) => {
    const S = Math.exp(lnS);
    let l = 0.5 * (lnS - Math.log(prior)) ** 2; // prior, worth about one review
    for (const p of points) {
      const R = Math.min(1 - 1e-6, Math.max(1e-6, forgettingCurve(p.days, S)));
      l -= p.recalled ? Math.log(R) : Math.log(1 - R);
    }
    return l;
  };
  // Golden-section search on ln S over [0.1, 365] days.
  let a = Math.log(0.1), b = Math.log(365);
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 80; i++) {
    if (loss(c) < loss(d)) b = d; else a = c;
    c = b - g * (b - a); d = a + g * (b - a);
  }
  return Math.exp((a + b) / 2);
}

export interface OptimizeResult { w: number[]; points: number; perGrade: number[]; initial: number[] }

/** New FSRS weights, or null when there are fewer than MIN_POINTS usable reviews. */
export function optimize(reviews: ReviewLog[], base: readonly number[] = DEFAULT_W): OptimizeResult | null {
  const pairs = firstPairs(reviews);
  if (pairs.length < MIN_POINTS) return null;
  const s = [0, 1, 2, 3].map(i => {
    const pts = pairs.filter(p => p.first === i + 1);
    return pts.length ? fitStability(pts, DEFAULT_W[i]) : base[i];
  });
  // Better first answers must mean longer memory.
  for (let i = 1; i < 4; i++) s[i] = Math.max(s[i], s[i - 1]);
  const w = [...base];
  for (let i = 0; i < 4; i++) w[i] = Math.round(s[i] * 10000) / 10000;
  return { w, points: pairs.length, perGrade: [1, 2, 3, 4].map(g => pairs.filter(p => p.first === g).length), initial: w.slice(0, 4) };
}
