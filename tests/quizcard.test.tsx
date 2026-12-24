import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import QuizCard from '../src/pages/drill/QuizCard';
import { NEXT_MS } from '../src/lib/motion';
import type { QuizQuestion } from '../src/lib/drill';

vi.mock('../src/lib/speech', async (orig) => ({ ...(await orig() as object), speak: () => {} }));

const q: QuizQuestion = {
  word: { id: 1, deckId: 1, term: 'beam', termKey: 'beam', meaning: 'dầm', collocations: [], examples: [], state: 'new', srs: null, nextCollocation: 0, createdAt: 0 },
  dir: 'en', prompt: 'beam', choices: ['cột', 'dầm', 'sàn', 'móng'], correct: 1,
};

afterEach(() => vi.useRealTimers());

describe('QuizCard', () => {
  it('shows right and moves on by itself', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<QuizCard q={q} onDone={onDone} />);
    fireEvent.click(screen.getByText('dầm'));
    expect(screen.getByText(/Chính xác/)).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(NEXT_MS.right); });
    expect(onDone.mock.calls).toEqual([[true]]);
  });

  it('shows the right answer after a wrong pick, then moves on; Enter skips the wait once', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<QuizCard q={q} onDone={onDone} />);
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByText(/Đáp án: dầm/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(NEXT_MS.right); });
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Enter' });
    act(() => { vi.advanceTimersByTime(NEXT_MS.wrong); });
    expect(onDone.mock.calls).toEqual([[false]]);
  });
});
