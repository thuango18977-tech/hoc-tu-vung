import { describe, expect, it } from 'vitest';
import table from '../src/data/cefr-words.json';
import { collocationPreposition, commonPrepositionMistakes } from '../src/lib/prepositions';
import { scoreFromLt, withLocalChecks } from '../src/lib/grade';

const t = table as Record<string, string>;
const apply = (text: string, m: { offset: number; length: number; replacements: { value: string }[] } | null) =>
  m ? text.slice(0, m.offset) + m.replacements[0].value + text.slice(m.offset + m.length) : null;

describe('collocationPreposition', () => {
  it('catches another preposition in the collocation', () => {
    expect(apply('The result depends of the load.', collocationPreposition('The result depends of the load.', 'depend on'))).toBe('The result depends on the load.');
    expect(apply('I am interested about robotics.', collocationPreposition('I am interested about robotics.', 'interested in'))).toBe('I am interested in robotics.');
    expect(apply('You should pay attention for the details.', collocationPreposition('You should pay attention for the details.', 'pay attention to')))
      .toBe('You should pay attention to the details.');
  });
  it('catches a missing preposition before an object', () => {
    expect(apply('I listen music every night.', collocationPreposition('I listen music every night.', 'listen to'))).toBe('I listen to music every night.');
    expect(apply('Please pay attention the details.', collocationPreposition('Please pay attention the details.', 'pay attention to')))
      .toBe('Please pay attention to the details.');
  });
  it('leaves correct sentences alone', () => {
    expect(collocationPreposition('The result depends on the load.', 'depend on')).toBeNull();
    expect(collocationPreposition('It depends upon the load.', 'depend on')).toBeNull();
    expect(collocationPreposition('Please listen carefully.', 'listen to')).toBeNull();
    expect(collocationPreposition('You should pay attention.', 'pay attention to')).toBeNull();
    expect(collocationPreposition('Everyone listened.', 'listen to')).toBeNull();
  });
  it('accepts another preposition when the word\'s examples use it', () => {
    expect(collocationPreposition('She is responsible to the board.', 'responsible for', ['The manager is responsible to the director.'])).toBeNull();
  });
});

describe('commonPrepositionMistakes', () => {
  const fix = (s: string) => commonPrepositionMistakes(s).reduceRight((acc, m) => apply(acc, m)!, s);
  it('fixes the usual mistakes', () => {
    expect(fix('We discussed about the design.')).toBe('We discussed the design.');
    expect(fix('He married with her last year.')).toBe('He married her last year.');
    expect(fix('She is married with an engineer.')).toBe('She is married to an engineer.');
    expect(fix('Can you explain me this formula?')).toBe('Can you explain to me this formula?');
    expect(fix('We arrived to the lab early.')).toBe('We arrived at the lab early.');
    expect(fix('They lack of experience.')).toBe('They lack experience.');
  });
  it('leaves correct sentences alone', () => {
    for (const s of ['We discussed the design.', 'There is a lack of data.', 'Listen to me.', 'The emphasis on safety is clear.', 'It consists of three parts.'])
      expect(commonPrepositionMistakes(s)).toEqual([]);
  });
});

describe('grading with preposition checks', () => {
  it('counts the collocation as used and takes 2 points off', () => {
    const text = 'The final result depends of the applied load.';
    const r = scoreFromLt(text, 'depend on', withLocalChecks(text, 'depend on', [], t));
    expect(r.usesPhrase).toBe(true);
    expect(r.score).toBe(8);
    expect(r.corrected).toBe('The final result depends on the applied load.');
  });
});
