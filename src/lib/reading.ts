import type { Word } from './types';
import { shuffle, type Rng } from './drill';
import { pickSentence } from './listen';
import { containsPhrase } from './match';
import { tokens } from './grammar';
import { warmExamples } from './tone';

/**
 * Đọc hiểu, built from the user's own words (no AI): a short passage made of the example sentences of
 * a few words of the folder, then questions on it:
 * - meaning: what a word means in the passage (4 choices, guessed from context);
 * - sentence: which sentence of the passage says a given Vietnamese sentence.
 */
export interface PassageSentence { word: Word; en: string; vi: string; start: number; end: number }
export interface Passage { sentences: PassageSentence[] }

export interface ReadingQuestion {
  kind: 'meaning' | 'sentence';
  word: Word;
  prompt: string;
  /** For a meaning question, the passage sentence the word sits in. */
  context?: string;
  choices: string[];
  correct: number;
  key: string;
}

export const PASSAGE_SIZE = 5;

/** Words that can go in a passage: they have an example sentence (not just a collocation). */
export function readable(words: Word[]): Word[] {
  return words.filter(w => warmExamples(w).some(e => e.en?.trim() && tokens(e.en).length >= 3));
}

/** Picks up to size words that have example sentences and puts one sentence of each in a passage. */
export function buildPassage(words: Word[], size = PASSAGE_SIZE, rng: Rng = Math.random): Passage {
  const sentences = shuffle(readable(words), rng).slice(0, size).map(word => {
    const withEx = { ...word, examples: warmExamples(word).filter(e => tokens(e.en).length >= 3) };
    const s = pickSentence(withEx, rng);
    let m = containsPhrase(s.text, word.term);
    if (!m.found) m = containsPhrase(s.text, s.phrase);
    return { word, en: s.text, vi: s.vi, start: m.start, end: m.end };
  });
  return { sentences };
}

function choicesWith(answer: string, others: string[], rng: Rng): { choices: string[]; correct: number } {
  const seen = new Set([answer.trim().toLowerCase()]);
  const pool = shuffle(others, rng).filter(o => {
    const k = o.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k); return true;
  }).slice(0, 3);
  const choices = shuffle([answer, ...pool], rng);
  return { choices, correct: choices.indexOf(answer) };
}

/**
 * One meaning question per word of the passage (distractors from the meanings of pool, the folder's or all words),
 * then up to two "which sentence" questions when the passage has Vietnamese translations.
 */
export function buildQuestions(p: Passage, pool: Word[], rng: Rng = Math.random): ReadingQuestion[] {
  const out: ReadingQuestion[] = [];
  for (const s of p.sentences) {
    const others = pool.filter(w => w.id !== s.word.id).map(w => w.meaning);
    const c = choicesWith(s.word.meaning, others, rng);
    if (c.choices.length < 2) continue;
    out.push({ kind: 'meaning', word: s.word, prompt: `Trong đoạn văn, “${s.word.term}” có nghĩa là gì?`, context: s.en, ...c, key: `m-${s.word.id}` });
  }
  if (p.sentences.length >= 2) {
    for (const s of shuffle(p.sentences.filter(s => s.vi.trim()), rng).slice(0, 2)) {
      const c = choicesWith(s.en, p.sentences.filter(o => o !== s).map(o => o.en), rng);
      out.push({ kind: 'sentence', word: s.word, prompt: `Câu nào trong đoạn có nghĩa: “${s.vi}”`, ...c, key: `s-${s.word.id}` });
    }
  }
  return out;
}
