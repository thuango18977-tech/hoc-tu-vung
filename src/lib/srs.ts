import { createEmptyCard, fsrs, type Card, type Grade as FsrsGrade } from 'ts-fsrs';
import type { Collocation, Grade, SrsCard, Word } from './types';

const scheduler = fsrs({ enable_fuzz: false });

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

export function applyReview(card: SrsCard, grade: Grade, now: number): SrsCard {
  return toStored(scheduler.next(fromStored(card), new Date(now), grade as FsrsGrade).card);
}

export function isDue(card: SrsCard, now: number): boolean {
  return card.due <= now;
}

export function intervalDays(card: SrsCard): number {
  return card.scheduled_days;
}

export function pickCollocation(w: Word): Collocation {
  if (!w.collocations.length) return { phrase: w.term, meaning: w.meaning };
  return w.collocations[w.nextCollocation % w.collocations.length];
}
