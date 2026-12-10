import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { fillMissingLevels, loadCefr, lookupLevel, posCode } from '../src/lib/cefr';
import { importIntoDeck, parseVocabJson } from '../src/lib/importer';
import { exportAll, restoreAll } from '../src/lib/backup';

beforeEach(async () => { await db.delete(); await db.open(); });

describe('posCode', () => {
  it('reads common spellings of the part of speech', () => {
    expect(posCode('noun')).toBe('n');
    expect(posCode('(n)')).toBe('n');
    expect(posCode('danh từ')).toBe('n');
    expect(posCode('v, n')).toBe('v');
    expect(posCode('adj')).toBe('j');
    expect(posCode('')).toBeUndefined();
  });
});

describe('lookupLevel (bundled CEFR-J + Octanove data)', () => {
  it('finds A1–C2 words', async () => {
    const t = await loadCefr();
    expect(lookupLevel(t, 'run')).toBe('A1');
    expect(lookupLevel(t, 'abandon')).toBe('B1');
    expect(lookupLevel(t, 'scrutinize')).toBe('C1');
    expect(lookupLevel(t, 'Scrutinise')).toBe('C1');
  });
  it('uses the part of speech when the word has several', async () => {
    const t = await loadCefr();
    expect(lookupLevel(t, 'stress', 'noun')).toBe('B1');
    expect(lookupLevel(t, 'stress', 'verb')).toBe('B2');
    expect(lookupLevel(t, 'stress')).toBe('B1');
  });
  it('handles inflected forms, "to" and unknown words', async () => {
    const t = await loadCefr();
    expect(lookupLevel(t, 'abandons')).toBe('B1');
    expect(lookupLevel(t, 'to abandon')).toBe('B1');
    expect(lookupLevel(t, 'qwertyuiop')).toBeNull();
    expect(lookupLevel(t, 'constructor')).toBeNull();
  });
});

describe('fillMissingLevels', () => {
  it('fills words not looked up yet and leaves hand-set levels alone', async () => {
    const base = { deckId: 1, meaning: 'x', collocations: [], examples: [], state: 'new' as const, srs: null, nextCollocation: 0, createdAt: 0 };
    await db.words.bulkAdd([
      { ...base, term: 'abandon', termKey: 'abandon', pos: 'verb' },
      { ...base, term: 'run', termKey: 'run', level: 'C2', levelManual: true },
      { ...base, term: 'zzzz', termKey: 'zzzz' },
    ]);
    expect(await fillMissingLevels()).toBe(2);
    const byTerm = Object.fromEntries((await db.words.toArray()).map(w => [w.term, w]));
    expect(byTerm.abandon.level).toBe('B1');
    expect(byTerm.run.level).toBe('C2');
    expect(byTerm.zzzz.level).toBeNull();
    expect(await fillMissingLevels()).toBe(0);
  });
});

describe('level in vocab-v1 import and backup', () => {
  it('keeps a level given in the file as chosen', async () => {
    const r = parseVocabJson(JSON.stringify({ format: 'vocab-v1', deck: 'd', words: [
      { term: 'tolerance', meaning: 'dung sai', level: 'b2' }, { term: 'run', meaning: 'chạy', level: 'Z9' }] }));
    expect(r.words[0].level).toBe('B2');
    expect(r.words[1].level).toBeUndefined();
    await importIntoDeck('d', r.words);
    const ws = await db.words.toArray(); const tol = ws.find(w => w.term === 'tolerance')!, run = ws.find(w => w.term === 'run')!;
    expect(tol).toMatchObject({ level: 'B2', levelManual: true });
    expect(run.level).toBeUndefined();
  });
  it('survives backup and restore', async () => {
    await db.words.add({ deckId: 1, term: 'run', termKey: 'run', meaning: 'chạy', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0, level: 'A2', levelManual: true });
    const json = await exportAll();
    await db.words.clear();
    await restoreAll(json);
    expect((await db.words.toArray())[0]).toMatchObject({ level: 'A2', levelManual: true });
  });
});
