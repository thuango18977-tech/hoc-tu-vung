import type { StudyDay } from './types';

const BOUNDARY_HOURS = 4;
const pad = (n: number) => String(n).padStart(2, '0');

/** Study-day key: local date, where a day starts at 04:00. */
export function dayKey(ts: number): string {
  const d = new Date(ts - BOUNDARY_HOURS * 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

/** Days that count toward the streak: at least one review, new word or attempt. */
export function activeDays(rows: StudyDay[]): string[] {
  return rows.filter(r => r.reviews + r.newWords + r.attempts > 0).map(r => r.day);
}

export function computeStreak(days: string[], today: string): number {
  const set = new Set(days);
  let cur = set.has(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (set.has(cur)) { n++; cur = shiftDay(cur, -1); }
  return n;
}

export function longestStreak(days: string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0, run = 0;
  sorted.forEach((d, i) => {
    run = i > 0 && shiftDay(sorted[i - 1], 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}
