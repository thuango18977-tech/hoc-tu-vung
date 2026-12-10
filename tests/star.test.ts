import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { toggleStar } from '../src/lib/actions';
import { exportAll, restoreAll } from '../src/lib/backup';

let id: number;
beforeEach(async () => {
  await db.delete(); await db.open();
  const deckId = await db.decks.add({ name: 'D', createdAt: 1 });
  // An older record without the starred field.
  id = await db.words.add({ deckId, term: 'hammer', termKey: 'hammer', meaning: 'cái búa', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 1 });
});

describe('star mark', () => {
  it('treats a missing field as not starred and toggles it', async () => {
    expect(await toggleStar(id)).toBe(true);
    expect((await db.words.get(id))!.starred).toBe(true);
    expect(await toggleStar(id)).toBe(false);
    const w = (await db.words.get(id))!;
    expect(w.starred).toBe(false);
    expect(w.meaning).toBe('cái búa');
  });
  it('is kept by backup and restore', async () => {
    await toggleStar(id);
    const json = await exportAll();
    await db.words.clear();
    await restoreAll(json);
    expect((await db.words.get(id))!.starred).toBe(true);
  });
});
