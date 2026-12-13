import { describe, expect, it } from 'vitest';
import { auditWord, meaningParts, rankBySense, senseScore } from '../src/lib/sense';
import type { Word } from '../src/lib/types';

const word = (p: Partial<Word>): Word => ({
  deckId: 1, term: 'bank', termKey: 'bank', meaning: 'ngân hàng', collocations: [], examples: [],
  state: 'new', srs: null, nextCollocation: 0, createdAt: 0, ...p,
});

describe('sense check', () => {
  it('splits meanings and drops labels / non-Vietnamese', () => {
    expect(meaningParts('(kỹ thuật) dung sai; sức chịu đựng, Description')).toEqual(['dung sai', 'sức chịu đựng']);
  });

  it('scores a translation against the meanings', () => {
    expect(senseScore('Tôi đi ngân hàng.', ['ngân hàng'])).toBe(2);
    expect(senseScore('Chúng tôi ngồi trên bờ sông.', ['ngân hàng'])).toBe(0);
    expect(senseScore('Anh ấy đưa ra quyết định.', ['sự quyết định'])).toBe(1);
    expect(senseScore('', ['ngân hàng'])).toBeNull();
    expect(senseScore('Tôi đi ngân hàng.', [''])).toBeNull();
  });

  it('ranks examples in the right sense first', () => {
    const list = [{ en: 'We sat on the bank.', vi: 'Chúng tôi ngồi trên bờ sông.' }, { en: 'Untranslated bank.', vi: '' },
      { en: 'I went to the bank.', vi: 'Tôi đã đến ngân hàng.' }];
    expect(rankBySense(list, ['ngân hàng']).map(x => x.en)).toEqual(['I went to the bank.', 'Untranslated bank.', 'We sat on the bank.']);
  });

  it('audits a word', () => {
    const w = word({
      collocations: [{ phrase: 'river bank', meaning: 'bờ sông' }, { phrase: 'bank account', meaning: 'Description' }],
      examples: [
        { en: 'We sat on the river bank.', vi: 'Chúng tôi ngồi trên bờ sông.' }, // fits the collocation
        { en: 'The bank of the river is steep.', vi: 'Bờ sông dốc.' }, // other sense
        { en: 'I like apples.', vi: 'Tôi thích táo.' }, // no word
        { en: 'He works at a bank.', vi: 'Anh ấy làm việc ở ngân hàng.' },
      ],
    });
    expect(auditWord(w).map(i => [i.kind, i.text])).toEqual([
      ['coll-meaning-not-vi', 'bank account'],
      ['example-off-sense', 'The bank of the river is steep.'],
      ['example-without-word', 'I like apples.'],
    ]);
  });
});
