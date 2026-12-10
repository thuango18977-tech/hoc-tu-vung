import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { buildPassage, buildQuestions, readable } from '../src/lib/reading';
import { buildDialogue, gradeReply, SCENARIOS, speakable } from '../src/lib/dialogue';
import ReadingPractice from '../src/pages/reading/ReadingPractice';
import DialoguePractice, { PARTNER_PAUSE_MS } from '../src/pages/dialogue/DialoguePractice';
import type { Word } from '../src/lib/types';

afterEach(cleanup);
vi.mock('../src/lib/speech', async (orig) => ({ ...(await orig() as object), speak: () => {} }));
vi.mock('../src/lib/actions', () => ({ markMissed: vi.fn(async () => undefined), saveAttempt: vi.fn(async () => undefined) }));

const mk = (id: number, term: string, meaning: string, en?: string, vi = ''): Word => ({
  id, deckId: 1, term, termKey: term, meaning, collocations: [], examples: en ? [{ en, vi }] : [],
  state: 'new', srs: null, nextCollocation: 0, createdAt: 0,
});
const words = [
  mk(1, 'lathe', 'máy tiện', 'She learned to operate a lathe.', 'Cô ấy học vận hành máy tiện.'),
  mk(2, 'tolerance', 'dung sai', 'The shaft has a tight tolerance.', 'Trục có dung sai chặt.'),
  mk(3, 'drill', 'máy khoan', 'He used a drill to make a hole.', 'Anh ấy dùng máy khoan để tạo lỗ.'),
  mk(4, 'gear', 'bánh răng', 'The gear turns the wheel slowly.', 'Bánh răng quay bánh xe chậm.'),
  mk(5, 'bolt', 'bu lông'),
];

describe('reading', () => {
  it('builds a passage from example sentences only, with the word marked', () => {
    expect(readable(words)).toHaveLength(4);
    const p = buildPassage(words);
    expect(p.sentences).toHaveLength(4);
    for (const s of p.sentences) expect(s.en.slice(s.start, s.end).toLowerCase()).toBe(s.word.term);
  });
  it('asks the meaning of each word and which sentence matches a translation', () => {
    const p = buildPassage(words);
    const qs = buildQuestions(p, words);
    expect(qs.filter(q => q.kind === 'meaning')).toHaveLength(4);
    expect(qs.filter(q => q.kind === 'sentence')).toHaveLength(2);
    for (const q of qs) {
      expect(new Set(q.choices).size).toBe(q.choices.length);
      expect(q.choices[q.correct]).toBe(q.kind === 'meaning' ? q.word.meaning : p.sentences.find(s => s.word === q.word)!.en);
    }
  });
  it('runs through the questions to the result', () => {
    render(<ReadingPractice words={words} pool={words} title="Đọc hiểu" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Trả lời câu hỏi/ }));
    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getAllByRole('button').find(b => b.className.startsWith('choice'))!);
      fireEvent.keyDown(window, { key: 'Enter' });
    }
    expect(screen.getByText(/Xong!/)).toBeTruthy();
  });
});

describe('dialogue', () => {
  it('alternates partner and your turns and ends with the closing line', () => {
    expect(speakable(words)).toHaveLength(4);
    const d = buildDialogue(words, 3, Math.random, 'project');
    expect(d.turns.map(t => t.who)).toEqual(['partner', 'you', 'partner', 'you', 'partner', 'you', 'partner']);
    expect(d.turns.at(-1)).toEqual({ who: 'partner', line: SCENARIOS.find(s => s.id === 'project')!.closing });
  });
  it('accepts the model idea or an own sentence with the phrase', () => {
    const turn = { word: words[0], target: 'She learned to operate a lathe.', vi: '', phrase: 'lathe', phraseMeaning: '' };
    expect(gradeReply('she learned to operate a lathe', turn)).toMatchObject({ ok: true, exact: true });
    expect(gradeReply('I fixed the old lathe today', turn).ok).toBe(true);
    expect(gradeReply('lathe', turn).ok).toBe(false);
    expect(gradeReply('I went home', turn).ok).toBe(false);
  });
  it('plays a scripted dialogue with typed replies', () => {
    vi.useFakeTimers();
    render(<DialoguePractice words={words.slice(0, 1)} title="Hội thoại" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }));
    act(() => { vi.advanceTimersByTime(PARTNER_PAUSE_MS + 3000); });
    const input = screen.getByLabelText('Câu trả lời của bạn');
    fireEvent.change(input, { target: { value: 'She learned to operate a lathe' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText(/Tốt lắm/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(5000); });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByText(/Hết hội thoại/)).toBeTruthy();
    vi.useRealTimers();
  });
});
