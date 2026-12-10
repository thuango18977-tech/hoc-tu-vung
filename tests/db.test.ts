import { describe, it, expect, beforeEach } from 'vitest';
import { db, getSettings, saveSettings } from '../src/lib/db';

beforeEach(async () => { await db.delete(); await db.open(); });

describe('settings', () => {
  it('returns defaults on empty db', async () => {
    expect(await getSettings()).toEqual({ newPerDay: 10, maxPractice: 5, theme: 'system', retention: 0.9, maxReviews: 0, maxInterval: 36500, fuzz: false });
  });
  it('persists partial updates', async () => {
    await saveSettings({ newPerDay: 15 });
    expect((await getSettings()).newPerDay).toBe(15);
  });
});
