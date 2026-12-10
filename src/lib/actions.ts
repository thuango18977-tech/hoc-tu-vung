import { db, getSettings } from './db';
import { dayKey } from './day';
import { recordActivity } from './activity';
import { afterAttempt, afterLearn, afterReview } from './progress';
import { buildSession, type Session } from './session';
import type { Grade, Word } from './types';

export async function learnWord(w: Word, now = Date.now()): Promise<Word> {
  const next = afterLearn(w, now);
  await db.words.put(next);
  await recordActivity('newWord', now);
  return next;
}

export async function reviewWord(w: Word, grade: Grade, now = Date.now()): Promise<Word> {
  const next = afterReview(w, grade, now, await getSettings());
  await db.words.put(next);
  await db.reviews.add({ wordId: w.id!, grade, at: now, day: dayKey(now) });
  await recordActivity('review', now);
  return next;
}

export async function saveAttempt(w: Word, a: { phrase: string; mode: 'write' | 'speak'; text: string; correct: boolean }, now = Date.now()): Promise<Word> {
  await db.attempts.add({ ...a, wordId: w.id!, at: now, day: dayKey(now) });
  const all = await db.attempts.where('wordId').equals(w.id!).toArray();
  const next = afterAttempt(w, all);
  await db.words.put(next);
  await recordActivity('attempt', now);
  return next;
}

/** Today's SRS session; with folderId, only words in that folder. */
export async function loadSession(now = Date.now(), folderId?: number): Promise<Session> {
  const today = dayKey(now);
  const [allWords, todayAttempts, day, settings] = await Promise.all([
    db.words.toArray(),
    db.attempts.where('day').equals(today).toArray(),
    db.studyDays.get(today),
    getSettings(),
  ]);
  const words = folderId === undefined ? allWords : allWords.filter(w => w.folderIds?.includes(folderId));
  const practicedToday = new Set(todayAttempts.filter(a => a.correct).map(a => a.wordId));
  return buildSession(words, { practicedToday, newToday: day?.newWords ?? 0, reviewsToday: day?.reviews ?? 0 }, settings, now);
}

/** Flips the star mark of a word, reading the stored record so other fields are never overwritten. */
export async function toggleStar(id: number): Promise<boolean> {
  return db.transaction('rw', db.words, async () => {
    const w = await db.words.get(id);
    if (!w) throw new Error('Không tìm thấy từ');
    const starred = !w.starred;
    await db.words.update(id, { starred });
    return starred;
  });
}

/**
 * A word missed in Nghe chép or Speaking. Light touch, no SRS penalty:
 * counts the miss (for a later "words I often miss" list) and, if the word is already in the SRS
 * schedule but not due yet, moves its next review to now so it comes up in today's review.
 * The interval and stability stay as they are; the real grade is given in that review.
 * New words (not learned yet) only get the count.
 * pullDue: false only counts the miss (free practice on Luyện tập, which leaves the SRS schedule alone).
 */
export async function markMissed(id: number, now = Date.now(), opts: { pullDue?: boolean } = {}): Promise<Word | undefined> {
  const pullDue = opts.pullDue ?? true;
  return db.transaction('rw', db.words, async () => {
    const w = await db.words.get(id);
    if (!w) return undefined;
    const next: Word = { ...w, missCount: (w.missCount ?? 0) + 1, lastMissAt: now };
    if (pullDue && w.srs && w.state !== 'new' && w.srs.due > now) next.srs = { ...w.srs, due: now };
    await db.words.put(next);
    return next;
  });
}
