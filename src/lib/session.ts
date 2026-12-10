import { isDue, retrievability } from './srs';
import type { Settings, Word } from './types';

/** reviewsToday: SRS reviews already done today (for the daily limit). */
export interface TodayInfo { practicedToday: Set<number>; newToday: number; reviewsToday?: number }
/** held: due reviews left for another day by the daily limit. */
export interface Session { reviews: Word[]; practice: Word[]; fresh: Word[]; held: number }

export function buildSession(words: Word[], today: TodayInfo, settings: Settings, now: number): Session {
  let reviews = words
    .filter(w => w.state !== 'new' && w.srs && isDue(w.srs, now))
    .sort((a, b) => a.srs!.due - b.srs!.due);
  let held = 0;
  const max = settings.maxReviews ?? 0;
  if (max > 0) {
    const room = Math.max(0, max - (today.reviewsToday ?? 0));
    if (reviews.length > room) {
      // Over the limit: the words most likely forgotten go first; the rest wait.
      const keep = new Set([...reviews].sort((a, b) => retrievability(a.srs!, now) - retrievability(b.srs!, now)).slice(0, room));
      held = reviews.length - keep.size;
      reviews = reviews.filter(w => keep.has(w));
    }
  }
  const practice = words
    .filter(w => w.state === 'practicing' && !today.practicedToday.has(w.id!))
    .slice(0, settings.maxPractice);
  const fresh = words
    .filter(w => w.state === 'new')
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, Math.max(0, settings.newPerDay - today.newToday));
  return { reviews, practice, fresh, held };
}
