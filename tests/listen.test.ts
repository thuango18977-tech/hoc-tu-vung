import { describe, it, expect, beforeEach } from 'vitest';
import { compareSentence, pickSentence, buildSentenceSet, situationFor, SITUATIONS } from '../src/lib/listen';
import { db } from '../src/lib/db';
import { markMissed } from '../src/lib/actions';
import { initSrs } from '../src/lib/srs';
import type { Word } from '../src/lib/types';

const base = (p: Partial<Word>): Word => ({ id: 1, deckId: 1, term: 'tolerance', termKey: 'tolerance', meaning: 'dung sai',
  collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0, ...p });

describe('compareSentence', () => {
  const model = "The parts don't meet the tight tolerance.";
  it('ignores case, punctuation and contractions', () => {
    expect(compareSentence('the parts do not meet the tight tolerance', model).verdict).toBe('correct');
    expect(compareSentence("The parts don't meet the tight tolerance.", model).verdict).toBe('correct');
  });
  it('marks a misspelled word as a typo, not correct', () => {
    const r = compareSentence("the parts don't meet the tight tolerence", model);
    expect(r.verdict).toBe('close');
    expect(r.model.at(-1)).toEqual({ text: 'tolerance.', status: 'typo' });
  });
  it('marks missing and extra words', () => {
    const r = compareSentence("the parts don't meet the very tolerance", model);
    expect(r.model.find(m => m.text === 'tight')!.status).toBe('miss');
    expect(r.extra).toEqual(['very']);
    expect(r.verdict).not.toBe('correct');
  });
  it('an empty answer is wrong', () => {
    const r = compareSentence('', model);
    expect(r.verdict).toBe('wrong');
    expect(r.model.every(m => m.status === 'miss')).toBe(true);
  });
  it('a half-wrong contraction marks the token missing', () => {
    const r = compareSentence('the parts do meet the tight tolerance', model);
    expect(r.model.find(m => m.text === "don't")!.status).toBe('miss');
  });
});

describe('pickSentence', () => {
  it('prefers an example that holds a collocation', () => {
    const w = base({
      collocations: [{ phrase: 'tight tolerance', meaning: 'dung sai chặt' }],
      examples: [{ en: 'Tolerance is important.', vi: 'a' }, { en: 'We need a tight tolerance here.', vi: 'b' }],
    });
    for (let k = 0; k < 5; k++) {
      const s = pickSentence(w);
      expect(s.text).toBe('We need a tight tolerance here.');
      expect(s.phrase).toBe('tight tolerance');
      expect(s.phraseMeaning).toBe('dung sai chặt');
    }
  });
  it('falls back to the collocation, then the word', () => {
    expect(pickSentence(base({ collocations: [{ phrase: 'within tolerance', meaning: '' }] })).text).toBe('within tolerance');
    const bare = pickSentence(base({}));
    expect(bare.text).toBe('tolerance');
    expect(bare.vi).toBe('dung sai');
  });
  it('builds one item per word, limited by count', () => {
    const ws = [1, 2, 3].map(id => base({ id, term: 'w' + id }));
    expect(buildSentenceSet(ws, 0)).toHaveLength(3);
    expect(buildSentenceSet(ws, 2)).toHaveLength(2);
  });
  it('gives a word a stable situation', () => {
    expect(SITUATIONS).toContain(situationFor(base({})));
    expect(situationFor(base({}))).toBe(situationFor(base({})));
  });
});

describe('markMissed', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });
  it('counts the miss and moves a learned word to today\'s review without touching its interval', async () => {
    const now = 1_000_000_000_000;
    const srs = { ...initSrs(now - 86400e3), due: now + 5 * 86400e3, scheduled_days: 5, stability: 5 };
    const id = await db.words.add(base({ id: undefined, state: 'remembering', srs }));
    await markMissed(id, now);
    const w = (await db.words.get(id))!;
    expect(w.missCount).toBe(1);
    expect(w.lastMissAt).toBe(now);
    expect(w.srs!.due).toBe(now);
    expect(w.srs!.stability).toBe(5);
    expect(w.srs!.scheduled_days).toBe(5);
    await markMissed(id, now + 1);
    expect((await db.words.get(id))!.missCount).toBe(2);
  });
  it('only counts for a new word', async () => {
    const id = await db.words.add(base({ id: undefined }));
    await markMissed(id, 5);
    const w = (await db.words.get(id))!;
    expect(w.missCount).toBe(1);
    expect(w.srs).toBeNull();
    expect(w.state).toBe('new');
  });
});
