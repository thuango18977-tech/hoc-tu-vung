import { isDue } from './srs';
import type { Settings, Word } from './types';

export interface TodayInfo { practicedToday: Set<number>; newToday: number }
export interface Session { reviews: Word[]; practice: Word[]; fresh: Word[] }

export function buildSession(words: Word[], today: TodayInfo, settings: Settings, now: number): Session {
  const reviews = words
    .filter(w => w.state !== 'new' && w.srs && isDue(w.srs, now))
    .sort((a, b) => a.srs!.due - b.srs!.due);
  const practice = words
    .filter(w => w.state === 'practicing' && !today.practicedToday.has(w.id!))
    .slice(0, settings.maxPractice);
  const fresh = words
    .filter(w => w.state === 'new')
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, Math.max(0, settings.newPerDay - today.newToday));
  return { reviews, practice, fresh };
}
