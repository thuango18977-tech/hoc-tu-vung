import { describe, it, expect } from 'vitest';
import {
  buildCollSet, buildFormFillQ, buildFormSet, buildMeaningQ, buildPosQ, findForm, findPhrase, normPos, splitAround, usesPhrase, wordFamily, POS_LABEL,
  type ChoiceQ,
} from '../src/lib/wordpractice';
import { gradeWithLanguageTool, scoreFromLt } from '../src/lib/grade';
import { tokens } from '../src/lib/grammar';
import type { Example, Word } from '../src/lib/types';

const w = (id: number, term: string, meaning: string, extra: Partial<Word> = {}): Word => ({
  id, deckId: 1, term, termKey: term, meaning, collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: id, ...extra,
});
const rng = () => 0.3;

const tolerance = w(1, 'tolerance', 'dung sai', {
  pos: 'noun',
  collocations: [
    { phrase: 'tight tolerance', meaning: 'dung sai hẹp' },
    { phrase: 'within tolerance', meaning: 'nằm trong dung sai' },
    { phrase: 'close tolerance', meaning: 'dung sai nhỏ, chính xác cao' },
  ],
  examples: [
    { en: 'The shaft must be machined to a tight tolerance.', vi: 'Trục phải được gia công với dung sai hẹp.' },
    { en: 'All measured parts were within tolerance.', vi: 'Mọi chi tiết đo được đều nằm trong dung sai.' },
    { en: 'The material can tolerate high temperatures.', vi: '' },
  ],
  forms: [{ word: 'tolerate', pos: 'verb', meaning: 'chịu đựng' }, { word: 'tolerant', pos: 'adj', meaning: 'chịu được' }],
});
const experiment = w(2, 'experiment', 'thí nghiệm', {
  collocations: [{ phrase: 'conduct an experiment', meaning: 'tiến hành thí nghiệm' }, { phrase: 'carry out an experiment', meaning: 'thực hiện thí nghiệm' }],
});

describe('findPhrase / usesPhrase', () => {
  it('finds a collocation with inflected words', () => {
    expect(usesPhrase('We conducted an experiment last week.', 'conduct an experiment')).toBe(true);
    expect(usesPhrase('They are carrying out experiments.', 'carry out an experiment')).toBe(true);
    expect(usesPhrase('She carried out the experiment.', 'carry out an experiment')).toBe(true);
    expect(usesPhrase('We made an experiment.', 'conduct an experiment')).toBe(false);
  });
  it('handles placeholders like sth / one\'s', () => {
    expect(usesPhrase('Please make the story up quickly.', 'make sth up')).toBe(true);
    expect(usesPhrase('He did it on his own.', "on one's own")).toBe(true);
  });
  it('returns the token span', () => {
    expect(findPhrase(tokens('All measured parts were within tolerance.'), 'within tolerance')).toEqual([4, 5]);
  });
  it('splits a sentence around the phrase for highlighting', () => {
    expect(splitAround('We conducted an experiment today.', 'conduct an experiment')).toEqual(['We ', 'conducted an experiment', ' today.']);
    expect(splitAround('Parts were within tolerance.', 'within tolerance')).toEqual(['Parts were ', 'within tolerance', '.']);
  });
});

describe('parts of speech', () => {
  it('normalizes many spellings', () => {
    expect(normPos('n')).toBe('noun');
    expect(normPos('Noun')).toBe('noun');
    expect(normPos('v.')).toBe('verb');
    expect(normPos('adjective')).toBe('adj');
    expect(normPos('tính từ')).toBe('adj');
    expect(normPos('adv')).toBe('adv');
    expect(normPos('')).toBeNull();
    expect(normPos('phrase')).toBeNull();
  });
  it('word family = the word plus its forms, no duplicates', () => {
    expect(wordFamily(tolerance).map(f => f.word)).toEqual(['tolerance', 'tolerate', 'tolerant']);
  });
  it('POS question always offers the four classes', () => {
    const q = buildPosQ({ word: 'tolerant', pos: 'adj', meaning: '' }, 'k')!;
    expect(q.choices).toHaveLength(4);
    expect(q.choices[q.correct]).toBe(POS_LABEL.adj);
    expect(buildPosQ({ word: 'x', pos: '', meaning: '' }, 'k')).toBeNull();
  });
});

describe('collocation questions', () => {
  it('meaning question: right answer plus distractors, preferring the word\'s other collocations', () => {
    const q = buildMeaningQ(tolerance, tolerance.collocations[0], [tolerance, experiment], 'k', rng);
    expect(q.choices).toHaveLength(4);
    expect(q.choices[q.correct]).toBe('dung sai hẹp');
    expect(new Set(q.choices).size).toBe(4);
    expect(q.choices).toContain('nằm trong dung sai');
  });
  it('order questions only for collocations that have an example sentence', () => {
    const set = buildCollSet(tolerance, 'order', [tolerance], {}, rng);
    expect(set).toHaveLength(2); // close tolerance has no sentence
    const withExtra = buildCollSet(tolerance, 'order', [tolerance], { 'close tolerance': [{ en: 'These parts need a close tolerance.', vi: '' }] }, rng);
    expect(withExtra).toHaveLength(3);
  });
  it('write questions for every collocation', () => {
    expect(buildCollSet(experiment, 'write', [experiment], {}, rng).map(q => q.kind)).toEqual(['write', 'write']);
  });
  it('meaning set is dropped when only one meaning exists', () => {
    const lone = w(3, 'x', 'x', { collocations: [{ phrase: 'x y', meaning: 'm' }] });
    expect(buildCollSet(lone, 'meaning', [lone], {}, rng).every(q => (q as ChoiceQ).choices.length >= 2)).toBe(true);
  });
});

describe('word formation questions', () => {
  it('finds a form in a sentence', () => {
    expect(findForm(tokens('The material can tolerate high temperatures.'), 'tolerate')).toBe(3);
    expect(findForm(tokens('It tolerated heat.'), 'tolerate')).toBe(1);
  });
  it('fill: blanks the derived form, hint is the base word in capitals', () => {
    const ex: Example = tolerance.examples[2];
    const q = buildFormFillQ(tolerance, tolerance.forms![0], ex, 'k')!;
    expect(q.answer).toBe('tolerate');
    expect(q.hint).toBe('TOLERANCE');
    expect(q.before).toBe('The material can ');
    expect(q.after).toBe(' high temperatures.');
  });
  it('fill: never asks for the base word itself', () => {
    expect(buildFormFillQ(tolerance, wordFamily(tolerance)[0], tolerance.examples[1], 'k')).toBeNull();
  });
  it('builds sets from own and fetched sentences', () => {
    expect(buildFormSet(tolerance, 'pos', {}, rng)).toHaveLength(3);
    expect(buildFormSet(tolerance, 'fill', {}, rng)).toHaveLength(1);
    const extra = { tolerant: [{ en: 'Some plants are tolerant of drought.', vi: '' }] };
    expect(buildFormSet(tolerance, 'fill', extra, rng)).toHaveLength(2);
    expect(buildFormSet(tolerance, 'order', extra, rng).length).toBe(3);
  });
});

describe('scoreFromLt', () => {
  it('gives 10 to a clean sentence that uses the collocation', () => {
    const r = scoreFromLt('We conducted an experiment to test the beam.', 'conduct an experiment', []);
    expect(r.score).toBe(10);
    expect(r.usesPhrase).toBe(true);
  });
  it('takes off for grammar mistakes and builds the corrected sentence', () => {
    const text = 'She have conducted an experiment yesterday.';
    const r = scoreFromLt(text, 'conduct an experiment', [
      { message: 'Use "has".', offset: 4, length: 4, replacements: [{ value: 'has' }], rule: { issueType: 'grammar' } },
    ]);
    expect(r.score).toBe(8);
    expect(r.issues[0].excerpt).toBe('have');
    expect(r.corrected).toBe('She has conducted an experiment yesterday.');
  });
  it('caps the score when the collocation is missing', () => {
    expect(scoreFromLt('I like my new bicycle very much.', 'conduct an experiment', []).score).toBe(4);
  });
});

describe('gradeWithLanguageTool', () => {
  it('sends only text, language and level (an unknown motherTongue makes the API answer 400)', async () => {
    let sent: URLSearchParams | null = null;
    const f = (async (_url: string, init: RequestInit) => {
      sent = init.body as URLSearchParams;
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await gradeWithLanguageTool('The nineteenth century gave birth to Marxism and Freudianism', 'nineteenth century', f);
    expect([...sent!.keys()].sort()).toEqual(['language', 'level', 'text']);
    expect(sent!.get('level')).toBe('picky');
    expect(sent!.get('language')).toBe('en-US');
    expect(r.score).toBe(10);
    expect(r.usesPhrase).toBe(true);
  });
  it('shows the server message on an error', async () => {
    const f = (async () => new Response('Error: bad request', { status: 400 })) as unknown as typeof fetch;
    await expect(gradeWithLanguageTool('Hello there my friend.', 'my friend', f)).rejects.toThrow('HTTP 400: Error: bad request');
  });
});
