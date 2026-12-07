import { describe, it, expect } from 'vitest';
import { afterLearn, afterReview, afterAttempt } from '../src/lib/progress';
import { intervalDays, isDue, pickCollocation } from '../src/lib/srs';
import type { Attempt, Word } from '../src/lib/types';

const DAY = 86400_000;
const t0 = new Date(2026, 11, 7, 10).getTime();

const word = (over: Partial<Word> = {}): Word => ({
  id: 1, deckId: 1, term: 'tolerance', termKey: 'tolerance', meaning: 'dung sai',
  collocations: [{ phrase: 'tight tolerance', meaning: 'dung sai hẹp' }, { phrase: 'within tolerance', meaning: 'trong dung sai' }],
  examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: t0, ...over,
});

const att = (day: string, mode: 'write' | 'speak', correct = true): Attempt =>
  ({ wordId: 1, phrase: 'p', mode, text: 't', correct, at: t0, day });

describe('learn and review', () => {
  it('learn moves new to remembering with a due card', () => {
    const w = afterLearn(word(), t0);
    expect(w.state).toBe('remembering');
    expect(w.srs).not.toBeNull();
  });
  it('good reviews reach practicing once interval >= 3 days', () => {
    let w = afterLearn(word(), t0);
    let now = t0;
    for (let i = 0; i < 10 && w.state === 'remembering'; i++) {
      now = Math.max(now, w.srs!.due);
      w = afterReview(w, 3, now);
    }
    expect(w.state).toBe('practicing');
    expect(intervalDays(w.srs!)).toBeGreaterThanOrEqual(3);
  });
  it('review rotates collocations', () => {
    const w = afterReview(afterLearn(word(), t0), 3, t0);
    expect(w.nextCollocation).toBe(1);
    expect(pickCollocation(w).phrase).toBe('within tolerance');
  });
  it('again on mastered goes back to remembering', () => {
    const m = { ...afterLearn(word(), t0), state: 'mastered' as const };
    expect(afterReview(m, 1, t0).state).toBe('remembering');
  });
  it('isDue compares due time', () => {
    const w = afterLearn(word(), t0);
    expect(isDue(w.srs!, w.srs!.due)).toBe(true);
    expect(isDue(w.srs!, w.srs!.due - 1)).toBe(false);
  });
  it('word without collocations falls back to term', () => {
    expect(pickCollocation(word({ collocations: [] }))).toEqual({ phrase: 'tolerance', meaning: 'dung sai' });
  });
});

describe('mastery', () => {
  const p = word({ state: 'practicing' });
  it('3 correct the same day is not enough', () => {
    expect(afterAttempt(p, [att('d1', 'write'), att('d1', 'speak'), att('d1', 'write')]).state).toBe('practicing');
  });
  it('3 days of writing only is not enough', () => {
    expect(afterAttempt(p, [att('d1', 'write'), att('d2', 'write'), att('d3', 'write')]).state).toBe('practicing');
  });
  it('write + speak over 3 days masters', () => {
    expect(afterAttempt(p, [att('d1', 'write'), att('d2', 'speak'), att('d3', 'write')]).state).toBe('mastered');
  });
  it('incorrect attempts do not count', () => {
    expect(afterAttempt(p, [att('d1', 'write'), att('d2', 'speak'), att('d3', 'write', false)]).state).toBe('practicing');
  });
});
