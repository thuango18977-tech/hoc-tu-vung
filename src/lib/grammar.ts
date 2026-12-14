import type { Example, Word } from './types';
import { shuffle, type Rng } from './drill';
import { isNegative } from './tone';

/**
 * Grammar practice built from the example sentences of the user's own words (no AI):
 * - translate: show the Vietnamese sentence, type it in English, graded word by word;
 * - fill: one word of the English sentence is blanked, the base word is given as a hint;
 * - order: the words of the sentence are shuffled, put them back in order.
 */
export type GrammarKind = 'translate' | 'fill' | 'order';

export const GRAMMAR_KINDS: GrammarKind[] = ['translate', 'fill', 'order'];
export const GRAMMAR_LABEL: Record<GrammarKind, string> = {
  translate: 'Dịch câu',
  fill: 'Điền từ',
  order: 'Sắp xếp câu',
};
export const GRAMMAR_HINT: Record<GrammarKind, string> = {
  translate: 'Đọc câu tiếng Việt, gõ lại bằng tiếng Anh. Chấm theo từng từ, chấp nhận sai nhẹ.',
  fill: 'Điền từ còn thiếu, chia đúng dạng (số nhiều, thì, -ing...).',
  order: 'Bấm các từ theo đúng thứ tự để tạo thành câu.',
};

interface Base { word: Word; example: Example; key: string }
export interface TranslateQ extends Base { kind: 'translate' }
export interface FillQ extends Base {
  kind: 'fill';
  /** The sentence split around the blank. */
  before: string; after: string;
  /** The word as it appears in the sentence, e.g. "machined". */
  answer: string;
  /** Shown next to the blank: the base word when the sentence uses another form, else the Vietnamese meaning. */
  hint: string;
}
export interface OrderQ extends Base {
  kind: 'order';
  /** The words in the right order, without the sentence's final punctuation (it would give the last word away). */
  tokens: string[];
  shuffled: string[];
  /** The final punctuation, shown after the answer: ".", "?"... */
  end: string;
}
export type GrammarQuestion = TranslateQ | FillQ | OrderQ;

/** Words of a sentence as written, with punctuation kept on the word it touches. */
export function tokens(sentence: string): string[] {
  return sentence.trim().split(/\s+/).filter(Boolean);
}

/** Lowercase, straight quotes, no punctuation except in-word apostrophes and hyphens. */
export function normWord(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9'\-]/g, '').replace(/^['\-]+|['\-]+$/g, '');
}

export const CONTRACTIONS: Record<string, string> = {
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not', cannot: 'can not',
  "won't": 'will not', "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not', "mustn't": 'must not',
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are',
  "it's": 'it is', "he's": 'he is', "she's": 'she is', "that's": 'that is', "there's": 'there is', "what's": 'what is',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "we'll": 'we will', "they'll": 'they will', "he'll": 'he will', "she'll": 'she will', "it'll": 'it will',
  "i'd": 'i would', "you'd": 'you would', "we'd": 'we would', "they'd": 'they would', "he'd": 'he would', "she'd": 'she would',
  "let's": 'let us',
};

/** Normalized words of an English sentence, with contractions spelled out so "don't" = "do not". */
export function sentenceWords(s: string): string[] {
  return tokens(s).map(normWord).filter(Boolean).flatMap(t => (CONTRACTIONS[t] ?? t).split(' '));
}

function levenshtein<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean = (x, y) => x === y): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (eq(a[i - 1], b[j - 1]) ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}
const chars = (s: string) => [...s];
/** Two words count as the same when they differ by at most one letter (two for long words): a typo, not a different word. */
export const nearWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && levenshtein(chars(a), chars(b)) <= (a.length >= 8 ? 2 : 1));

export interface TranslateResult {
  verdict: 'correct' | 'close' | 'wrong';
  /** Share of the model sentence matched, 0–1. */
  score: number;
  /** The model sentence's words, each marked as found in the answer or missing. */
  model: { text: string; hit: boolean }[];
}

/**
 * Grades an English translation against the model sentence word by word.
 * correct: same words in the same order (case, punctuation, contractions and small typos ignored);
 * close: at least 75% of the sentence right; else wrong.
 */
export function gradeTranslation(typed: string, model: string): TranslateResult {
  const want = sentenceWords(model);
  const got = sentenceWords(typed);
  const exact = levenshtein(got, want);
  const loose = levenshtein(got, want, nearWord);
  const score = want.length ? Math.max(0, 1 - loose / want.length) : 0;
  const verdict = !got.length ? 'wrong' : exact === 0 || loose === 0 ? 'correct' : score >= 0.75 ? 'close' : 'wrong';
  const pool = [...got];
  const shown = tokens(model).map(text => {
    const ws = (CONTRACTIONS[normWord(text)] ?? normWord(text)).split(' ').filter(Boolean);
    const hit = ws.length > 0 && ws.every(w => {
      const i = pool.findIndex(g => nearWord(g, w));
      if (i >= 0) pool.splice(i, 1);
      return i >= 0;
    });
    return { text, hit };
  });
  return { verdict, score, model: shown };
}

/** Rough English inflections of a word, to find it in a sentence: stress → stresses, stressed; machine → machined, machining. */
export function inflections(base: string): string[] {
  const b = base.toLowerCase();
  const out = new Set([b, b + 's', b + 'es', b + 'ed', b + 'ing', b + 'd', b + 'er', b + 'est', b + 'ly']);
  if (b.endsWith('e')) { out.add(b.slice(0, -1) + 'ing'); out.add(b.slice(0, -1) + 'ed'); }
  if (/[^aeiou]y$/.test(b)) { const s = b.slice(0, -1); out.add(s + 'ies'); out.add(s + 'ied'); out.add(s + 'ier'); out.add(s + 'iest'); out.add(s + 'ily'); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(b)) { const d = b + b.slice(-1); out.add(d + 'ed'); out.add(d + 'ing'); out.add(d + 'er'); }
  if (b.endsWith('ie')) out.add(b.slice(0, -2) + 'ying');
  return [...out];
}

/** Index of the sentence token that is the word (or a form of it), or -1. Single-word terms only. */
export function findWord(toks: string[], word: Word): number {
  const term = word.term.trim().toLowerCase().replace(/^to /, '');
  if (!term || /\s/.test(term)) return -1;
  const forms = new Set([...inflections(term), ...(word.forms ?? []).map(f => f.word.toLowerCase())]);
  return toks.findIndex(t => forms.has(normWord(t)));
}

/** Splits a token like "(stress)," into its leading punctuation, the word and its trailing punctuation. */
function splitPunct(tok: string): [string, string, string] {
  const m = tok.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/)!;
  return [m[1], m[2], m[3]];
}

export const MIN_ORDER_WORDS = 3;
export const MAX_ORDER_WORDS = 14;

/** The example sentences a question can be made from: English present, not too long, not negative. */
export function usableExamples(word: Word): Example[] {
  return (word.examples ?? []).filter(e => e.en?.trim() && tokens(e.en).length >= MIN_ORDER_WORDS && tokens(e.en).length <= 30
    && !isNegative(e.en, e.vi ?? '', word.term));
}

/** Question kinds possible for one example sentence. */
export function kindsFor(word: Word, ex: Example): GrammarKind[] {
  const t = tokens(ex.en);
  const out: GrammarKind[] = [];
  if (ex.vi?.trim()) out.push('translate');
  if (findWord(t, word) >= 0) out.push('fill');
  if (t.length <= MAX_ORDER_WORDS) out.push('order');
  return out;
}

export function makeQuestion(word: Word, example: Example, kind: GrammarKind, key: string, rng: Rng = Math.random): GrammarQuestion {
  const toks = tokens(example.en);
  if (kind === 'fill') {
    const i = findWord(toks, word);
    const [lead, core, trail] = splitPunct(toks[i]);
    const base = word.term.trim().replace(/^to /i, '');
    const hint = core.toLowerCase() === base.toLowerCase() ? word.meaning : base;
    return {
      kind, word, example, key, answer: core, hint,
      before: toks.slice(0, i).join(' ') + (i > 0 ? ' ' : '') + lead,
      after: trail + (i < toks.length - 1 ? ' ' + toks.slice(i + 1).join(' ') : ''),
    };
  }
  if (kind === 'order') {
    const words = [...toks];
    const m = words[words.length - 1].match(/^(.*?[A-Za-z0-9'"”’)])([.!?…]+)$/);
    const end = m ? m[2] : '';
    if (m) words[words.length - 1] = m[1];
    let shuffled = shuffle(words, rng);
    for (let n = 0; n < 5 && shuffled.join(' ') === words.join(' '); n++) shuffled = shuffle(words, rng);
    return { kind, word, example, key, tokens: words, shuffled, end };
  }
  return { kind, word, example, key };
}

/** Checks a filled-in word: case and surrounding spaces ignored, typos are not (spelling the form is the point). */
export function checkFill(typed: string, answer: string): boolean {
  return normWord(typed) === normWord(answer);
}

/** Checks a word order: right when it spells the same sentence, ignoring case and punctuation. */
export function checkOrder(picked: string[], toks: string[]): boolean {
  return sentenceWords(picked.join(' ')).join(' ') === sentenceWords(toks.join(' ')).join(' ');
}

/**
 * Builds up to count questions (0 = one per usable word) from the words' example sentences.
 * Each word gives at most one question; its kind is drawn from the chosen kinds that suit the sentence,
 * favouring the kind used least so far so the mix stays even.
 */
export function buildGrammarSet(words: Word[], kinds: GrammarKind[], count: number, rng: Rng = Math.random): GrammarQuestion[] {
  const used: Record<GrammarKind, number> = { translate: 0, fill: 0, order: 0 };
  const out: GrammarQuestion[] = [];
  for (const word of shuffle(words, rng)) {
    if (count > 0 && out.length >= count) break;
    const options = shuffle(usableExamples(word), rng)
      .flatMap(ex => kindsFor(word, ex).filter(k => kinds.includes(k)).map(k => ({ ex, k })));
    if (!options.length) continue;
    const least = Math.min(...options.map(o => used[o.k]));
    const pool = options.filter(o => used[o.k] === least);
    const { ex, k } = pool[Math.floor(rng() * pool.length)];
    used[k]++;
    out.push(makeQuestion(word, ex, k, `${k}-${word.id}-${out.length}`, rng));
  }
  return out;
}

/** How many of the words can give a question with these kinds. */
export function countUsable(words: Word[], kinds: GrammarKind[]): number {
  return words.filter(w => usableExamples(w).some(ex => kindsFor(w, ex).some(k => kinds.includes(k)))).length;
}
