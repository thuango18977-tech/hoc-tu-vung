import { describe, it, expect } from 'vitest';
import { annotate, findPhrasalVerbs } from '../src/lib/wordpractice';
import { buildPhrasal, fetchPhrasal, verbsOf } from '../src/lib/phrasal';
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
  it('built-in list first, then frequent verb + particle pairs from Datamuse', () => {
    const r = buildPhrasal(['carry'], { carry: [{ word: 'out', score: 9000 }, { word: 'the', score: 8000 }, { word: 'over', score: 900 }, { word: 'away', score: 50 }] });
    expect(r.map(x => x.phrase)).toEqual(['carry on', 'carry out', 'carry over']);
    expect(r[0].meaning).toBe('tiếp tục');
    expect(r[2]).toEqual({ phrase: 'carry over', meaning: '', known: false });
  });
  it('fetchPhrasal survives a network error', async () => {
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect((await fetchPhrasal('give', [], f)).map(x => x.phrase)).toContain('give up');
  });
});
