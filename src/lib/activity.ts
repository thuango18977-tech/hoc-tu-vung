import { db } from './db';
import { dayKey } from './day';
import type { StudyDay } from './types';

const empty = (day: string): StudyDay => ({ day, seconds: 0, reviews: 0, newWords: 0, attempts: 0 });

async function bump(day: string, fn: (d: StudyDay) => void) {
  await db.transaction('rw', db.studyDays, async () => {
    const row = (await db.studyDays.get(day)) ?? empty(day);
    fn(row);
    await db.studyDays.put(row);
  });
}

export function recordActivity(kind: 'review' | 'newWord' | 'attempt', at = Date.now()) {
  const field = kind === 'review' ? 'reviews' : kind === 'newWord' ? 'newWords' : 'attempts';
  return bump(dayKey(at), d => { d[field]++; });
}

export function addSeconds(sec: number, at = Date.now()) {
  if (sec <= 0) return Promise.resolve();
  return bump(dayKey(at), d => { d.seconds += Math.round(sec); });
}
