import { createEmptyCard, fsrs, default_w, type Card, type FSRS, type Grade as FsrsGrade } from 'ts-fsrs';
import type { Collocation, Grade, Settings, SrsCard, Word } from './types';

/** FSRS options taken from Settings. */
export type SrsParams = Pick<Settings, 'retention' | 'maxInterval' | 'fuzz' | 'fsrsW'>;
export const DEFAULT_SRS: SrsParams = { retention: 0.9, maxInterval: 36500, fuzz: false };

// FSRS-5 forgetting curve: R(t, S) = (1 + FACTOR * t / S) ^ DECAY.
export const DECAY = -0.5;
export const FACTOR = 19 / 81;
export const DEFAULT_W: readonly number[] = default_w;

const cache = new Map<string, FSRS>();
function scheduler(p: SrsParams): FSRS {
  const key = JSON.stringify([p.retention, p.maxInterval, p.fuzz, p.fsrsW ?? null]);
  let s = cache.get(key);
  if (!s) {
    s = fsrs({ request_retention: p.retention, maximum_interval: p.maxInterval, enable_fuzz: p.fuzz, ...(p.fsrsW ? { w: p.fsrsW } : {}) });
    cache.set(key, s);
  }
  return s;
}

function toStored(c: Card): SrsCard {
  return {
    due: c.due.getTime(), stability: c.stability, difficulty: c.difficulty,
    elapsed_days: c.elapsed_days, scheduled_days: c.scheduled_days, reps: c.reps,
    lapses: c.lapses, state: c.state, last_review: c.last_review?.getTime(),
  };
}

function fromStored(s: SrsCard): Card {
  return {
    ...s, due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined,
  } as Card;
}

export function initSrs(now: number): SrsCard {
  return toStored(createEmptyCard(new Date(now)));
}

export function applyReview(card: SrsCard, grade: Grade, now: number, params: SrsParams = DEFAULT_SRS): SrsCard {
  const next = toStored(scheduler(params).next(fromStored(card), new Date(now), grade as FsrsGrade).card);
  // ts-fsrs can go a day or two past maximum_interval for "Dễ" (kept longer than "Được"); hold it to the limit.
  if (next.scheduled_days > params.maxInterval) {
    next.scheduled_days = params.maxInterval;
    next.due = now + params.maxInterval * 86400_000;
  }
  return next;
}

export function isDue(card: SrsCard, now: number): boolean {
  return card.due <= now;
}

export function intervalDays(card: SrsCard): number {
  return card.scheduled_days;
}

export function forgettingCurve(days: number, stability: number): number {
  return Math.pow(1 + (FACTOR * days) / stability, DECAY);
}

/** Chance of remembering the word now (1 for a card never reviewed). */
export function retrievability(card: SrsCard, now: number): number {
  if (!card.last_review || card.stability <= 0) return 1;
  return forgettingCurve(Math.max(0, (now - card.last_review) / 86400_000), card.stability);
}

export function pickCollocation(w: Word): Collocation {
  if (!w.collocations.length) return { phrase: w.term, meaning: w.meaning };
  return w.collocations[w.nextCollocation % w.collocations.length];
}
