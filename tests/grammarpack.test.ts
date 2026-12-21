import { describe, it, expect } from 'vitest';
import { mergeLessons, parsePack } from '../src/lib/grammarpack';
import { blankOk, parseTheory, type Lesson } from '../src/lib/tenses';
import { TENSES } from '../src/data/tenses';

const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({ id, name: id, en: id, theory: ['# A'], exercises: [{ id: 'e', title: 'E', questions: ['I (be) {am} here.'] }], reading: [], writing: [], ...extra });
const pack = (lessons: unknown[]) => JSON.stringify({ format: 'grammar-pack-v1', title: 'Sách', lessons });

describe('parsePack', () => {
  it('reads a valid pack', () => {
    const p = parsePack(pack([lesson('articles', { group: 'parts' })]));
    expect(p.title).toBe('Sách');
    expect(p.lessons[0].id).toBe('articles');
  });
  it('rejects other JSON and broken questions with a clear message', () => {
    expect(() => parsePack('{"format":"vocab-v1"}')).toThrow(/grammar-pack-v1/);
    expect(() => parsePack('not json')).toThrow(/JSON/);
    expect(() => parsePack(pack([lesson('x', { exercises: [{ id: 'e', title: 'E', questions: ['a :: b | c'] }] })]))).toThrow(/1 lỗi/);
    expect(() => parsePack(pack([lesson('x'), lesson('x')]))).toThrow(/Trùng id/);
  });
});

describe('mergeLessons', () => {
  it('replaces a bundled lesson with the same id and puts word-class lessons first', () => {
    const p = parsePack(pack([lesson('present-simple', { name: 'Sách HTĐ' }), lesson('articles', { group: 'parts' })]));
    const all = mergeLessons(TENSES, p);
    expect(all[0].id).toBe('articles');
    expect(all.find(l => l.id === 'present-simple')!.name).toBe('Sách HTĐ');
    expect(all).toHaveLength(TENSES.length + 1);
    expect(mergeLessons(TENSES, null)).toHaveLength(TENSES.length);
  });
});

describe('book formats', () => {
  it('accepts an empty blank for Ø (no article)', () => {
    expect(blankOk('', ['Ø'])).toBe(true);
    expect(blankOk('-', ['Ø'])).toBe(true);
    expect(blankOk('the', ['Ø'])).toBe(false);
    expect(blankOk('', ['the'])).toBe(false);
  });
  it('reads table rows', () => {
    expect(parseTheory('| Chủ ngữ | Tân ngữ |')).toEqual({ kind: 'row', cells: ['Chủ ngữ', 'Tân ngữ'] });
  });
});

describe('worksheet table', () => {
  it('accepts rows starting with | and rejects anything else', () => {
    const lesson = (table: unknown) => JSON.stringify({ format: 'grammar-pack-v1', lessons: [{ id: 'x', name: 'X', en: 'X', theory: [], reading: [], writing: [],
      exercises: [{ id: 'e', title: 'E', table, questions: ['I {am} here.'] }] }] });
    expect(parsePack(lesson(['| a | b |', '| 1 | 2 |'])).lessons).toHaveLength(1);
    expect(() => parsePack(lesson(['a, b']))).toThrow(/bảng/);
  });
});

describe('lesson groups', () => {
  it('lists sentence lessons under their own heading and unknown groups under tenses', async () => {
    const { groupOf, GROUP_LABEL } = await import('../src/lib/tenses');
    expect(GROUP_LABEL.sentence).toBe('Cấu trúc câu');
    expect(groupOf({ group: 'sentence' })).toBe('sentence');
    expect(groupOf({})).toBe('tenses');
    expect(groupOf({ group: 'other' as never })).toBe('tenses');
  });
});
