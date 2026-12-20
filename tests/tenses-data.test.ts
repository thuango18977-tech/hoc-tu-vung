import { describe, it, expect } from 'vitest';
import { TENSES } from '../src/data/tenses';
import { parseQuestion, sheetsOf, checkSentence, checkGap, blanks, type GapQ } from '../src/lib/tenses';

describe('tense content', () => {
  it('has the 8 tenses of the book with unique ids', () => {
    expect(TENSES.map(t => t.id)).toEqual(['present-simple', 'present-continuous', 'present-perfect', 'past-simple', 'past-continuous', 'past-perfect', 'future-simple', 'be-going-to']);
  });
  for (const t of TENSES) {
    describe(t.name, () => {
      it('has theory, exercises, reading, writing and an essay', () => {
        expect(t.theory.length).toBeGreaterThan(10);
        expect(t.exercises.length).toBeGreaterThan(0);
        expect(t.reading.length).toBeGreaterThan(0);
        expect(t.writing.length).toBeGreaterThan(0);
        expect(t.essay.words[0]).toBeLessThan(t.essay.words[1]);
      });
      it('every question parses and its own answer is graded right', () => {
        const keys = new Set<string>();
        for (const { key, sheet } of sheetsOf(t)) {
          expect(keys.has(key), key).toBe(false);
          keys.add(key);
          expect(sheet.questions.length).toBeGreaterThan(0);
          for (const text of sheet.questions) {
            const q = parseQuestion(text);
            if (q.type === 'sentence') for (const a of q.answers) expect(checkSentence(a, q.answers).ok, a).toBe(true);
            if (q.type === 'gap') expect(checkGap(q, blanks(q as GapQ).map(b => b[0])).every(Boolean), text).toBe(true);
            if (q.type === 'mc') expect(new Set(q.options).size, text).toBe(q.options.length);
          }
        }
      });
    });
  }
});
