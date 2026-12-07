import { describe, it, expect } from 'vitest';
import { containsPhrase } from '../src/lib/match';

describe('containsPhrase', () => {
  it('matches plural forms', () => {
    const s = 'Our parts need tight tolerances.';
    const r = containsPhrase(s, 'tight tolerance');
    expect(r.found).toBe(true);
    expect(s.slice(r.start, r.end)).toBe('tight tolerances');
  });
  it('matches past tense and case', () => {
    expect(containsPhrase('She Reached a decision yesterday', 'reach a decision').found).toBe(true);
  });
  it('allows one inserted word', () => {
    expect(containsPhrase('He made a quick decision', 'make a decision').found).toBe(false);
    expect(containsPhrase('We reach a quick decision', 'reach a decision').found).toBe(true);
  });
  it('rejects wrong order', () => {
    expect(containsPhrase('The tolerance is tight', 'tight tolerance').found).toBe(false);
  });
  it('matches -ing and -ies', () => {
    expect(containsPhrase('They are carrying out tests', 'carry out tests').found).toBe(true);
    expect(containsPhrase('He carries out tests', 'carry out tests').found).toBe(true);
  });
  it('empty phrase is not found', () => {
    expect(containsPhrase('anything', '  ').found).toBe(false);
  });
});
