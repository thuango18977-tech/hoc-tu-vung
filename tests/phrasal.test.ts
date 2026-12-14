import { describe, it, expect } from 'vitest';
import { annotate, findPhrasalVerbs } from '../src/lib/wordpractice';
import { buildPhrasal, phrasalOf, verbsOf } from '../src/lib/phrasal';
import { tokens } from '../src/lib/grammar';
import { PHRASAL_VERBS } from '../src/data/phrasal-verbs';

const pv = (s: string) => findPhrasalVerbs(tokens(s)).map(f => f.phrase);

describe('findPhrasalVerbs', () => {
  it('finds inflected and separated phrasal verbs', () => {
    expect(pv('We carried out an experiment.')).toEqual(['carry out']);
    expect(pv('They carried the experiment out yesterday.')).toEqual(['carry out']);
    expect(pv('She gave up smoking.')).toEqual(['give up']);
    expect(pv('He is looking forward to the trip.')).toEqual(['look forward to']);
  });
  it('prefers the longer phrasal verb', () => {
    expect(pv('We ran out of fuel.')).toEqual(['run out of']);
  });
  it('finds nothing in a plain sentence', () => {
    expect(pv('We live in the second half of the twentieth century.')).toEqual([]);
  });
});

describe('annotate', () => {
  it('marks the word\'s collocations and phrasal verbs with their meanings', () => {
    const r = annotate('We live in the second half of the twentieth century.', { collocations: [{ phrase: 'twentieth century', meaning: 'thế kỷ XX' }] });
    expect(r.found).toEqual([{ kind: 'coll', phrase: 'twentieth century', meaning: 'thế kỷ XX', tokens: [8, 9] }]);
    const s = annotate('Engineers carried out a test on the tight tolerance.', { collocations: [{ phrase: 'tight tolerance', meaning: 'dung sai hẹp' }, { phrase: 'carry out', meaning: 'tiến hành' }] });
    expect(s.found.map(f => [f.kind, f.phrase, f.meaning])).toEqual([['coll', 'tight tolerance', 'dung sai hẹp'], ['pv', 'carry out', 'tiến hành']]);
  });
});

describe('phrasal suggestions', () => {
  it('every built-in entry has a verb, particles and a meaning', () => {
    for (const p of PHRASAL_VERBS) { expect(p.particles.length).toBeGreaterThan(0); expect(p.meaning).not.toBe(''); }
  });
  it('verbsOf: the term plus forms marked as verbs', () => {
    expect(verbsOf('to carry', [])).toEqual(['carry']);
    expect(verbsOf('tolerance', [{ word: 'tolerate', pos: 'verb', meaning: '' }, { word: 'tolerant', pos: 'adj', meaning: '' }])).toEqual(['tolerance', 'tolerate']);
    expect(verbsOf('inner circle', [])).toEqual([]);
  });
  it('suggests only phrasal verbs from the checked list', () => {
    const r = buildPhrasal(['carry']);
    expect(r.map(x => x.phrase)).toEqual(['carry on', 'carry out', 'carry over']);
    expect(r[0].meaning).toBe('tiếp tục');
    expect(r.every(x => x.meaning)).toBe(true);
  });
  it('no suggestions for words without phrasal verbs (adjective + preposition is not one)', () => {
    expect(phrasalOf('certain')).toEqual([]);
    expect(phrasalOf('tolerance', [{ word: 'tolerant', pos: 'adj', meaning: '' }])).toEqual([]);
    expect(phrasalOf('inner circle')).toEqual([]);
  });
  it('finds phrasal verbs of the word and of its verb forms', () => {
    expect(phrasalOf('give').map(x => x.phrase)).toContain('give up');
    expect(phrasalOf('to look').map(x => x.phrase)).toContain('look forward to');
    expect(phrasalOf('pick-up', [{ word: 'pick', pos: 'verb', meaning: '' }]).map(x => x.phrase)).toContain('pick up');
  });
  it('the list has no duplicate entries', () => {
    expect(new Set(PHRASAL_VERBS.map(p => p.phrase)).size).toBe(PHRASAL_VERBS.length);
  });
});
