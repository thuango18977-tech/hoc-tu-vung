import type { Word } from './types';
import { CONTRACTIONS, nearWord, normWord, tokens } from './grammar';
import { containsPhrase } from './match';
import { shuffle, type Rng } from './drill';
import { isNegative } from './tone';

/**
 * Listening (Nghe chép) and Speaking practice, built from the user's own words (no AI):
 * each word gives one sentence, preferably an example sentence that contains one of its collocations.
 */
export interface SentenceItem {
  word: Word;
  /** The English sentence to hear and type, or to repeat aloud. */
  text: string;
  /** Its Vietnamese translation, if known (a hint). */
  vi: string;
  /** The phrase to use in your own sentence: the collocation in the sentence, else the first collocation, else the word. */
  phrase: string;
  phraseMeaning: string;
  key: string;
}

const MAX_WORDS = 30;

/**
 * Picks the sentence for a word: an example containing a collocation first, then one containing the word,
 * then any example, then the collocation itself, then the bare word.
 */
export function pickSentence(word: Word, rng: Rng = Math.random): Omit<SentenceItem, 'key'> {
  const examples = shuffle((word.examples ?? []).filter(e => e.en?.trim() && tokens(e.en).length <= MAX_WORDS
    && !isNegative(e.en, e.vi ?? '', word.term)), rng);
  const colls = (word.collocations ?? []).filter(c => c.phrase?.trim());
  const first = colls[0];
  const fallback = { phrase: first?.phrase ?? word.term, phraseMeaning: first?.meaning || word.meaning };
  for (const e of examples) {
    const c = colls.find(c => containsPhrase(e.en, c.phrase).found);
    if (c) return { word, text: e.en.trim(), vi: e.vi ?? '', phrase: c.phrase, phraseMeaning: c.meaning || word.meaning };
  }
  const withWord = examples.find(e => containsPhrase(e.en, word.term).found);
  const ex = withWord ?? examples[0];
  if (ex) return { word, text: ex.en.trim(), vi: ex.vi ?? '', ...fallback };
  if (first) return { word, text: first.phrase, vi: first.meaning || word.meaning, ...fallback };
  return { word, text: word.term, vi: word.meaning, ...fallback };
}

/** One sentence per word, in random order; count 0 = every word. */
export function buildSentenceSet(words: Word[], count: number, rng: Rng = Math.random): SentenceItem[] {
  const picked = shuffle(words.filter(w => w.term?.trim()), rng);
  return (count > 0 ? picked.slice(0, count) : picked).map((w, i) => ({ ...pickSentence(w, rng), key: `s-${w.id}-${i}` }));
}

export type WordStatus = 'ok' | 'typo' | 'miss';
export interface CompareResult {
  verdict: 'correct' | 'close' | 'wrong';
  /** Share of the model sentence right, 0–1 (a typo counts half). */
  score: number;
  /** The model sentence's words as written, each marked right, misspelled or missing. */
  model: { text: string; status: WordStatus }[];
  /** Words in the answer that are not in the sentence. */
  extra: string[];
}

/** Normalized words with contractions spelled out; each remembers which written token it came from. */
function expand(sentence: string): { w: string; tok: number; raw: string }[] {
  return tokens(sentence).flatMap((raw, tok) => {
    const n = normWord(raw);
    if (!n) return [];
    return (CONTRACTIONS[n] ?? n).split(' ').map(w => ({ w, tok, raw }));
  });
}

/**
 * Compares what was typed (or heard) with the model sentence word by word, aligning the two like a diff.
 * Case, punctuation and contractions ("don't" = "do not") are ignored. A word one or two letters off is a typo.
 * correct: every word right and nothing extra; close: at least 75% right; else wrong.
 */
export function compareSentence(answer: string, model: string): CompareResult {
  const want = expand(model);
  const got = expand(answer);
  const n = got.length, m = want.length;
  const SUB_TYPO = 0.5;
  // d[i][j] = cost of aligning the first i answer words with the first j model words.
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  const sub = (a: string, b: string) => (a === b ? 0 : nearWord(a, b) ? SUB_TYPO : Infinity);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + sub(got[i - 1].w, want[j - 1].w));
  }
  const status: WordStatus[] = want.map(() => 'miss');
  const extra: string[] = [];
  for (let i = n, j = m; i > 0 || j > 0;) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + sub(got[i - 1].w, want[j - 1].w)) {
      status[j - 1] = got[i - 1].w === want[j - 1].w ? 'ok' : 'typo';
      i--; j--;
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) { j--; }
    else { extra.unshift(got[i - 1].raw); i--; }
  }
  // A written token is as good as its worst part ("don't" needs both "do" and "not").
  const rank: Record<WordStatus, number> = { ok: 0, typo: 1, miss: 2 };
  const shown = tokens(model).map(text => ({ text, status: 'ok' as WordStatus }));
  want.forEach((x, k) => { if (rank[status[k]] > rank[shown[x.tok].status]) shown[x.tok].status = status[k]; });
  const right = status.reduce((s, st) => s + (st === 'ok' ? 1 : st === 'typo' ? 0.5 : 0), 0);
  const score = m ? Math.max(0, (right - extra.length * 0.5) / m) : 0;
  const verdict = n === 0 ? 'wrong' : status.every(s => s === 'ok') && !extra.length ? 'correct' : score >= 0.75 ? 'close' : 'wrong';
  return { verdict, score, model: shown, extra };
}

/** Everyday situations for the "say your own sentence" step, picked by word so the same word keeps its situation in a round. */
export const SITUATIONS = [
  'Bạn đang giải thích cho bạn cùng nhóm trong giờ thực hành ở xưởng.',
  'Bạn báo cáo tiến độ đồ án với giảng viên.',
  'Bạn mô tả một sự cố máy móc vừa gặp hôm nay.',
  'Bạn cho một sinh viên năm nhất lời khuyên.',
  'Bạn kể về một việc bạn đã làm tuần trước.',
  'Bạn nêu ý kiến trong buổi họp nhóm.',
  'Bạn kể về kế hoạch của mình cho ngày mai.',
  'Bạn trả lời câu hỏi trong một buổi phỏng vấn thực tập.',
];

export function situationFor(word: Word, salt = 0): string {
  const seed = [...word.term].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, (word.id ?? 0) + salt);
  return SITUATIONS[seed % SITUATIONS.length];
}
