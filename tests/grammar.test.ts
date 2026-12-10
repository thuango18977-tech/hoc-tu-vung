import { describe, it, expect } from 'vitest';
import { buildGrammarSet, checkFill, checkOrder, countUsable, findWord, gradeTranslation, inflections, kindsFor, makeQuestion, sentenceWords, tokens, type FillQ, type OrderQ } from '../src/lib/grammar';
import type { Example, Word } from '../src/lib/types';

const w = (id: number, term: string, meaning: string, examples: Example[] = [], extra: Partial<Word> = {}): Word => ({
  id, deckId: 1, term, termKey: term, meaning, collocations: [], examples, state: 'new', srs: null, nextCollocation: 0, createdAt: id, ...extra,
});
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };
const shaft: Example = { en: 'The shaft must be machined to a tight tolerance.', vi: 'Trục phải được gia công với dung sai hẹp.' };

describe('gradeTranslation', () => {
  const model = "We don't know where the stress comes from.";
  it('accepts the same sentence ignoring case, punctuation and contractions', () => {
    expect(gradeTranslation('we do not know where the stress comes from', model).verdict).toBe('correct');
    expect(gradeTranslation("We don’t know where the stress comes from!", model).verdict).toBe('correct');
  });
  it('accepts small typos as correct', () => {
    expect(gradeTranslation("We don't know where the strss comes from.", model).verdict).toBe('correct');
  });
  it('is close when most words are right, wrong otherwise', () => {
    const r = gradeTranslation("We don't know where stress comes from", model);
    expect(r.verdict).toBe('close');
    expect(r.model.find(m => m.text === 'the')!.hit).toBe(false);
    expect(r.model.find(m => m.text === 'stress')!.hit).toBe(true);
    expect(gradeTranslation('I like cats', model).verdict).toBe('wrong');
    expect(gradeTranslation('', model).verdict).toBe('wrong');
  });
  it('does not take a different short word as a typo', () => {
    expect(gradeTranslation('He is big.', 'He is bag.').verdict).not.toBe('correct');
  });
});

describe('fill', () => {
  it('finds inflected forms of the word', () => {
    expect(inflections('machine')).toContain('machined');
    expect(inflections('study')).toContain('studied');
    expect(inflections('stop')).toContain('stopping');
    expect(findWord(tokens(shaft.en), w(1, 'machine', 'gia công'))).toBe(4);
    expect(findWord(tokens(shaft.en), w(1, 'to machine', 'gia công'))).toBe(4);
    expect(findWord(tokens(shaft.en), w(1, 'gear', 'bánh răng'))).toBe(-1);
    expect(findWord(tokens('Prices rose sharply.'), w(1, 'rise', 'tăng', [], { forms: [{ word: 'rose', pos: 'verb', meaning: '' }] }))).toBe(1);
  });
  it('blanks the word, keeping punctuation, and hints the base word for another form', () => {
    const q = makeQuestion(w(1, 'machine', 'gia công'), shaft, 'fill', 'k') as FillQ;
    expect(q.before).toBe('The shaft must be ');
    expect(q.after).toBe(' to a tight tolerance.');
    expect(q.answer).toBe('machined');
    expect(q.hint).toBe('machine');
    const end = makeQuestion(w(2, 'tolerance', 'dung sai'), shaft, 'fill', 'k') as FillQ;
    expect(end.answer).toBe('tolerance');
    expect(end.after).toBe('.');
    expect(end.hint).toBe('dung sai');
    expect(checkFill(' Machined ', 'machined')).toBe(true);
    expect(checkFill('machine', 'machined')).toBe(false);
  });
});

describe('order', () => {
  it('shuffles into a different order and checks ignoring case', () => {
    const q = makeQuestion(w(1, 'tolerance', 'dung sai'), shaft, 'order', 'k', seq(0.9, 0.1, 0.5, 0.3)) as OrderQ;
    expect([...q.shuffled].sort()).toEqual([...q.tokens].sort());
    expect(q.shuffled.join(' ')).not.toBe(q.tokens.join(' '));
    expect(checkOrder(q.tokens, q.tokens)).toBe(true);
    expect(checkOrder([...q.tokens].reverse(), q.tokens)).toBe(false);
    expect(q.tokens[q.tokens.length - 1]).toBe('tolerance');
    expect(q.end).toBe('.');
  });
  it('accepts swapping two identical words', () => {
    expect(checkOrder(['a', 'cat', 'saw', 'a.'], ['a', 'cat', 'saw', 'a.'])).toBe(true);
    expect(sentenceWords("It's fine.")).toEqual(['it', 'is', 'fine']);
  });
});

describe('buildGrammarSet', () => {
  const words = [
    w(1, 'tolerance', 'dung sai', [shaft]),
    w(2, 'stress', 'ứng suất', [{ en: 'Cracks often start at points of stress concentration.', vi: 'Vết nứt thường bắt đầu ở các điểm tập trung ứng suất.' }]),
    w(3, 'load', 'tải trọng', [{ en: 'The beam carries a heavy load.', vi: '' }]),
    w(4, 'beam', 'dầm'),
  ];
  it('only uses the chosen kinds and skips words without a usable sentence', () => {
    const qs = buildGrammarSet(words, ['translate'], 0);
    expect(qs.every(q => q.kind === 'translate')).toBe(true);
    expect(qs.map(q => q.word.id).sort()).toEqual([1, 2]);
    expect(countUsable(words, ['translate'])).toBe(2);
    expect(countUsable(words, ['order'])).toBe(3);
  });
  it('mixes the kinds evenly and honours the count', () => {
    const qs = buildGrammarSet(words, ['translate', 'fill', 'order'], 0);
    expect(qs).toHaveLength(3);
    // Greedy pick: the mix is even when the sentences allow it, never all one kind here.
    expect(new Set(qs.map(q => q.kind)).size).toBeGreaterThanOrEqual(2);
    expect(buildGrammarSet(words, ['order'], 2)).toHaveLength(2);
  });
  it('knows which kinds suit a sentence', () => {
    expect(kindsFor(words[2], words[2].examples[0])).toEqual(['fill', 'order']);
  });
});
