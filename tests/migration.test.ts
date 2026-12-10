import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';
import { db } from '../src/lib/db';

describe('schema v1 → v2', () => {
  it('keeps existing words and adds the folders table', async () => {
    db.close();
    await Dexie.delete('vocab-app');
    const old = new Dexie('vocab-app');
    old.version(1).stores({ decks: '++id,name', words: '++id,deckId,[deckId+termKey],state', attempts: '++id,wordId,day', reviews: '++id,wordId,day', studyDays: 'day', meta: 'key' });
    await old.table('words').add({ deckId: 1, term: 'stress', termKey: 'stress', meaning: 'ứng suất', collocations: [], examples: [], state: 'remembering', srs: null, nextCollocation: 0, createdAt: 0 });
    old.close();
    await db.open();
    expect(db.verno).toBe(2);
    const words = await db.words.toArray();
    expect(words.map(w => w.term)).toEqual(['stress']);
    expect(await db.folders.count()).toBe(0);
    await db.words.update(words[0].id!, { folderIds: [3] });
    expect(await db.words.where('folderIds').equals(3).count()).toBe(1);
  });
});
