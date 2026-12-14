import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { loadTodayPicks, saveTodayPicks, setPicked } from '../src/lib/todaypicks';

const at = (s: string) => new Date(s).getTime();

describe('today picks', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });

  it('adds and removes words, keeping pick order and no duplicates', async () => {
    const now = at('2026-12-14T10:00:00');
    await setPicked([3, 1], true, now);
    await setPicked([1, 5], true, now);
    expect(await loadTodayPicks(now)).toEqual([3, 1, 5]);
    await setPicked([1], false, now);
    expect(await loadTodayPicks(now)).toEqual([3, 5]);
  });

  it('lasts the whole study day and is empty again the next day (day starts at 04:00)', async () => {
    await saveTodayPicks([7, 8], at('2026-12-14T09:00:00'));
    expect(await loadTodayPicks(at('2026-12-15T03:30:00'))).toEqual([7, 8]);
    expect(await loadTodayPicks(at('2026-12-15T04:30:00'))).toEqual([]);
    expect(await setPicked([9], true, at('2026-12-15T05:00:00'))).toEqual([9]);
  });
});
