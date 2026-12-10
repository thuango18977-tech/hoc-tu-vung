import type { Word } from './types';

/** Study modes for free practice. They never change the SRS schedule. */
export type DrillMode = 'combo' | 'flashcard' | 'quiz' | 'type';
/** What one card asks. */
export type CardKind = 'flashcard' | 'quiz' | 'type';
/** en: show English, answer in Vietnamese; vi: the reverse; mix: random per question. */
export type Direction = 'en' | 'vi' | 'mix';

export const MODE_LABEL: Record<DrillMode, string> = {
  combo: 'Trắc nghiệm + Gõ nghĩa',
  flashcard: 'Flashcard',
  quiz: 'Trắc nghiệm 4 đáp án',
  type: 'Gõ nghĩa',
};

export type Rng = () => number;

export function shuffle<T>(xs: T[], rng: Rng = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function resolveDirection(d: Direction, rng: Rng = Math.random): 'en' | 'vi' {
  return d === 'mix' ? (rng() < 0.5 ? 'en' : 'vi') : d;
}

/** The side shown as the question and the side expected as the answer. */
export function sides(w: Word, dir: 'en' | 'vi'): { prompt: string; answer: string } {
  return dir === 'en' ? { prompt: w.term, answer: w.meaning } : { prompt: w.meaning, answer: w.term };
}

export interface QuizQuestion { word: Word; dir: 'en' | 'vi'; prompt: string; choices: string[]; correct: number }

/** Four choices (fewer when the pool is small): the right answer plus distinct distractors, preferring the same part of speech. */
export function buildQuiz(word: Word, pool: Word[], dir: 'en' | 'vi', rng: Rng = Math.random): QuizQuestion {
  const { prompt, answer } = sides(word, dir);
  const key = (s: string) => normalize(s);
  const seen = new Set([key(answer)]);
  const others = shuffle(pool.filter(w => w.id !== word.id), rng);
  const samePos = word.pos ? others.filter(w => w.pos === word.pos) : [];
  const distractors: string[] = [];
  for (const w of [...samePos, ...others]) {
    if (distractors.length === 3) break;
    const s = sides(w, dir).answer;
    if (!s.trim() || seen.has(key(s))) continue;
    seen.add(key(s));
    distractors.push(s);
  }
  const choices = shuffle([answer, ...distractors], rng);
  return { word, dir, prompt, choices, correct: choices.indexOf(answer) };
}

const stripMarks = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

/** Lowercase, drop bracketed notes like "(n)" and punctuation, collapse spaces. */
export function normalize(s: string): string {
  return s.normalize('NFC').toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[.!?"“”'‘’…:]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** Accepted answers: the whole meaning and each part split on , ; / or "hoặc". For English, "to go" also accepts "go". */
export function alternatives(expected: string, dir: 'en' | 'vi'): string[] {
  const parts = [expected, ...expected.split(/[,;/]| hoặc | or /)].map(normalize).filter(Boolean);
  const out = new Set(parts);
  if (dir === 'vi') for (const p of parts) if (p.startsWith('to ')) out.add(p.slice(3));
  return [...out];
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

export type Verdict = 'correct' | 'close' | 'wrong';

/**
 * Grades a typed answer against the expected side of a card.
 * dir is the card direction: 'en' means the user typed Vietnamese.
 * close = right apart from Vietnamese tone marks or a small typo.
 */
export function checkTyped(typed: string, expected: string, dir: 'en' | 'vi'): Verdict {
  const t = normalize(typed);
  if (!t) return 'wrong';
  const alts = alternatives(expected, dir);
  if (alts.includes(t)) return 'correct';
  const tPlain = stripMarks(t);
  for (const a of alts) {
    if (stripMarks(a) === tPlain) return 'close';
    const tol = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
    if (tol && levenshtein(stripMarks(a), tPlain) <= tol) return 'close';
  }
  return 'wrong';
}

export interface DrillSource { kind: 'all' | 'folder' | 'deck'; id?: number }

export function pickWords(words: Word[], src: DrillSource, count: number, rng: Rng = Math.random): Word[] {
  const pool = words.filter(w =>
    src.kind === 'all' ? true : src.kind === 'folder' ? w.folderIds?.includes(src.id!) : w.deckId === src.id);
  const picked = shuffle(pool, rng);
  return count > 0 ? picked.slice(0, count) : picked;
}

export const BATCH_SIZE = 5;

/** One planned card. batch groups the words of a combo round; retry marks a re-ask after a wrong answer. */
export interface Step { word: Word; kind: CardKind; batch: number; retry?: boolean }

/**
 * Orders the cards of a run. Combo mode works in rounds of BATCH_SIZE words:
 * a quiz on each word of the round, then typing the meaning of the same words, then the next round.
 */
export function planSteps(words: Word[], mode: DrillMode, batchSize = BATCH_SIZE): Step[] {
  if (mode !== 'combo') return words.map(word => ({ word, kind: mode, batch: 0 }));
  const out: Step[] = [];
  for (let i = 0; i < words.length; i += batchSize) {
    const round = words.slice(i, i + batchSize);
    const batch = i / batchSize;
    for (const word of round) out.push({ word, kind: 'quiz', batch });
    for (const word of round) out.push({ word, kind: 'type', batch });
  }
  return out;
}

/** Puts a missed card back at the end of its own part of the round, so a round finishes before the next one starts. */
export function requeue<T extends Step>(queue: T[], missed: T): T[] {
  // The missed card goes before the first card of a later part: the typing part of its round, or the next round.
  const later = queue.findIndex(s => s.batch > missed.batch || (s.batch === missed.batch && missed.kind === 'quiz' && s.kind === 'type'));
  const at = later === -1 ? queue.length : later;
  return [...queue.slice(0, at), { ...missed, retry: true }, ...queue.slice(at)];
}

export interface Streak { current: number; best: number }

export function nextStreak(s: Streak, ok: boolean): Streak {
  const current = ok ? s.current + 1 : 0;
  return { current, best: Math.max(s.best, current) };
}
