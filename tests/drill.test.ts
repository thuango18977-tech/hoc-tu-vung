import { describe, it, expect } from 'vitest';
import { alternatives, buildQuiz, checkTyped, pickWords, resolveDirection } from '../src/lib/drill';
import type { Word } from '../src/lib/types';

const w = (id: number, term: string, meaning: string, extra: Partial<Word> = {}): Word => ({
  id, deckId: 1, term, termKey: term, meaning, collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: id, ...extra,
});
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('buildQuiz', () => {
  const pool = [w(1, 'stress', 'ứng suất'), w(2, 'strain', 'biến dạng'), w(3, 'torque', 'mô-men xoắn'), w(4, 'load', 'tải trọng'), w(5, 'beam', 'dầm')];
  it('gives 4 distinct choices with the right one marked', () => {
    const q = buildQuiz(pool[0], pool, 'en', seq(0.3, 0.7, 0.1));
    expect(q.choices).toHaveLength(4);
    expect(new Set(q.choices).size).toBe(4);
    expect(q.choices[q.correct]).toBe('ứng suất');
    expect(q.prompt).toBe('stress');
  });
  it('asks the English term for a Vietnamese prompt', () => {
    const q = buildQuiz(pool[1], pool, 'vi');
    expect(q.prompt).toBe('biến dạng');
    expect(q.choices[q.correct]).toBe('strain');
  });
  it('skips duplicate meanings and copes with a small pool', () => {
    const small = [w(1, 'a', 'x'), w(2, 'b', 'X'), w(3, 'c', 'y')];
    const q = buildQuiz(small[0], small, 'en');
    expect(q.choices.sort()).toEqual(['x', 'y']);
  });
  it('prefers distractors with the same part of speech', () => {
    const p = [w(1, 'run', 'chạy', { pos: 'verb' }), w(2, 'eat', 'ăn', { pos: 'verb' }), w(3, 'go', 'đi', { pos: 'verb' }), w(4, 'sit', 'ngồi', { pos: 'verb' }),
      w(5, 'cat', 'mèo', { pos: 'noun' }), w(6, 'dog', 'chó', { pos: 'noun' })];
    const q = buildQuiz(p[0], p, 'en');
    expect(q.choices.sort()).toEqual(['chạy', 'ngồi', 'ăn', 'đi'].sort());
  });
});

describe('checkTyped', () => {
  it('accepts the whole meaning or any listed part', () => {
    expect(checkTyped('hiệu quả', 'hiệu quả, năng suất', 'en')).toBe('correct');
    expect(checkTyped('Năng suất', 'hiệu quả, năng suất', 'en')).toBe('correct');
    expect(checkTyped('hiệu quả, năng suất', 'hiệu quả, năng suất', 'en')).toBe('correct');
  });
  it('ignores notes in brackets', () => {
    expect(checkTyped('dung sai', 'dung sai (n)', 'en')).toBe('correct');
  });
  it('marks missing tone marks and small typos as close', () => {
    expect(checkTyped('ung suat', 'ứng suất', 'en')).toBe('close');
    expect(checkTyped('tolerence', 'tolerance', 'vi')).toBe('close');
  });
  it('rejects wrong or empty answers', () => {
    expect(checkTyped('biến dạng', 'ứng suất', 'en')).toBe('wrong');
    expect(checkTyped('  ', 'ứng suất', 'en')).toBe('wrong');
    expect(checkTyped('cat', 'cap', 'vi')).toBe('wrong');
  });
  it('accepts a verb without "to"', () => {
    expect(alternatives('to tolerate', 'vi')).toContain('tolerate');
    expect(checkTyped('tolerate', 'to tolerate', 'vi')).toBe('correct');
  });
});

describe('pickWords', () => {
  const words = [w(1, 'a', 'x', { folderIds: [7] }), w(2, 'b', 'y', { deckId: 2 }), w(3, 'c', 'z', { folderIds: [7, 8] })];
  it('filters by folder or deck and limits the count', () => {
    expect(pickWords(words, { kind: 'folder', id: 7 }, 0).map(x => x.id).sort()).toEqual([1, 3]);
    expect(pickWords(words, { kind: 'deck', id: 2 }, 0).map(x => x.id)).toEqual([2]);
    expect(pickWords(words, { kind: 'all' }, 2)).toHaveLength(2);
  });
  it('resolves mixed direction', () => {
    expect(resolveDirection('mix', () => 0.1)).toBe('en');
    expect(resolveDirection('mix', () => 0.9)).toBe('vi');
    expect(resolveDirection('vi')).toBe('vi');
  });
});
