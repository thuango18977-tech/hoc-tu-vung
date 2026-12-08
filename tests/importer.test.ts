import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { parseVocabJson, parseQuizletText, importIntoDeck } from '../src/lib/importer';

beforeEach(async () => { await db.delete(); await db.open(); });

const sample = JSON.stringify({
  format: 'vocab-v1',
  deck: 'Engineering Unit 3',
  words: [{
    term: 'tolerance', meaning: 'dung sai', ipa: '/ˈtɒl.ər.əns/', pos: 'noun',
    collocations: [{ phrase: 'tight tolerance', meaning: 'dung sai hẹp' }],
    examples: [{ en: 'The shaft must be machined to a tight tolerance.', vi: 'Trục phải được gia công với dung sai hẹp.' }],
    source: 'Oxford Collocations Dictionary',
  }],
});

describe('parseVocabJson', () => {
  it('parses vocab-v1', () => {
    const r = parseVocabJson(sample);
    expect(r.deck).toBe('Engineering Unit 3');
    expect(r.words[0].collocations[0].phrase).toBe('tight tolerance');
  });
  it('rejects other formats', () => {
    expect(() => parseVocabJson('{"format":"x","words":[]}')).toThrow('Không đúng định dạng vocab-v1');
    expect(() => parseVocabJson('not json')).toThrow('Không đúng định dạng vocab-v1');
  });
  it('fills missing arrays', () => {
    const r = parseVocabJson('{"format":"vocab-v1","deck":"d","words":[{"term":"a","meaning":"b"}]}');
    expect(r.words[0].collocations).toEqual([]);
    expect(r.words[0].examples).toEqual([]);
  });
});

describe('parseQuizletText', () => {
  it('parses tab lines, reports bad lines', () => {
    const r = parseQuizletText('a\tb\r\n\r\nbad line\nc\td\te');
    expect(r.words.map(w => [w.term, w.meaning])).toEqual([['a', 'b'], ['c', 'd\te']]);
    expect(r.errors).toEqual([{ line: 3, text: 'bad line' }]);
  });
});

describe('importIntoDeck', () => {
  it('adds then updates keeping progress', async () => {
    const { words } = parseVocabJson(sample);
    expect(await importIntoDeck('D', words)).toEqual({ added: 1, updated: 0 });
    const w = (await db.words.toArray())[0];
    await db.words.update(w.id!, { state: 'remembering', nextCollocation: 2 });
    const again = await importIntoDeck('D', [{ ...words[0], term: 'Tolerance', meaning: 'dung sai (kỹ thuật)' }]);
    expect(again).toEqual({ added: 0, updated: 1 });
    const all = await db.words.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].meaning).toBe('dung sai (kỹ thuật)');
    expect(all[0].state).toBe('remembering');
    expect(all[0].nextCollocation).toBe(2);
    expect(await db.decks.count()).toBe(1);
  });
});

describe('raw re-import', () => {
  it('keeps existing collocations when the import has none', async () => {
    await importIntoDeck('D', parseVocabJson(sample).words);
    await importIntoDeck('D', parseQuizletText('tolerance\tdung sai').words);
    const w = (await db.words.toArray())[0];
    expect(w.collocations).toHaveLength(1);
    expect(w.examples).toHaveLength(1);
  });
});

describe('vocab-v1 word formation', () => {
  it('parses forms, synonyms and antonyms', () => {
    const r = parseVocabJson(JSON.stringify({ format: 'vocab-v1', words: [{ term: 'tolerance', meaning: 'dung sai',
      forms: [{ word: 'tolerate', pos: 'verb', meaning: 'chịu đựng' }, { pos: 'adj' }], synonyms: ['margin', 3, ''], antonyms: ['intolerance'] }] }));
    expect(r.words[0].forms).toEqual([{ word: 'tolerate', pos: 'verb', meaning: 'chịu đựng' }]);
    expect(r.words[0].synonyms).toEqual(['margin']);
    expect(r.words[0].antonyms).toEqual(['intolerance']);
  });
});
