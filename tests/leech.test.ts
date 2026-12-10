import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { clearMistakes, loadMistakes, rankMistakes } from '../src/lib/leech';
import { markMissed } from '../src/lib/actions';
import type { Word } from '../src/lib/types';

const w = (id: number, extra: Partial<Word> = {}): Word => ({
  id, deckId: 1, term: 't' + id, termKey: 't' + id, meaning: 'm', collocations: [], examples: [],
  state: 'remembering', srs: null, nextCollocation: 0, createdAt: 1, ...extra,
});

describe('rankMistakes', () => {
  it('adds practice misses and "Quên" reviews, most first, and ignores words with none', () => {
    const words = [w(1, { missCount: 1, lastMissAt: 50 }), w(2, { missCount: 2, lastMissAt: 10 }), w(3)];
    const reviews = [
      { wordId: 1, grade: 1 as const, at: 100, day: 'd' }, { wordId: 1, grade: 1 as const, at: 200, day: 'd' },
      { wordId: 2, grade: 3 as const, at: 100, day: 'd' }, { wordId: 3, grade: 2 as const, at: 100, day: 'd' },
    ];
    const r = rankMistakes(words, reviews);
    expect(r.map(m => [m.word.id, m.misses, m.forgets, m.total, m.lastAt])).toEqual([[1, 1, 2, 3, 200], [2, 2, 0, 2, 10]]);
  });
  it('ignores lapses before the word was marked as remembered', () => {
    const r = rankMistakes([w(1, { missResetAt: 150 })], [{ wordId: 1, grade: 1, at: 100, day: 'd' }, { wordId: 1, grade: 1, at: 200, day: 'd' }]);
    expect(r[0].forgets).toBe(1);
  });
});

describe('mistake list in the database', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });
  it('counts misses from free practice without touching the SRS schedule, and clears them', async () => {
    const due = Date.now() + 5 * 86400_000;
    const id = await db.words.add({ ...w(0), id: undefined, srs: { due, stability: 5, difficulty: 5, elapsed_days: 0, scheduled_days: 5, reps: 2, lapses: 0, state: 2 } });
    await markMissed(id, Date.now(), { pullDue: false });
    expect((await db.words.get(id))!.srs!.due).toBe(due);
    expect((await loadMistakes()).map(m => m.total)).toEqual([1]);
    await clearMistakes([id]);
    expect(await loadMistakes()).toEqual([]);
  });
  it('filters by folder', async () => {
    await db.words.add({ ...w(0), id: undefined, missCount: 1, folderIds: [7] });
    await db.words.add({ ...w(0), id: undefined, term: 'x', termKey: 'x', missCount: 1 });
    expect(await loadMistakes(7)).toHaveLength(1);
    expect(await loadMistakes()).toHaveLength(2);
  });
});
