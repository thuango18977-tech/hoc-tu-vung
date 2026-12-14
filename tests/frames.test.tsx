import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { countFrame, frameOf, framedText, listFrame } from '../src/lib/frames';
import { Marked } from '../src/pages/wordpractice/WordCards';

describe('collocation frames', () => {
  it('knows fixed phrases from the list', () => {
    expect(framedText('certain degree', listFrame('certain degree'))).toBe('to a certain degree');
    expect(framedText('a certain degree', frameOf('a certain degree', []))).toBe('to a certain degree');
    expect(framedText('certain way', frameOf('certain way', []))).toBe('in a certain way');
    expect(framedText('pay attention', frameOf('pay attention', []))).toBe('pay attention to');
  });

  it('counts the preposition before and after the phrase in sentences', () => {
    const s = ['I agree with you to some extent here.', 'Prices rose to a high level.', 'It stayed at a high level for years.',
      'We kept it at a high level of quality.', 'They worked at a high level.'];
    const f = countFrame('high level', s, { work: 'v1', keep: 'v1', high: 'j1', level: 'n1' });
    expect(f?.before).toEqual(['at', 'a']);
    expect(f?.source).toBe('examples');
  });

  it('needs at least 3 sentences and a clear majority', () => {
    expect(countFrame('high level', ['It stayed at a high level.', 'at a high level we go.'])).toBeNull();
    const mixed = ['at a high level.', 'to a high level.', 'on a high level.', 'in a high level.'];
    expect(countFrame('high level', mixed, { high: 'j1' })).toBeNull();
  });

  it('reads "to" before a verb as an infinitive, not a preposition', () => {
    const s = ['He depends on us to help.', 'It depends on the weather.', 'Success depends on work.', 'I want to depend on you.'];
    const f = frameOf('depend', s, { depend: 'v1', help: 'v1' });
    expect(f?.after).toBe('on');
    expect(f?.before).toEqual([]);
  });

  it('falls back to the word list', () => {
    expect(framedText('proportional', frameOf('proportional', []))).toBe('proportional to');
    expect(framedText('highly dependent', frameOf('highly dependent', []))).toBe('highly dependent on');
    expect(framedText('depend heavily', frameOf('depend heavily', []))).toBe('depend heavily on');
    expect(frameOf('depend on', [])?.after ?? '').toBe('');
    expect(frameOf('tight tolerance', [])).toBeNull();
  });

  it('colours the preposition in an example sentence', () => {
    const { container } = render(<Marked text="I understand you to a certain degree." phrase="certain degree" />);
    expect(container.querySelector('.wp-mark-prep')?.textContent).toBe('to a');
    expect(container.querySelector('.wp-mark')?.textContent).toBe('certain degree');
    expect(container.textContent).toBe('I understand you to a certain degree.');
  });
});
