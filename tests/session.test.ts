import { describe, it, expect } from 'vitest';
import { buildSession } from '../src/lib/session';
import { initSrs } from '../src/lib/srs';
import { DEFAULT_SETTINGS } from '../src/lib/db';
import type { Word } from '../src/lib/types';

const now = new Date(2026, 11, 7, 10).getTime();
let id = 0;
const w = (state: Word['state'], due?: number, createdAt = 0): Word => ({
  id: ++id, deckId: 1, term: 't' + id, termKey: 't' + id, meaning: 'm', collocations: [], examples: [],
  state, srs: due === undefined ? null : { ...initSrs(now), due }, nextCollocation: 0, createdAt,
});

describe('buildSession', () => {
  it('splits words into reviews, practice and fresh with limits', () => {
    const words = [
      w('remembering', now - 10), w('remembering', now - 1000), w('remembering', now + 1000),
      ...Array.from({ length: 7 }, () => w('practicing', now + 1e9)),
      ...Array.from({ length: 12 }, (_, i) => w('new', undefined, 100 - i)),
    ];
    const s = buildSession(words, { practicedToday: new Set([words[3].id!]), newToday: 3 }, DEFAULT_SETTINGS, now);
    expect(s.reviews.map(x => x.id)).toEqual([words[1].id, words[0].id]);
    expect(s.practice).toHaveLength(5);
    expect(s.practice.some(x => x.id === words[3].id)).toBe(false);
    expect(s.fresh).toHaveLength(7);
    expect(s.fresh[0].createdAt).toBeLessThan(s.fresh[1].createdAt);
  });
  it('mastered words that are due are reviewed; no negative new count', () => {
    const words = [w('mastered', now - 1), w('new')];
    const s = buildSession(words, { practicedToday: new Set(), newToday: 50 }, DEFAULT_SETTINGS, now);
    expect(s.reviews).toHaveLength(1);
    expect(s.fresh).toHaveLength(0);
  });
});
