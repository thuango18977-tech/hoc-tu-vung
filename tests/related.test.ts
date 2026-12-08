import { describe, it, expect } from 'vitest';
import { addForm, addWord, buildForms, fetchSynAnt, mergeWords, stemOf } from '../src/lib/related';

const dm = (s: string) => s.split(',').map(x => { const [word, ...tags] = x.split(':'); return { word, tags: tags.join(':').split('/') }; });

describe('stemOf', () => {
  it('strips one common suffix', () => {
    expect(stemOf('efficiency')).toBe('effici');
    expect(stemOf('deformation')).toBe('deform');
    expect(stemOf('tolerance')).toBe('toler');
    expect(stemOf('load')).toBe('load');
  });
});

describe('buildForms', () => {
  it('keeps real derived forms and drops inflections, rare words and unrelated words', () => {
    const list = dm('tolerance:n/f:13.4,intolerable:adj/f:3.2,tolerant:adj/n/f:3.8,intolerant:adj/n/f:1.1,tolerate:v/f:5.7,' +
      'tolerating:v/f:0.45,tolerated:adj/f:5.0,tolerances:n/f:1.3,thermotolerance:n/f:0.03,pistoleros:n/f:0.01,' +
      'zero-tolerance:n/f:0.5,toler:prop/f:0.06,tolerably:adv/f:0.78');
    expect(buildForms('tolerance', list)).toEqual([
      { word: 'tolerate', pos: 'verb' }, { word: 'tolerant', pos: 'adj' }, { word: 'intolerable', pos: 'adj' },
      { word: 'intolerant', pos: 'adj' }, { word: 'tolerably', pos: 'adv' },
    ]);
  });
  it('excludes look-alikes with unknown prefixes', () => {
    const list = dm('efficient:adj/n/f:28,coefficient:n/adj/f:16,inefficient:adj/n/f:3.8,efficiently:adv/f:7');
    expect(buildForms('efficiency', list).map(x => x.word)).toEqual(['efficient', 'efficiently', 'inefficient']);
  });
});

describe('synonyms/antonyms', () => {
  it('mergeWords dedupes, drops the term, sorts by frequency', () => {
    expect(mergeWords('fast', [dm('quick:adj/f:20,rapid:adj/f:10'), [{ word: 'quick' }, { word: 'fast' }, { word: 'speedy' }]]))
      .toEqual(['quick', 'rapid', 'speedy']);
  });
  it('fetchSynAnt combines Datamuse and the Free Dictionary API, tolerating failures', async () => {
    const f = (async (u: string) => {
      if (u.includes('rel_syn')) return { ok: true, json: async () => dm('effective:adj/f:91,competent:adj/f:10') } as Response;
      if (u.includes('rel_ant')) return { ok: false, status: 500 } as Response;
      return { ok: true, json: async () => [{ meanings: [{ synonyms: ['productive'], antonyms: ['wasteful'], definitions: [{ antonyms: ['inefficient'] }] }] }] } as Response;
    }) as typeof fetch;
    expect(await fetchSynAnt('efficient', f)).toEqual({ synonyms: ['effective', 'competent', 'productive'], antonyms: ['wasteful', 'inefficient'] });
  });
  it('addForm/addWord skip duplicates', () => {
    expect(addForm([{ word: 'Tolerate', pos: 'verb', meaning: '' }], { word: 'tolerate', pos: 'verb', meaning: 'x' })).toHaveLength(1);
    expect(addWord(undefined, 'quick')).toEqual(['quick']);
    expect(addWord(['Quick'], 'quick')).toEqual(['Quick']);
  });
});
