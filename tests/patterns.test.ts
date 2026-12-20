import { describe, it, expect } from 'vitest';
import { autoMeaning, groupPatterns, handPatterns, slotOf } from '../src/lib/patterns';
import { buildSuggestions } from '../src/lib/suggest';
import { PATTERN_SOURCE } from '../src/data/patterns';

describe('hand-made patterns', () => {
  it('every line has a label with ~, a meaning and example phrases that contain the word', () => {
    for (const [w, lines] of Object.entries(PATTERN_SOURCE)) {
      for (const h of handPatterns(w)) {
        expect(h.label).toContain('~');
        expect(h.meaning.length).toBeGreaterThan(1);
        expect(h.items.length).toBeGreaterThan(0);
        for (const i of h.items) { expect(i.phrase.split(' ')[0]).toBe(w); expect(i.vi).toBeTruthy(); }
      }
      expect(lines.length).toBe(handPatterns(w).length);
    }
  });
  it('get + adj means trở nên, and Datamuse adjectives join it', () => {
    const s = buildSuggestions('get', [], [
      { word: 'rich', score: 900, tags: ['adj'] }, { word: 'home', score: 800, tags: ['n', 'adv'] },
      { word: 'married', score: 700, tags: ['v', 'adj'] }, { word: 'better', score: 600, tags: ['adj', 'adv'] },
    ], 24, true);
    const g = groupPatterns('get', s, 'v', 'được, lấy');
    const adj = g.find(x => x.label === 'GET + ADJ')!;
    expect(adj.meaning).toBe('trở nên');
    expect(adj.items.map(i => i.phrase)).toContain('get rich');
    expect(adj.items.filter(i => i.phrase === 'get better')).toHaveLength(1); // no duplicate of the hand-made one
    expect(g.find(x => x.label === 'GET + PLACE')!.items.map(i => i.phrase)).toContain('get home');
    expect(g.find(x => x.label === 'GET + V3')!.items.map(i => i.phrase)).toContain('get married');
  });
});

describe('automatic patterns (any word)', () => {
  const before = [
    { word: 'heavy', score: 900, tags: ['adj'] }, { word: 'maximum', score: 800, tags: ['adj', 'n'] },
    { word: 'carry', score: 500, tags: ['v'] }, { word: 'under', score: 400, tags: ['adv', 'adj'] },
  ];
  const after = [{ word: 'capacity', score: 700, tags: ['n'] }];
  it('groups a noun by slot with meanings built from its meaning', () => {
    const g = groupPatterns('load', buildSuggestions('load', before, after), 'n', 'tải trọng, gánh nặng');
    const labels = g.map(x => x.label);
    expect(labels).toEqual(expect.arrayContaining(['ADJ + LOAD', 'V + LOAD', 'LOAD + N', 'PREP + LOAD']));
    expect(g[0].label).toBe('ADJ + LOAD'); // highest total score first
    expect(g[0].meaning).toBe('tải trọng như thế nào (tính chất, mức độ)');
    expect(g[0].items.map(i => i.phrase)).toEqual(['heavy load', 'maximum load']);
    expect(g.every(x => x.source === 'auto')).toBe(true);
  });
  it('explains verb and adjective slots differently', () => {
    expect(autoMeaning('after-n', 'v', 'cải thiện')).toBe('cải thiện cái gì (tân ngữ)');
    expect(autoMeaning('before-adv', 'j', 'hiệu quả')).toBe('hiệu quả đến mức nào (mức độ)');
  });
  it('reads the slot from the side and tags', () => {
    expect(slotOf({ phrase: 'go swimming', score: 1, side: 'after', other: 'swimming', tags: ['v', 'n'] }, true)).toBe('after-ving');
    expect(slotOf({ phrase: 'load swimming', score: 1, side: 'after', other: 'swimming', tags: ['n', 'v'] }, false)).toBe('after-n');
  });
});

describe('place nouns', () => {
  it('a verb of movement + a place noun gets "to"', () => {
    const s = buildSuggestions('go', [], [{ word: 'school', score: 9, tags: ['n'] }, { word: 'library', score: 8, tags: ['n'] }], 24, true);
    const g = groupPatterns('go', s, 'v');
    expect(g.flatMap(x => x.items.map(i => i.phrase))).not.toContain('go school');
    expect(g.find(x => x.label === 'GO + PLACE')!.items.map(i => i.phrase)).toContain('go to school');
  });
});
