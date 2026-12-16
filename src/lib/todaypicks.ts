import { db } from './db';
import { dayKey } from './day';

/**
 * "Từ luyện hôm nay": words the user picks on the Hôm nay page to practise during the day.
 * Kept in meta (so backups carry it) together with the study day it was made for;
 * on a new study day (from 04:00) the list starts empty again.
 */
export const TODAY_PICKS_KEY = 'today-picks';
export interface StoredPicks { day: string; ids: number[]; at?: number }

export async function loadTodayPicks(now = Date.now()): Promise<number[]> {
  const v = (await db.meta.get(TODAY_PICKS_KEY))?.value as StoredPicks | undefined;
  return v && v.day === dayKey(now) && Array.isArray(v.ids) ? v.ids : [];
}

export async function saveTodayPicks(ids: number[], now = Date.now()): Promise<void> {
  await db.meta.put({ key: TODAY_PICKS_KEY, value: { day: dayKey(now), ids: [...new Set(ids)], at: now } satisfies StoredPicks });
}

/** Adds the words when add is true, otherwise takes them off; keeps the order they were picked in. */
export async function setPicked(ids: number[], add: boolean, now = Date.now()): Promise<number[]> {
  const cur = await loadTodayPicks(now);
  const drop = new Set(ids);
  const next = add ? [...cur, ...ids.filter(id => !cur.includes(id))] : cur.filter(id => !drop.has(id));
  await saveTodayPicks(next, now);
  return next;
}
