import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { addToFolder, createFolder, deleteFolder, removeFromFolder, renameFolder } from '../src/lib/folders';
import { importIntoDeck, parseVocabJson } from '../src/lib/importer';
import { exportAll, restoreAll } from '../src/lib/backup';
import { loadSession } from '../src/lib/actions';
import type { Word } from '../src/lib/types';

const word = (term: string): Word => ({ deckId: 1, term, termKey: term, meaning: 'm', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0 });

beforeEach(async () => { await db.delete(); await db.open(); });

describe('folders', () => {
  it('creates, renames and refuses duplicate or empty names', async () => {
    const id = await createFolder('  Cơ học  ');
    expect((await db.folders.get(id))!.name).toBe('Cơ học');
    await expect(createFolder('cơ HỌC')).rejects.toThrow('Đã có thư mục');
    await expect(createFolder('  ')).rejects.toThrow();
    await renameFolder(id, 'Sức bền vật liệu');
    expect((await db.folders.get(id))!.name).toBe('Sức bền vật liệu');
  });

  it('adds and removes words, and deleting a folder keeps its words', async () => {
    const f = await createFolder('A');
    const g = await createFolder('B');
    const [a, b] = await Promise.all([db.words.add(word('a')), db.words.add(word('b'))]);
    await addToFolder(f, [a, b]);
    await addToFolder(f, [a]);
    await addToFolder(g, [a]);
    expect((await db.words.where('folderIds').equals(f).toArray()).length).toBe(2);
    expect((await db.words.get(a))!.folderIds).toEqual([f, g]);
    await removeFromFolder(f, [b]);
    expect((await db.words.get(b))!.folderIds).toEqual([]);
    await deleteFolder(f);
    expect(await db.folders.get(f)).toBeUndefined();
    expect((await db.words.get(a))!.folderIds).toEqual([g]);
    expect(await db.words.count()).toBe(2);
  });

  it('limits the SRS session to one folder', async () => {
    const f = await createFolder('A');
    await db.words.add({ ...word('a'), folderIds: [f] });
    await db.words.add(word('b'));
    expect((await loadSession(Date.now())).fresh).toHaveLength(2);
    expect((await loadSession(Date.now(), f)).fresh.map(w => w.term)).toEqual(['a']);
  });

  it('imports folders from vocab-v1 by name', async () => {
    const existing = await createFolder('Cơ học');
    const parsed = parseVocabJson(JSON.stringify({ format: 'vocab-v1', deck: 'D', folder: 'Unit 1',
      words: [{ term: 'stress', meaning: 'ứng suất', folders: ['cơ học'] }, { term: 'beam', meaning: 'dầm' }] }));
    await importIntoDeck(parsed.deck, parsed.words);
    const unit = (await db.folders.where('name').equals('Unit 1').first())!;
    const stress = (await db.words.filter(w => w.termKey === 'stress').first())!;
    expect(stress.folderIds!.sort()).toEqual([existing, unit.id].sort());
    expect((await db.words.where('folderIds').equals(unit.id!).count())).toBe(2);
  });

  it('keeps folders through backup and restore', async () => {
    const f = await createFolder('A');
    const a = await db.words.add(word('a'));
    await addToFolder(f, [a]);
    const json = await exportAll();
    await deleteFolder(f);
    await restoreAll(json);
    expect((await db.folders.get(f))!.name).toBe('A');
    expect((await db.words.get(a))!.folderIds).toEqual([f]);
  });
});

import { folderNumber, sortFolders, listFolders, setFolderSort, getFolderSort } from '../src/lib/folders';
describe('folder sorting', () => {
  const fs = [
    { id: 1, name: 'Vocabulary 1' }, { id: 2, name: 'Vocabulary 10' }, { id: 3, name: 'Vocabulary 2' },
    { id: 4, name: 'Sức bền vật liệu' }, { id: 5, name: 'an toàn' },
  ];
  const names = (mode: Parameters<typeof sortFolders>[1]) => sortFolders(fs, mode).map(f => f.name);
  it('sorts names naturally, both ways, ignoring case', () => {
    expect(names('name-asc')).toEqual(['an toàn', 'Sức bền vật liệu', 'Vocabulary 1', 'Vocabulary 2', 'Vocabulary 10']);
    expect(names('name-desc')).toEqual(['Vocabulary 10', 'Vocabulary 2', 'Vocabulary 1', 'Sức bền vật liệu', 'an toàn']);
  });
  it('sorts by the number in the name, folders without a number last', () => {
    expect(names('num-asc')).toEqual(['Vocabulary 1', 'Vocabulary 2', 'Vocabulary 10', 'an toàn', 'Sức bền vật liệu']);
    expect(names('num-desc')).toEqual(['Vocabulary 10', 'Vocabulary 2', 'Vocabulary 1', 'an toàn', 'Sức bền vật liệu']);
    expect(folderNumber('Unit 3 part 12')).toBe(12);
    expect(folderNumber('Chủ đề')).toBeNull();
  });
  it('sorts by the order folders were added', () => {
    expect(names('new-first')).toEqual(['an toàn', 'Sức bền vật liệu', 'Vocabulary 2', 'Vocabulary 10', 'Vocabulary 1']);
    expect(names('old-first')).toEqual(['Vocabulary 1', 'Vocabulary 10', 'Vocabulary 2', 'Sức bền vật liệu', 'an toàn']);
  });
  it('remembers the chosen order and lists folders with it', async () => {
    for (const f of fs) await createFolder(f.name);
    expect((await listFolders()).map(f => f.name).slice(2)).toEqual(['Vocabulary 1', 'Vocabulary 2', 'Vocabulary 10']);
    setFolderSort('new-first');
    expect(getFolderSort()).toBe('new-first');
    expect((await listFolders())[0].name).toBe('an toàn');
    setFolderSort('name-asc');
  });
});
