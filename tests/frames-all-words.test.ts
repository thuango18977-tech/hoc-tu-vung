import { describe, expect, it } from 'vitest';
import { doubtfulMeanings, frameOf, framedText, suspectPair } from '../src/lib/frames';
import { usualPrep } from '../src/lib/followers';
import { isNegative } from '../src/lib/tone';

// Shape of a Datamuse rel_bga answer for "claim" (frequent followers with scores).
const claim = [{ word: 'that', score: 900 }, { word: 'to', score: 700 }, { word: 'the', score: 600 }, { word: 'for', score: 200 },
  { word: 'of', score: 150 }, { word: 'on', score: 120 }, { word: 'against', score: 60 }, { word: 'in', score: 15 }, { word: 'about', score: 8 }];
const table = { claim: 'n2v2', lay: 'v2', legal: 'j2', prior: 'j4', decide: 'v1', able: 'j1' };

describe('frames for any word (Datamuse followers)', () => {
  it('finds the usual preposition of words outside the hand lists', () => {
    expect(usualPrep(claim)).toBe('to');
    expect(framedText('lay claim', frameOf('lay claim', [], table, claim))).toBe('lay claim to');
    expect(framedText('legal claim', frameOf('legal claim', [], table, claim))).toBe('legal claim to');
  });
  it('needs one preposition to stand out', () => {
    expect(usualPrep([{ word: 'on', score: 100 }, { word: 'in', score: 90 }])).toBe('');
  });
  it('does not read "to" after a verb or adjective as a preposition', () => {
    expect(frameOf('decide', [], table, [{ word: 'to', score: 900 }, { word: 'on', score: 100 }])?.after ?? '').toBe('');
    expect(frameOf('decide', [], table, [{ word: 'to', score: 900 }, { word: 'on', score: 300 }])?.after ?? '').toBe('on');
  });
});

describe('collocations that are probably not real', () => {
  it('flags a rare preposition and suggests the usual one', () => {
    expect(suspectPair('claim in', claim)).toBe('to');
    expect(suspectPair('claim about', claim)).toBe('to');
    expect(suspectPair('claim to', claim)).toBeNull();
    expect(suspectPair('claim for', claim)).toBeNull();
    expect(suspectPair('lay claim', claim)).toBeNull();
    expect(suspectPair('depend on', null)).toBeNull();
    expect(suspectPair('depend in', null)).toBe('on');
  });
});

describe('copied meanings', () => {
  it('flags collocations sharing one meaning', () => {
    const w = { meaning: 'yêu cầu', collocations: [
      { phrase: 'lay claim', meaning: 'yêu cầu bồi thường' }, { phrase: 'claim on', meaning: 'yêu cầu bồi thường' },
      { phrase: 'prior claim', meaning: 'yêu cầu bồi thường trước đó' }, { phrase: 'make a claim', meaning: 'yêu cầu' }] };
    expect([...doubtfulMeanings(w)].sort()).toEqual(['claim on', 'lay claim', 'make a claim']);
  });
});

describe('sensitive example sentences', () => {
  it('leaves out politics, religion and conflicts', () => {
    expect(isNegative('The Zionist extremists who pray at the al-Aqsa Mosque compound are doing so to "lay claim" to that compound.', '', 'lay claim')).toBe(true);
    expect(isNegative('Morocco claims it has a historic claim in Western Sahara, something not recognized by the international community.', '', 'claim in')).toBe(true);
    expect(isNegative('She made a claim for the lost luggage.', '', 'claim for')).toBe(false);
  });
});
