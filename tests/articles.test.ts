import { describe, expect, it } from 'vitest';
import table from '../src/data/cefr-words.json';
import { articleFor, missingArticle } from '../src/lib/articles';
import { diffWords, scoreFromLt, withLocalChecks } from '../src/lib/grade';

const t = table as Record<string, string>;
const fix = (text: string, phrase: string, ex: string[] = []) => {
  const m = missingArticle(text, phrase, t, ex);
  return m ? text.slice(0, m.offset) + m.replacements[0].value + text.slice(m.offset + m.length) : null;
};

describe('missingArticle', () => {
  it('catches a bare singular noun after a verb, preposition or "be"', () => {
    expect(fix('I think you should use flow chart for this part', 'flow chart')).toBe('I think you should use a flow chart for this part');
    expect(fix('We explained it with flow chart.', 'flow chart')).toBe('We explained it with a flow chart.');
    expect(fix('This is useful flow chart.', 'flow chart')).toBe('This is a useful flow chart.');
    expect(fix('This is important diagram.', 'diagram')).toBe('This is an important diagram.');
    expect(fix('Flow chart is easy to read.', 'flow chart')).toBe('A flow chart is easy to read.');
  });
  it('leaves correct sentences alone', () => {
    for (const s of ['I think you should use a flow chart for this part', 'We drew two flow charts.', 'Use the flow chart on page two.',
      'My flow chart is simple.', 'This kind of flow chart helps.', 'We used this flow chart yesterday.'])
      expect(missingArticle(s, 'flow chart', t)).toBeNull();
  });
  it('does not ask for an article before uncountable nouns', () => {
    expect(missingArticle('You should give useful feedback.', 'useful feedback', t)).toBeNull();
    expect(missingArticle('We need to collect experimental data.', 'experimental data', t)).toBeNull();
    expect(missingArticle('The beam is under high stress.', 'high stress', t)).toBeNull();
  });
  it('trusts the learner\'s examples when they use the noun bare', () => {
    expect(missingArticle('We use risk model here.', 'risk model', t, ['Banks use risk model to price loans.'])).toBeNull();
  });
  it('skips collocations that carry their own article or are verb phrases', () => {
    expect(missingArticle('We conducted experiment.', 'conduct an experiment', t)).toBeNull();
    expect(missingArticle('You should pay attention to it.', 'pay attention', t)).toBeNull();
  });
  it('picks a or an by sound', () => {
    expect(articleFor('hour')).toBe('an');
    expect(articleFor('university')).toBe('a');
    expect(articleFor('engine')).toBe('an');
  });
});

describe('grading with the local check', () => {
  it('no longer gives 10/10 to "use flow chart"', () => {
    const text = 'I think you should use flow chart for this part';
    const r = scoreFromLt(text, 'flow chart', withLocalChecks(text, 'flow chart', [], t));
    expect(r.score).toBe(8);
    expect(r.corrected).toBe('I think you should use a flow chart for this part');
    expect(r.issues[0].message).toContain('mạo từ');
  });
  it('does not add the article twice when LanguageTool already flagged it', () => {
    const text = 'I think you should use flow chart for this part';
    const lt = [{ message: 'Missing article', offset: 23, length: 4, replacements: [{ value: 'a flow' }], rule: { issueType: 'grammar' } }];
    expect(withLocalChecks(text, 'flow chart', lt, t)).toHaveLength(1);
  });
});

describe('diffWords', () => {
  it('marks added, removed and kept words', () => {
    expect(diffWords('She have use flow chart', 'She has used a flow chart')).toEqual([
      { text: 'She', kind: 'same' }, { text: 'have use', kind: 'removed' }, { text: 'has used a', kind: 'added' }, { text: 'flow chart', kind: 'same' },
    ]);
  });
});
