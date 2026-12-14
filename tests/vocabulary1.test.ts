import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { createFolder, migrateVocabulary1, VOCAB1_NAME } from '../src/lib/folders';
import type { Word } from '../src/lib/types';

const word = (term: string, deckId = 1, folderIds?: number[]): Word => ({ deckId, term, termKey: term, meaning: 'm', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0, folderIds });

beforeEach(async () => { await db.delete(); await db.open(); });

describe('migrateVocabulary1', () => {
  it('waits while there are no words', async () => {
    expect(await migrateVocabulary1()).toBeNull();
    expect(await db.folders.count()).toBe(0);
  });

  it('puts every existing word into Vocabulary 1 once, keeping decks and other folders', async () => {
    const other = await createFolder('Cơ học');
    await db.words.bulkAdd([word('a', 1), word('b', 2, [other])]);
    const id = await migrateVocabulary1();
    expect(id).not.toBeNull();
    expect((await db.folders.get(id!))!.name).toBe(VOCAB1_NAME);
    const ws = await db.words.toArray();
    expect(ws.map(w => w.deckId)).toEqual([1, 2]);
    expect(ws.map(w => w.folderIds)).toEqual([[id], [other, id]]);

    // Never again: a later word is not added, and a deleted folder is not recreated.
    await db.words.add(word('c'));
    expect(await migrateVocabulary1()).toBeNull();
    expect((await db.words.where('folderIds').equals(id!).count())).toBe(2);
  });

  it('does not run again on a device that received the folder through sync', async () => {
    const v1 = await createFolder(VOCAB1_NAME);
    const other = await createFolder('Cơ học');
    await db.words.bulkAdd([word('a', 1, [v1]), word('b', 1, [other])]);
    expect(await migrateVocabulary1()).toBeNull();
    expect((await db.words.toArray()).map(w => w.folderIds)).toEqual([[v1], [other]]);
  });

  it('is safe when two runs start at once', async () => {
    await db.words.add(word('a'));
    const [x, y] = await Promise.all([migrateVocabulary1(), migrateVocabulary1()]);
    expect([x, y].filter(v => v !== null)).toHaveLength(1);
    expect(await db.folders.count()).toBe(1);
  });
});
