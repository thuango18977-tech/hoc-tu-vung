import { applyReview, initSrs, intervalDays, type SrsParams } from './srs';
import type { Attempt, Grade, Word } from './types';

export const PRACTICE_AFTER_DAYS = 3;
export const MASTERY_DAYS = 3;

export function afterLearn(w: Word, now: number): Word {
  return { ...w, state: 'remembering', srs: initSrs(now) };
}

export function afterReview(w: Word, grade: Grade, now: number, params?: SrsParams): Word {
  const srs = applyReview(w.srs ?? initSrs(now), grade, now, params);
  let state = w.state;
  if (state === 'mastered' && grade === 1) state = 'remembering';
  else if (state === 'remembering' && intervalDays(srs) >= PRACTICE_AFTER_DAYS) state = 'practicing';
  return { ...w, srs, state, nextCollocation: w.nextCollocation + 1 };
}

/** Mastered = correct uses on MASTERY_DAYS distinct days, with at least one write and one speak. */
export function isMastered(attempts: Attempt[]): boolean {
  const ok = attempts.filter(a => a.correct);
  const days = new Set(ok.map(a => a.day));
  return days.size >= MASTERY_DAYS && ok.some(a => a.mode === 'write') && ok.some(a => a.mode === 'speak');
}

export function afterAttempt(w: Word, attempts: Attempt[]): Word {
  if (w.state === 'practicing' && isMastered(attempts)) return { ...w, state: 'mastered' };
  return w;
}
