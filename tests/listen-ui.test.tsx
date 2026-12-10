import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DictationCard, SpeakingCard } from '../src/pages/listen/SentenceCards';
import { AUTO_NEXT_MS } from '../src/pages/grammar/GrammarCards';
import type { SentenceItem } from '../src/lib/listen';
import type { Word } from '../src/lib/types';

afterEach(cleanup);
vi.mock('../src/lib/speech', async (orig) => ({ ...(await orig() as object), speak: () => {} }));

const word: Word = { id: 1, deckId: 1, term: 'tolerance', termKey: 'tolerance', meaning: 'dung sai', collocations: [],
  examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0 };
const item: SentenceItem = { word, text: 'All parts were within tolerance.', vi: 'Mọi chi tiết đều trong dung sai.', phrase: 'within tolerance', phraseMeaning: 'trong dung sai', key: 'k' };

describe('DictationCard', () => {
  it('a right answer moves on by itself', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<DictationCard item={item} onDone={done} />);
    const input = screen.getByLabelText('Câu bạn nghe được');
    fireEvent.change(input, { target: { value: 'all parts were within tolerance' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(/Chính xác/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(AUTO_NEXT_MS + 10); });
    expect(done).toHaveBeenCalledWith(true);
    vi.useRealTimers();
  });
  it('a wrong answer waits and shows what was missed', () => {
    const done = vi.fn();
    render(<DictationCard item={item} onDone={done} />);
    const input = screen.getByLabelText('Câu bạn nghe được');
    fireEvent.change(input, { target: { value: 'all part were' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(/Chưa đúng/)).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp/ }));
    expect(done).toHaveBeenCalledWith(false);
  });
});

describe('SpeakingCard without speech recognition', () => {
  it('falls back to self-check for both steps', () => {
    const done = vi.fn();
    render(<SpeakingCard item={item} onDone={done} />);
    expect(screen.getByText(/Bước 1\/2/)).toBeTruthy();
    expect(screen.getAllByText(/không nhận được giọng nói/).length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Mình nói được' }));
    expect(screen.getByText(/Bước 2\/2/)).toBeTruthy();
    expect(screen.getByText('within tolerance')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mình nói được' }));
    expect(done).toHaveBeenCalledWith(true);
  });
});
