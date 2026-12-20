import { describe, it, expect, beforeEach } from 'vitest';
import { blankOk, checkGap, checkSentence, parseQuestion, parseTheory, tensesIn, tenseUsage, wordCount, saveScore, loadProgress, type GapQ } from '../src/lib/tenses';

describe('parseQuestion', () => {
  it('reads a gap with alternatives', () => {
    const q = parseQuestion('She (not like) {doesn\'t like|does not like} tea and (love) {loves} coffee.') as GapQ;
    expect(q.type).toBe('gap');
    expect(q.parts).toEqual(['She (not like) ', ["doesn't like", 'does not like'], ' tea and (love) ', ['loves'], ' coffee.']);
  });
  it('reads multiple choice with one starred option', () => {
    expect(parseQuestion('She ___ tea. :: drink | *drinks | drinking')).toMatchObject({ type: 'mc', q: 'She ___ tea.', options: ['drink', 'drinks', 'drinking'], answer: 1 });
  });
  it('rejects multiple choice without exactly one right option', () => {
    expect(() => parseQuestion('a :: b | c')).toThrow();
    expect(() => parseQuestion('a :: *b | *c')).toThrow();
  });
  it('reads true/false', () => {
    expect(parseQuestion('F: Cats can fly.')).toMatchObject({ type: 'mc', options: ['True', 'False'], answer: 1, q: 'Cats can fly.' });
  });
  it('reads a sentence with several answers', () => {
    expect(parseQuestion('I/ be/ student => I am a student. || I\'m a student.')).toMatchObject({ type: 'sentence', q: 'I/ be/ student', answers: ['I am a student.', "I'm a student."] });
  });
  it('rejects text with no question in it', () => {
    expect(() => parseQuestion('Just a sentence.')).toThrow();
  });
});

describe('parseTheory', () => {
  it('reads each line kind', () => {
    expect(parseTheory('# 1. Cách dùng')).toEqual({ kind: 'h1', text: '1. Cách dùng' });
    expect(parseTheory('> I go to school. | Tôi đi học.')).toEqual({ kind: 'ex', en: 'I go to school.', vi: 'Tôi đi học.' });
    expect(parseTheory('= S + V(s/es)')).toEqual({ kind: 'formula', text: 'S + V(s/es)' });
  });
});

describe('grading', () => {
  it('accepts contractions both ways and ignores case', () => {
    expect(blankOk('Does not', ["doesn't"])).toBe(true);
    expect(blankOk("doesn't", ['does not'])).toBe(true);
    expect(blankOk(' Is ', ['is'])).toBe(true);
  });
  it('counts an empty blank as wrong', () => {
    expect(blankOk('', ['is'])).toBe(false);
    const q = parseQuestion('He (be) {is} kind.') as GapQ;
    expect(checkGap(q, [])).toEqual([false]);
  });
  it('does not forgive a missing -s in a sentence', () => {
    expect(checkSentence('My sister work in a bank', ['My sister works in a bank.']).ok).toBe(false);
    expect(checkSentence('my sister works in a bank', ['My sister works in a bank.']).ok).toBe(true);
  });
  it('accepts any listed answer and returns the closest as the correction', () => {
    const r = checkSentence('I am not at school on Sundays.', ['I am not at school on Sunday.', 'I am not at school on Sundays.']);
    expect(r.ok).toBe(true);
    expect(r.best).toBe('I am not at school on Sundays.');
    expect(checkSentence('', ['A b.']).ok).toBe(false);
  });
  it('counts words', () => { expect(wordCount('I go to school, every day . ')).toBe(6); });
});

describe('tensesIn', () => {
  const has = (s: string, t: string) => expect([...tensesIn(s)]).toContain(t);
  it('finds each tense', () => {
    has('I usually go to school by bus.', 'present-simple');
    has('She is reading a book now.', 'present-continuous');
    has("We've just finished our homework.", 'present-perfect');
    has('He visited his grandparents yesterday.', 'past-simple');
    has('I went to the park.', 'past-simple');
    has('They were playing football at 5 pm.', 'past-continuous');
    has('She had left before I arrived.', 'past-perfect');
    has('I will help you.', 'future-simple');
    has("I won't be late.", 'future-simple');
    has("I'm going to visit Hue next month.", 'be-going-to');
  });
  it('does not call past continuous past simple', () => {
    expect([...tensesIn('They were playing football.')]).toEqual(['past-continuous']);
  });
  it('counts sentences of a paragraph', () => {
    expect(tenseUsage('I get up at six. I have breakfast. Yesterday I went out.', 'present-simple')).toEqual({ using: 2, total: 3 });
  });
});

describe('progress', () => {
  beforeEach(() => localStorage.clear());
  it('keeps the best score', () => {
    saveScore('present-simple', 'ex1', 7, 10);
    saveScore('present-simple', 'ex1', 4, 10);
    expect(loadProgress()['present-simple'].ex1).toEqual({ score: 7, total: 10 });
    saveScore('present-simple', 'ex1', 9, 10);
    expect(loadProgress()['present-simple'].ex1.score).toBe(9);
  });
});

describe('tensesIn edge words', () => {
  it('does not take need or a possessive for a tense', () => {
    expect([...tensesIn('He gets up early because the animals need food.')]).toEqual(['present-simple']);
    expect([...tensesIn("Last Saturday was my cousin's wedding.")]).toEqual(['past-simple']);
    expect([...tensesIn("She's reading.")]).toEqual(['present-continuous']);
  });
});

describe('paragraph grading', () => {
  it('runs the LanguageTool grader with no collocation', async () => {
    const { gradeWithLanguageTool } = await import('../src/lib/grade');
    const f = (async () => new Response(JSON.stringify({ matches: [{ message: 'Use "goes".', offset: 3, length: 2, replacements: [{ value: 'goes' }], rule: { id: 'X', issueType: 'grammar' } }] }), { status: 200 })) as typeof fetch;
    const r = await gradeWithLanguageTool('He go to school every day. He likes it.', '', f);
    expect(r.issues).toHaveLength(1);
    expect(r.corrected).toBe('He goes to school every day. He likes it.');
  });
});
