import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { dayKey, computeStreak, longestStreak, shiftDay } from '../src/lib/day';
import { recordActivity, addSeconds } from '../src/lib/activity';

describe('dayKey', () => {
  it('uses a 4am boundary', () => {
    expect(dayKey(new Date(2026, 11, 8, 0, 30).getTime())).toBe('2026-12-07');
    expect(dayKey(new Date(2026, 11, 8, 3, 59).getTime())).toBe('2026-12-07');
    expect(dayKey(new Date(2026, 11, 8, 4, 0).getTime())).toBe('2026-12-08');
  });
  it('shifts days across months', () => {
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
  });
});

describe('streak', () => {
  it('counts up to yesterday when today is empty', () => {
    expect(computeStreak(['2026-12-05', '2026-12-06'], '2026-12-07')).toBe(2);
  });
  it('includes today', () => {
    expect(computeStreak(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07')).toBe(3);
  });
  it('resets after a gap', () => {
    expect(computeStreak(['2026-12-01', '2026-12-05'], '2026-12-07')).toBe(0);
    expect(computeStreak(['2026-12-01', '2026-12-03', '2026-12-04'], '2026-12-04')).toBe(2);
  });
  it('longest streak over gaps', () => {
    expect(longestStreak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-06', '2026-12-07'])).toBe(3);
    expect(longestStreak([])).toBe(0);
  });
});

describe('activity', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });
  it('accumulates per study day', async () => {
    const t = new Date(2026, 11, 8, 0, 30).getTime();
    await recordActivity('review', t);
    await recordActivity('review', t);
    await recordActivity('newWord', t);
    await addSeconds(90, t);
    expect(await db.studyDays.get('2026-12-07')).toMatchObject({ day: '2026-12-07', seconds: 90, reviews: 2, newWords: 1, attempts: 0 });
    const row = (await db.studyDays.get('2026-12-07'))!;
    expect(Object.values(row.byDevice!)).toEqual([{ seconds: 90, reviews: 2, newWords: 1, attempts: 0 }]);
  });
});
