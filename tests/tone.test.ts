import { describe, expect, it } from 'vitest';
import { isNegative, negativeWords, positiveOnly, positivity, warmExamples } from '../src/lib/tone';
import { searchCorpus, setCorpus, loadCorpus } from '../src/lib/corpus';
import { pickExample } from '../src/lib/suggest';
import { usableExamples } from '../src/lib/grammar';
import { examplesForPhrase } from '../src/lib/wordpractice';
import { negativeExamples, countMissing } from '../src/lib/examples';
import type { Word } from '../src/lib/types';

const word = (over: Partial<Word>): Word => ({
  deckId: 1, term: 'certain', termKey: 'certain', meaning: 'chắc chắn', collocations: [], examples: [],
  state: 'new', createdAt: 0, ...over,
} as Word);

describe('tone', () => {
  it('flags death, violence, hatred and sadness, in English or in the translation', () => {
    expect(isNegative("The only thing that's certain in life is death.")).toBe(true);
    expect(isNegative('He was killed in the war.')).toBe(true);
    expect(isNegative('I hate Mondays.')).toBe(true);
    expect(isNegative('She felt sad and lonely.')).toBe(true);
    expect(isNegative('She almost drowned.', 'Cô ấy suýt chết đuối.')).toBe(true);
    // Found while using the app: a Tatoeba line shown for "tolerate".
    expect(isNegative('Discrimination on grounds of race will not be tolerated.', 'Sự phân biệt đối xử vì lí do chủng tộc sẽ không được dung thứ.', 'tolerate')).toBe(true);
    for (const s of ['Tom is being bullied by Mary.', 'Mary really is angry at me.', 'I punched Tom.', 'The police officer accepted a bribe.'])
      expect(isNegative(s), s).toBe(true);
  });

  it('keeps ordinary and cheerful sentences', () => {
    for (const s of ['I am certain that she will come.', 'Hello, how are you?', 'The deadline is Friday.',
      "I'll help you with your homework.", 'She admires her teacher.', 'Time flies like an arrow.'])
      expect(isNegative(s), s).toBe(false);
    expect(isNegative('He is a big fan.', 'Anh ấy rất hâm mộ cô ấy.')).toBe(false);
    expect(isNegative('Let us watch the fireworks.', 'Hãy xem bắn pháo hoa.')).toBe(false);
  });

  it('does not count the word being learned against a sentence', () => {
    expect(isNegative('The funeral was held on Monday.', 'Đám tang được tổ chức vào thứ Hai.', 'funeral')).toBe(false);
    expect(isNegative('Many plants died in the cold.', '', 'die')).toBe(false);
    // Other negative words still count.
    expect(negativeWords('He died in the war.', '', 'die')).toEqual(['war']);
  });

  it('ranks warm sentences higher', () => {
    expect(positivity('I love learning with my friends.')).toBeGreaterThan(positivity('The table is brown.'));
    expect(positiveOnly([{ en: 'I hate it.', vi: '' }, { en: 'I like it.', vi: '' }])).toEqual([{ en: 'I like it.', vi: '' }]);
  });
});

describe('example pickers skip negative sentences', () => {
  it('bundled corpus search', async () => {
    setCorpus([
      [1, "The only thing that's certain in life is death.", 'Điều duy nhất chắc chắn trong cuộc sống là cái chết.'],
      [2, 'I am certain that we will win.', 'Tôi chắc chắn rằng chúng ta sẽ thắng.'],
      [3, 'I am not certain about the time.', 'Tôi không chắc về giờ.'],
    ]);
    await loadCorpus();
    const got = searchCorpus(await loadCorpus(), 'certain').map(e => e.en);
    expect(got).not.toContain("The only thing that's certain in life is death.");
    expect(got[0]).toBe('I am certain that we will win.');
    setCorpus(null);
  });

  it('Tatoeba API pick', () => {
    expect(pickExample('certain', [{ text: "The only thing that's certain in life is death." }])).toBeNull();
  });

  it("the word's own examples in practice", () => {
    const w = word({ examples: [
      { en: "The only thing that's certain in life is death.", vi: 'Điều duy nhất chắc chắn trong cuộc sống là cái chết.' },
      { en: 'I am certain that you will pass the exam.', vi: 'Tôi chắc chắn bạn sẽ đỗ.' },
    ] });
    expect(usableExamples(w).map(e => e.en)).toEqual(['I am certain that you will pass the exam.']);
    expect(examplesForPhrase(w, 'certain').map(e => e.en)).toEqual(['I am certain that you will pass the exam.']);
    expect(warmExamples(w)).toHaveLength(1);
    expect(negativeExamples(w)).toHaveLength(1);
    expect(countMissing([w]).negative).toBe(1);
  });
});
