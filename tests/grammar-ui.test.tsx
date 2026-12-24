import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);
import { FillCard, OrderCard } from '../src/pages/grammar/GrammarCards';
import { NEXT_MS } from '../src/lib/motion';
import GrammarPractice from '../src/pages/grammar/GrammarPractice';
import { makeQuestion, type FillQ, type OrderQ } from '../src/lib/grammar';
import type { Word } from '../src/lib/types';

vi.mock('../src/lib/speech', async (orig) => ({ ...(await orig() as object), speak: () => {} }));

const word: Word = { id: 1, deckId: 1, term: 'tolerance', termKey: 'tolerance', meaning: 'dung sai', collocations: [],
  examples: [{ en: 'All parts were within tolerance.', vi: 'Mọi chi tiết đều nằm trong dung sai.' }], state: 'new', srs: null, nextCollocation: 0, createdAt: 0 };

describe('grammar cards', () => {
  it('fill: a right answer moves on by itself', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<FillCard q={makeQuestion(word, word.examples[0], 'fill', 'k') as FillQ} onDone={done} />);
    const input = screen.getByLabelText('Từ còn thiếu');
    fireEvent.change(input, { target: { value: 'tolerance' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(/Chính xác/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(NEXT_MS.sentence + 10); });
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(true);
    vi.useRealTimers();
  });
  it('order: checks once every word is placed and waits on a wrong answer', () => {
    const done = vi.fn();
    const q = makeQuestion(word, word.examples[0], 'order', 'k', () => 0) as OrderQ;
    render(<OrderCard q={q} onDone={done} />);
    // Click the bank chips in reverse order of the right sentence: wrong.
    for (const t of [...q.tokens].reverse()) {
      const bank = screen.getAllByRole('button', { name: t }).find(b => !(b as HTMLButtonElement).disabled && b.parentElement?.className === 'gr-bank')!;
      fireEvent.click(bank);
    }
    expect(screen.getByText(/Câu đúng/)).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp/ }));
    expect(done).toHaveBeenCalledWith(false);
  });
});

describe('GrammarPractice setup', () => {
  it('needs at least one question kind', () => {
    render(<GrammarPractice words={[word]} />);
    for (const name of ['Dịch câu', 'Điền từ', 'Sắp xếp câu']) fireEvent.click(screen.getByText(name));
    expect((screen.getByRole('button', { name: 'Bắt đầu' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Điền từ'));
    expect(screen.getByRole('button', { name: /Bắt đầu · 1 câu/ })).toBeTruthy();
  });
});
