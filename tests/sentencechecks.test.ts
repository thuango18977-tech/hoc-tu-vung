import { describe, expect, it } from 'vitest';
import table from '../src/data/cefr-words.json';
import { bareNouns, pastToBase, punishMoney, tenseMismatch } from '../src/lib/sentencechecks';
import { scoreFromLt, withLocalChecks } from '../src/lib/grade';

const t = table as Record<string, string>;
const fixAll = (s: string, ms: { offset: number; length: number; replacements: { value: string }[] }[]) =>
  [...ms].sort((a, b) => b.offset - a.offset).reduce((acc, m) => acc.slice(0, m.offset) + m.replacements[0].value + acc.slice(m.offset + m.length), s);

describe('tenseMismatch', () => {
  it('puts the when/if clause in the present when the main clause is present or future', () => {
    expect(fixAll('When you violated the rules, you can be fined.', tenseMismatch('When you violated the rules, you can be fined.', t)))
      .toBe('When you violate the rules, you can be fined.');
    expect(fixAll('If she studied harder, she will pass.', tenseMismatch('If she studied harder, she will pass.', t))).toBe('If she studies harder, she will pass.');
    expect(fixAll('When it was hot, we must drink water.', tenseMismatch('When it was hot, we must drink water.', t))).toBe('When it is hot, we must drink water.');
  });
  it('leaves matching tenses alone', () => {
    for (const s of ['When you violate the rules, you can be fined.', 'If she studied harder, she would pass.', 'When I arrived, they had left.', 'When I was young, I could swim fast.'])
      expect(tenseMismatch(s, t)).toEqual([]);
  });
  it('finds base forms', () => {
    expect(pastToBase(t, 'violated')).toBe('violate');
    expect(pastToBase(t, 'stopped')).toBe('stop');
    expect(pastToBase(t, 'studied')).toBe('study');
    expect(pastToBase(t, 'made')).toBe('make');
    expect(pastToBase(t, 'red')).toBeNull();
  });
});

describe('bareNouns', () => {
  it('catches common countable nouns without an article', () => {
    expect(fixAll('I want to buy new car.', bareNouns('I want to buy new car.', t, ''))).toBe('I want to buy a new car.');
  });
  it('leaves uncountable and plural nouns alone', () => {
    for (const s of ['I like music.', 'We bought two cars.', 'She drinks coffee every day.', 'Life is beautiful.']) expect(bareNouns(s, t, '')).toEqual([]);
  });
});

describe('punishMoney', () => {
  it('suggests "fine" for an amount of money', () => {
    expect(fixAll('You can be punished a certain amount.', punishMoney('You can be punished a certain amount.'))).toBe('You can be fined a certain amount.');
    expect(punishMoney('He was punished for lying.')).toEqual([]);
  });
});

describe('the sentence from the screenshot', () => {
  it('no longer gets 10/10', () => {
    const s = 'When you violated traffic law in Vietnam, you can be punished a certain amount';
    const r = scoreFromLt(s, 'certain amount', withLocalChecks(s, 'certain amount', [], t));
    expect(r.score).toBe(6);
    expect(r.corrected).toBe('When you violate traffic law in Vietnam, you can be fined a certain amount');
  });
});
