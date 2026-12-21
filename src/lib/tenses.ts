import { CONTRACTIONS, gradeTranslation, normWord, sentenceWords, type TranslateResult } from './grammar';

/**
 * The "Thì" (tenses) lessons under Ngữ pháp. The content lives in src/data/tenses/ in a compact text format
 * (written for this app, not copied from any book) and is parsed here:
 *
 * Theory lines:  "# Heading", "## Sub heading", "- bullet", "= formula", "! note", "> English | Tiếng Việt", else a paragraph.
 * Questions:
 *   gap       "He usually (get) {gets} home at six."   — {a|b} is a blank, a and b both accepted
 *   mc        "Question ___ :: option | *right option | option"
 *   tf        "T: statement" or "F: statement"
 *   sentence  "cues / to / build => Accepted answer. || Another accepted answer."
 */

export type TenseId =
  | 'present-simple' | 'present-continuous' | 'present-perfect'
  | 'past-simple' | 'past-continuous' | 'past-perfect'
  | 'future-simple' | 'be-going-to';

export interface GapQ { type: 'gap'; text: string; parts: (string | string[])[] }
export interface McQ { type: 'mc'; text: string; q: string; options: string[]; answer: number }
export interface SentenceQ { type: 'sentence'; text: string; q: string; answers: string[] }
export type Question = GapQ | McQ | SentenceQ;

export interface Worksheet {
  /** Unique inside the tense, used to keep the best score. */
  id: string;
  title: string;
  /** One line under the title: what to do. */
  hint?: string;
  /** A worked example shown before the questions, e.g. "I/ go/ school => I go to school." */
  example?: string;
  /** Optional table the questions are about, as rows "| a | b |" (first row = header), e.g. a weekly schedule. */
  table?: string[];
  questions: string[];
}
export interface Reading {
  id: string;
  title: string;
  passage: string;
  tasks: Worksheet[];
}
export interface Essay {
  id: string;
  title: string;
  /** A note or letter to answer, shown in a box, if any. */
  note?: string;
  guide: string[];
  words: [number, number];
}
export type LessonGroup = 'parts' | 'tenses' | 'sentence';
export const GROUP_LABEL: Record<LessonGroup, string> = { parts: 'Từ loại', tenses: 'Các thì', sentence: 'Cấu trúc câu' };
/** The group a lesson is listed under; a missing or unknown group (e.g. from an older or newer pack) falls back to "tenses". */
export function groupOf(l: Pick<Lesson, 'group'>): LessonGroup {
  return l.group && l.group in GROUP_LABEL ? l.group : 'tenses';
}

/**
 * One grammar lesson (a unit of the book). The app bundles its own lessons for the 8 tenses; the user can import
 * a private pack (format "grammar-pack-v1") with the book's own text, kept only in their browser, which replaces
 * bundled lessons with the same id and adds new ones.
 */
export interface Lesson {
  id: string;
  /** Defaults to "tenses". */
  group?: LessonGroup;
  name: string;
  en: string;
  /** One-line formula shown on the card, e.g. "S + V(s/es)". */
  formula?: string;
  /** Where the content comes from, e.g. "Sách, Unit 5". */
  source?: string;
  theory: string[];
  exercises: Worksheet[];
  reading: Reading[];
  writing: Worksheet[];
  essay?: Essay;
  /** More writing tasks after the first essay. */
  essays?: Essay[];
}
/** A bundled tense lesson. */
export interface Tense extends Lesson { id: TenseId; formula: string; essay: Essay }

export const isTenseId = (id: string): id is TenseId =>
  ['present-simple', 'present-continuous', 'present-perfect', 'past-simple', 'past-continuous', 'past-perfect', 'future-simple', 'be-going-to'].includes(id);
export const essaysOf = (l: Lesson): Essay[] => [...(l.essay ? [l.essay] : []), ...(l.essays ?? [])];

// ---------- parsing ----------

export function parseQuestion(text: string): Question {
  const s = text.trim();
  const tf = /^([TF]):\s*(.+)$/.exec(s);
  if (tf) return { type: 'mc', text: s, q: tf[2], options: ['True', 'False'], answer: tf[1] === 'T' ? 0 : 1 };
  if (s.includes(' :: ')) {
    const [q, rest] = s.split(' :: ');
    const raw = rest.split(' | ').map(o => o.trim());
    const answer = raw.findIndex(o => o.startsWith('*'));
    if (answer < 0 || raw.filter(o => o.startsWith('*')).length > 1) throw new Error(`Câu trắc nghiệm cần đúng một đáp án *: ${s}`);
    return { type: 'mc', text: s, q: q.trim(), options: raw.map(o => o.replace(/^\*/, '')), answer };
  }
  if (s.includes(' => ')) {
    const [q, rest] = s.split(' => ');
    const answers = rest.split(' || ').map(a => a.trim()).filter(Boolean);
    if (!answers.length) throw new Error(`Câu viết lại thiếu đáp án: ${s}`);
    return { type: 'sentence', text: s, q: q.trim(), answers };
  }
  const parts: (string | string[])[] = [];
  const re = /\{([^}]*)\}/g;
  let last = 0;
  for (let m; (m = re.exec(s));) {
    if (m.index > last) parts.push(s.slice(last, m.index));
    const alts = m[1].split('|').map(a => a.trim()).filter(Boolean);  // "Ø" = leave it empty (no article)
    if (!alts.length) throw new Error(`Chỗ trống thiếu đáp án: ${s}`);
    parts.push(alts);
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push(s.slice(last));
  if (!parts.some(p => Array.isArray(p))) throw new Error(`Không nhận ra dạng câu hỏi: ${s}`);
  return { type: 'gap', text: s, parts };
}

export const blanks = (q: GapQ) => q.parts.filter((p): p is string[] => Array.isArray(p));

export type TheoryLine =
  | { kind: 'h1' | 'h2' | 'li' | 'formula' | 'note' | 'p'; text: string }
  | { kind: 'ex'; en: string; vi: string }
  | { kind: 'row'; cells: string[] };

export function parseTheory(line: string): TheoryLine {
  if (line.startsWith('## ')) return { kind: 'h2', text: line.slice(3) };
  if (line.startsWith('# ')) return { kind: 'h1', text: line.slice(2) };
  if (line.startsWith('- ')) return { kind: 'li', text: line.slice(2) };
  if (line.startsWith('= ')) return { kind: 'formula', text: line.slice(2) };
  if (line.startsWith('! ')) return { kind: 'note', text: line.slice(2) };
  if (line.startsWith('|')) return { kind: 'row', cells: line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim()) };
  if (line.startsWith('> ')) {
    const [en, vi = ''] = line.slice(2).split(' | ');
    return { kind: 'ex', en: en.trim(), vi: vi.trim() };
  }
  return { kind: 'p', text: line };
}

// ---------- grading ----------

/** Words of a short answer, lowercase, with contractions spelled out: "Doesn't" → ["does", "not"]. */
function answerWords(s: string): string[] {
  return s.trim().split(/\s+/).map(normWord).filter(Boolean).flatMap(t => (CONTRACTIONS[t] ?? t).split(' '));
}

/** True when the typed blank matches one of the accepted answers (case, curly quotes and contractions ignored). */
const EMPTY_MARKS = new Set(['', '-', '–', '0', 'x', 'ø']);
export function blankOk(typed: string, accepted: string[]): boolean {
  if (accepted.includes('Ø') && EMPTY_MARKS.has(typed.trim().toLowerCase())) return true;
  const got = answerWords(typed).join(' ');
  return got !== '' && accepted.some(a => answerWords(a).join(' ') === got);
}

export function checkGap(q: GapQ, typed: string[]): boolean[] {
  return blanks(q).map((alts, i) => blankOk(typed[i] ?? '', alts));
}

export interface SentenceCheck { ok: boolean; best: string; detail: TranslateResult }

/**
 * A sentence is right when its words equal one accepted answer exactly (case, punctuation and contractions
 * ignored). Typos are not forgiven here, since "work"/"works" is the point of the exercise.
 * best: the accepted answer closest to what was typed, to show as the correction.
 */
export function checkSentence(typed: string, answers: string[]): SentenceCheck {
  const got = sentenceWords(typed).join(' ');
  const ok = got !== '' && answers.some(a => sentenceWords(a).join(' ') === got);
  let best = answers[0];
  let detail = gradeTranslation(typed, best);
  for (const a of answers.slice(1)) {
    const d = gradeTranslation(typed, a);
    if (d.score > detail.score) { best = a; detail = d; }
  }
  if (ok) best = answers.find(a => sentenceWords(a).join(' ') === got) ?? best;
  return { ok, best, detail };
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(w => /[a-z]/i.test(w)).length;
}

// ---------- which tense a sentence uses (rough, for the paragraph check) ----------

/** Common irregular verbs: base, past, past participle. */
export const IRREGULAR: [string, string, string][] = [
  ['be', 'was/were', 'been'], ['become', 'became', 'become'], ['begin', 'began', 'begun'], ['bring', 'brought', 'brought'],
  ['build', 'built', 'built'], ['buy', 'bought', 'bought'], ['catch', 'caught', 'caught'], ['choose', 'chose', 'chosen'],
  ['come', 'came', 'come'], ['cost', 'cost', 'cost'], ['cut', 'cut', 'cut'], ['do', 'did', 'done'], ['draw', 'drew', 'drawn'],
  ['drink', 'drank', 'drunk'], ['drive', 'drove', 'driven'], ['eat', 'ate', 'eaten'], ['fall', 'fell', 'fallen'],
  ['feel', 'felt', 'felt'], ['find', 'found', 'found'], ['fly', 'flew', 'flown'], ['forget', 'forgot', 'forgotten'],
  ['get', 'got', 'got/gotten'], ['give', 'gave', 'given'], ['go', 'went', 'gone'], ['grow', 'grew', 'grown'],
  ['have', 'had', 'had'], ['hear', 'heard', 'heard'], ['hold', 'held', 'held'], ['keep', 'kept', 'kept'],
  ['know', 'knew', 'known'], ['learn', 'learnt/learned', 'learnt/learned'], ['leave', 'left', 'left'], ['lend', 'lent', 'lent'],
  ['let', 'let', 'let'], ['lose', 'lost', 'lost'], ['make', 'made', 'made'], ['mean', 'meant', 'meant'], ['meet', 'met', 'met'],
  ['pay', 'paid', 'paid'], ['put', 'put', 'put'], ['read', 'read', 'read'], ['ride', 'rode', 'ridden'], ['ring', 'rang', 'rung'],
  ['run', 'ran', 'run'], ['say', 'said', 'said'], ['see', 'saw', 'seen'], ['sell', 'sold', 'sold'], ['send', 'sent', 'sent'],
  ['sing', 'sang', 'sung'], ['sit', 'sat', 'sat'], ['sleep', 'slept', 'slept'], ['speak', 'spoke', 'spoken'],
  ['spend', 'spent', 'spent'], ['stand', 'stood', 'stood'], ['swim', 'swam', 'swum'], ['take', 'took', 'taken'],
  ['teach', 'taught', 'taught'], ['tell', 'told', 'told'], ['think', 'thought', 'thought'], ['throw', 'threw', 'thrown'],
  ['understand', 'understood', 'understood'], ['wake', 'woke', 'woken'], ['wear', 'wore', 'worn'], ['win', 'won', 'won'],
  ['write', 'wrote', 'written'],
];
// Past forms that look like the base (cut, put, read...) are left out: "I read every day" is present.
const PAST = new Set(IRREGULAR.flatMap(([b, p]) => p.split('/').filter(x => x !== b)).filter(w => w !== 'was' && w !== 'were'));
const PARTICIPLE = new Set(IRREGULAR.flatMap(([, , pp]) => pp.split('/')));
/** Regular -ed forms; words like need, feed, bed, red end in -ed but are not past forms. */
const regularEd = (w: string) => /^[a-z]{2,}ed$/.test(w) && !/eed$/.test(w) && !/^(bed|red|shed|sled|wed|hundred|naked|wicked|sacred)$/.test(w);
const isPast = (w: string) => PAST.has(w) || regularEd(w);
const isParticiple = (w: string) => PARTICIPLE.has(w) || regularEd(w);
/** Adverbs that may sit between the auxiliary and the verb: "has just finished", "will always help". */
const MID = /^(not|never|just|already|ever|always|often|usually|still|really|also|recently|probably|n't)$/;

export type TenseTag = TenseId;

/** The tenses a sentence's verb phrases use (rough). A sentence with no other tense and no modal counts as present simple. */
export function tensesIn(sentence: string): Set<TenseTag> {
  const w = sentence.toLowerCase().replace(/[‘’]/g, "'").replace(/won't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/'(m|re|s|ve|ll|d)\b/g, ' $1').split(/[^a-z']+/).filter(Boolean)
    .map(x => ({ m: 'am', re: 'are', ve: 'have', ll: 'will', d: 'would' } as Record<string, string>)[x] ?? x)
    // "'s" after a noun is possessive ("my cousin's wedding"); only after a pronoun is it "is" or "has".
    .filter((x, i, a) => x !== 's' || /^(he|she|it|that|there|what|who|where|here|this)$/.test(a[i - 1] ?? ''));
  const out = new Set<TenseTag>();
  const after = (i: number) => { let j = i + 1; while (j < w.length && MID.test(w[j])) j++; return j; };
  const AUX = /^(have|has|had|am|is|are|was|were|be|been|s|will|would|can|could|should|must|might|may|to|did|do|does)$/;
  for (let i = 0; i < w.length; i++) {
    const t = w[i]; const n = w[after(i)] ?? ''; const nn = w[after(i) + 1] ?? '';
    let prev = i - 1; while (prev >= 0 && MID.test(w[prev])) prev--;
    const p = w[prev] ?? '';
    if (/^(am|is|are|s)$/.test(t) && n === 'going' && nn === 'to') { out.add('be-going-to'); i = after(i) + 1; continue; }
    if (/^(am|is|are|s)$/.test(t) && /ing$/.test(n)) { out.add('present-continuous'); continue; }
    if (/^(was|were)$/.test(t)) { out.add(/ing$/.test(n) ? 'past-continuous' : 'past-simple'); continue; }
    if (/^(have|has|s)$/.test(t) && isParticiple(n)) { out.add('present-perfect'); i = after(i); continue; }
    if (t === 'had' && isParticiple(n)) { out.add('past-perfect'); i = after(i); continue; }
    if (/^(will|shall)$/.test(t)) { out.add('future-simple'); continue; }
    if (t === 'did') { out.add('past-simple'); continue; }
    if (isPast(t) && !AUX.test(p)) out.add('past-simple');
  }
  if (!out.size && !w.some(t => /^(can|could|would|should|must|might|may)$/.test(t))) out.add('present-simple');
  return out;
}

export function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => /[a-z]/i.test(s));
}

/** How many sentences of a paragraph use the tense. */
export function tenseUsage(text: string, tense: TenseId): { using: number; total: number } {
  const ss = splitSentences(text);
  return { using: ss.filter(s => tensesIn(s).has(tense)).length, total: ss.length };
}

// ---------- progress ----------

const PROGRESS_KEY = 'tense-progress';
export type Progress = Record<string, Record<string, { score: number; total: number }>>;

export function loadProgress(): Progress {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
/** Keeps the best score of a worksheet. */
export function saveScore(tense: string, sheet: string, score: number, total: number): Progress {
  const p = loadProgress();
  const prev = p[tense]?.[sheet];
  if (!prev || score > prev.score || total !== prev.total) {
    p[tense] = { ...p[tense], [sheet]: { score: prev && total === prev.total ? Math.max(score, prev.score) : score, total } };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }
  return p;
}

/** All graded worksheets of a tense, with a key unique inside it. */
export function sheetsOf(t: Lesson): { key: string; sheet: Worksheet }[] {
  return [
    ...t.exercises.map(s => ({ key: s.id, sheet: s })),
    ...t.reading.flatMap(r => r.tasks.map(s => ({ key: `${r.id}/${s.id}`, sheet: s }))),
    ...t.writing.map(s => ({ key: s.id, sheet: s })),
  ];
}

/** Share of all questions of the tense answered right at best, 0–1. */
export function tenseDone(t: Lesson, p: Progress = loadProgress()): number {
  let right = 0; let all = 0;
  for (const { key, sheet } of sheetsOf(t)) {
    all += sheet.questions.length;
    const s = p[t.id]?.[key];
    if (s && s.total === sheet.questions.length) right += s.score;
  }
  return all ? right / all : 0;
}
