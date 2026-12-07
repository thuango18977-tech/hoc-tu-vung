import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { chooseMode } from '../src/pages/cards/PracticeCard';
import type { Attempt } from '../src/lib/types';

vi.mock('../src/lib/speech', async (orig) => ({ ...(await orig() as object), isRecognitionSupported: () => false }));

const a = (mode: 'write' | 'speak', correct = true): Attempt => ({ wordId: 1, phrase: 'p', mode, text: '', correct, at: 0, day: 'd' });

describe('chooseMode', () => {
  it('write first, then speak', () => {
    expect(chooseMode([])).toBe('write');
    expect(chooseMode([a('write')])).toBe('speak');
    expect(chooseMode([a('write'), a('speak', false)])).toBe('speak');
  });
});

describe('PracticeCard', () => {
  it('falls back to writing when speech recognition is unsupported', async () => {
    const { db } = await import('../src/lib/db');
    await db.delete(); await db.open();
    await db.attempts.add(a('write'));
    const { default: PracticeCard } = await import('../src/pages/cards/PracticeCard');
    render(<PracticeCard word={{ id: 1, deckId: 1, term: 'tolerance', termKey: 'tolerance', meaning: 'dung sai', collocations: [{ phrase: 'tight tolerance', meaning: 'dung sai hẹp' }], examples: [], state: 'practicing', srs: null, nextCollocation: 0, createdAt: 0 }} onDone={() => {}} />);
    expect(await screen.findByText(/không hỗ trợ nhận giọng nói/)).toBeTruthy();
    expect(screen.getByPlaceholderText(/Viết câu của bạn/)).toBeTruthy();
  });
});
