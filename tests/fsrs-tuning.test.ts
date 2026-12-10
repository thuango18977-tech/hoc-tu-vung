import { describe, it, expect } from 'vitest';
import { firstPairs, optimize, trueRetention, MIN_POINTS } from '../src/lib/optimizer';
import { applyReview, forgettingCurve, initSrs, DEFAULT_W } from '../src/lib/srs';
import { buildSession } from '../src/lib/session';
import { DEFAULT_SETTINGS } from '../src/lib/db';
import type { Grade, ReviewLog, Word } from '../src/lib/types';

const DAY = 86400_000;
const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * DAY).toISOString().slice(0, 10);

/** Deterministic pseudo-random numbers. */
function rng(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

describe('FSRS settings', () => {
  it('a higher target retention gives shorter intervals', () => {
    const now = Date.UTC(2026, 0, 1);
    const learned = applyReview(initSrs(now), 3, now);
    const later = now + 3 * DAY;
    const lo = applyReview(learned, 3, later, { retention: 0.8, maxInterval: 36500, fuzz: false });
    const hi = applyReview(learned, 3, later, { retention: 0.95, maxInterval: 36500, fuzz: false });
    expect(hi.scheduled_days).toBeLessThan(lo.scheduled_days);
  });
  it('respects the maximum interval', () => {
    let c = initSrs(0), t = 0;
    for (let i = 0; i < 8; i++) { c = applyReview(c, 4, t, { retention: 0.8, maxInterval: 30, fuzz: false }); t = c.due; }
    expect(c.scheduled_days).toBeLessThanOrEqual(30);
  });
});

describe('daily review limit', () => {
  const now = Date.UTC(2026, 5, 1);
  const word = (id: number, lastDaysAgo: number, stability: number): Word => ({
    id, deckId: 1, term: 't' + id, termKey: 't' + id, meaning: '', collocations: [], examples: [], state: 'remembering', nextCollocation: 0, createdAt: 0,
    srs: { due: now - DAY, stability, difficulty: 5, elapsed_days: 0, scheduled_days: 1, reps: 2, lapses: 0, state: 2, last_review: now - lastDaysAgo * DAY },
  });
  const words = [word(1, 2, 10), word(2, 30, 2), word(3, 5, 5), word(4, 3, 30)];
  it('keeps the words most likely forgotten and holds the rest', () => {
    const s = buildSession(words, { practicedToday: new Set(), newToday: 0, reviewsToday: 0 }, { ...DEFAULT_SETTINGS, maxReviews: 2 }, now);
    expect(s.reviews.map(w => w.id).sort()).toEqual([2, 3]);
    expect(s.held).toBe(2);
  });
  it('counts reviews already done today', () => {
    const s = buildSession(words, { practicedToday: new Set(), newToday: 0, reviewsToday: 1 }, { ...DEFAULT_SETTINGS, maxReviews: 2 }, now);
    expect(s.reviews).toHaveLength(1);
    expect(buildSession(words, { practicedToday: new Set(), newToday: 0 }, DEFAULT_SETTINGS, now).reviews).toHaveLength(4);
  });
});

describe('optimizer', () => {
  it('needs enough data', () => {
    expect(optimize([])).toBeNull();
  });
  it('pairs the first rating with the first review on a later day', () => {
    const logs: ReviewLog[] = [
      { wordId: 1, grade: 3, at: 1, day: day(0) }, { wordId: 1, grade: 3, at: 2, day: day(0) }, { wordId: 1, grade: 1, at: 3, day: day(4) },
      { wordId: 2, grade: 4, at: 1, day: day(0) },
    ];
    expect(firstPairs(logs)).toEqual([{ first: 3, days: 4, recalled: false }]);
  });
  it('recovers the initial stability from simulated reviews', () => {
    const r = rng(7);
    const logs: ReviewLog[] = [];
    const trueS: Record<Grade, number> = { 1: 0.4, 2: 1.2, 3: 8, 4: 15.7 };
    let id = 0;
    for (const g of [1, 2, 3, 4] as Grade[]) {
      const n = g === 3 ? 400 : 30;
      for (let i = 0; i < n; i++) {
        id++;
        const days = 1 + Math.floor(r() * 20);
        const recalled = r() < forgettingCurve(days, trueS[g]);
        logs.push({ wordId: id, grade: g, at: 0, day: day(0) }, { wordId: id, grade: recalled ? 3 : 1, at: days * DAY, day: day(days) });
      }
    }
    const res = optimize(logs)!;
    expect(res.points).toBe(490);
    expect(res.w[2]).toBeGreaterThan(6);
    expect(res.w[2]).toBeLessThan(10.5);
    expect(res.w.slice(4)).toEqual(DEFAULT_W.slice(4));
    for (let i = 1; i < 4; i++) expect(res.w[i]).toBeGreaterThanOrEqual(res.w[i - 1]);
    expect(MIN_POINTS).toBeGreaterThan(0);
  });
  it('measures true retention over reviews a day or more apart', () => {
    const now = 40 * DAY + Date.UTC(2026, 0, 1);
    const logs: ReviewLog[] = [
      { wordId: 1, grade: 3, at: now - 10 * DAY, day: day(30) }, { wordId: 1, grade: 3, at: now - 5 * DAY, day: day(35) },
      { wordId: 2, grade: 3, at: now - 10 * DAY, day: day(30) }, { wordId: 2, grade: 1, at: now - 5 * DAY, day: day(35) }, { wordId: 2, grade: 3, at: now - 5 * DAY + 1000, day: day(35) },
    ];
    expect(trueRetention(logs, now)).toEqual({ n: 2, rate: 0.5 });
  });
});
