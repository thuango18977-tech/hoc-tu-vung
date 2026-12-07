import { describe, it, expect, beforeEach } from 'vitest';
import { db, getSettings } from '../src/lib/db';
import { exportAll, restoreAll } from '../src/lib/backup';

beforeEach(async () => {
  await db.delete(); await db.open();
  await db.decks.add({ name: 'D', createdAt: 1 });
  await db.studyDays.put({ day: '2026-12-07', seconds: 60, reviews: 1, newWords: 0, attempts: 0 });
});

describe('backup', () => {
  it('round-trips all data', async () => {
    const json = await exportAll();
    expect((await getSettings()).lastBackupAt).toBeTypeOf('number');
    await db.decks.clear(); await db.studyDays.clear();
    await restoreAll(json);
    expect((await db.decks.toArray())[0].name).toBe('D');
    expect(await db.studyDays.get('2026-12-07')).toBeTruthy();
  });
  it('rejects invalid files and keeps data', async () => {
    await expect(restoreAll('nope')).rejects.toThrow();
    await expect(restoreAll('{"format":"vocab-backup-v1","tables":{"decks":5}}')).rejects.toThrow();
    expect(await db.decks.count()).toBe(1);
  });
});
