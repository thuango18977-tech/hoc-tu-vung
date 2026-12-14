import type { Collocation, Example, Word, WordForm } from './types';
import { PARTICLES, PHRASAL_VERBS } from '../data/phrasal-verbs';
const PARTICLE_SET = new Set([...PARTICLES, 'to', 'of', 'with', 'for', 'at', 'from']);
import { inflections, makeQuestion, normWord, tokens, MAX_ORDER_WORDS, MIN_ORDER_WORDS, type FillQ, type OrderQ } from './grammar';
import { shuffle, type Rng } from './drill';
import { isNegative } from './tone';

/**
 * Practice for one word (opened by clicking the word):
 * - collocations: pick the meaning (4 choices), put a sentence with the collocation in order, write your own sentence with it (graded);
 * - word formation: pick the part of speech (4 choices), put a sentence with the form in order, fill in the right form given the base word.
 */
export type CollKind = 'meaning' | 'order' | 'write';
export type FormKind = 'pos' | 'order' | 'fill';

export const COLL_LABEL: Record<CollKind, string> = { meaning: 'Chọn nghĩa', order: 'Sắp xếp câu', write: 'Viết câu' };
export const COLL_HINT: Record<CollKind, string> = {
  meaning: 'Trắc nghiệm 4 đáp án: collocation này nghĩa là gì?',
  order: 'Sắp xếp lại câu ví dụ có chứa collocation.',
  write: 'Tự viết 1 câu với collocation cho trước, máy chấm ngữ pháp.',
};
export const FORM_LABEL: Record<FormKind, string> = { pos: 'Chọn từ loại', order: 'Sắp xếp câu', fill: 'Điền dạng từ' };
export const FORM_HINT: Record<FormKind, string> = {
  pos: 'Trắc nghiệm 4 đáp án: từ này thuộc từ loại gì?',
  order: 'Sắp xếp lại câu có chứa dạng từ.',
  fill: 'Cho từ gốc, điền dạng từ đúng với ngữ cảnh câu.',
};

// ---------- finding a phrase or a word form in a sentence ----------

/** Placeholder words in a collocation ("make sth up", "on one's own"): stand for 0–3 words of the sentence. */
export const SLOT = new Set(['sth', 'sb', 'something', 'somebody', 'someone', "one's", 'ones', 'oneself', 'smth', 'st', 'sb\'s', 'sth\'s', '...', '…']);
/** Articles are often swapped in real sentences ("carry a load" / "carry the load" / "carry loads"). */
export const ARTICLES = new Set(['a', 'an', 'the']);

export function formsOf(w: string): Set<string> {
  const base = normWord(w);
  const out = new Set(inflections(base));
  // Irregular verbs that often appear in collocations.
  const irr: Record<string, string[]> = {
    make: ['made'], take: ['took', 'taken', 'taking'], give: ['gave', 'given'], do: ['did', 'done', 'does'], go: ['went', 'gone', 'goes'],
    have: ['had', 'has', 'having'], get: ['got', 'gotten', 'getting'], run: ['ran', 'running'], keep: ['kept'], hold: ['held'],
    bring: ['brought'], come: ['came'], set: ['setting'], put: ['putting'], break: ['broke', 'broken'], draw: ['drew', 'drawn'],
    lead: ['led'], meet: ['met'], pay: ['paid'], build: ['built'], find: ['found'], lose: ['lost'], catch: ['caught'], be: ['is', 'are', 'was', 'were', 'been', 'being', 'am'],
    say: ['said'], see: ['saw', 'seen'], tell: ['told'], think: ['thought'], know: ['knew', 'known'], write: ['wrote', 'written'], rise: ['rose', 'risen'],
    fall: ['fell', 'fallen'], grow: ['grew', 'grown'], show: ['shown'], throw: ['threw', 'thrown'], undergo: ['underwent', 'undergone'], bear: ['bore', 'borne'],
    cut: ['cutting'], shut: ['shutting'], split: ['splitting'], lay: ['laid'], leave: ['left'], wear: ['wore', 'worn'], tear: ['tore', 'torn'],
    wake: ['woke', 'woken'], stand: ['stood'], stick: ['stuck'], blow: ['blew', 'blown'], burn: ['burnt'], hang: ['hung'], deal: ['dealt'],
    sit: ['sat', 'sitting'], speak: ['spoke', 'spoken'], begin: ['began', 'begun'], drive: ['drove', 'driven'], ride: ['rode', 'ridden'], fight: ['fought'],
    buy: ['bought'], sell: ['sold'], send: ['sent'], spend: ['spent'], feel: ['felt'], sleep: ['slept'], let: ['letting'], win: ['won', 'winning'],
  };
  for (const x of irr[base] ?? []) out.add(x);
  return out;
}

/**
 * Where a phrase occurs in a list of sentence tokens: [first, last] token index, or null.
 * Each phrase word may be inflected (conduct → conducted), articles may change or drop, and placeholders (sth, one's) match 0–3 words.
 */
export function findPhrase(toks: string[], phrase: string): [number, number] | null {
  const want = phrase.trim().split(/\s+/).map(w => w.toLowerCase().replace(/[()]/g, '')).filter(Boolean);
  const words = toks.map(normWord);
  if (!want.length) return null;
  const match = (pi: number, si: number): number | null => {
    if (pi === want.length) return si - 1;
    const p = want[pi];
    if (SLOT.has(p)) {
      for (let k = 0; k <= 3 && si + k <= words.length; k++) { const r = match(pi + 1, si + k); if (r !== null) return r; }
      return null;
    }
    if (ARTICLES.has(p)) {
      if (si < words.length && ARTICLES.has(words[si])) { const r = match(pi + 1, si + 1); if (r !== null) return r; }
      return match(pi + 1, si);
    }
    if (si >= words.length) return null;
    return formsOf(p).has(words[si]) ? match(pi + 1, si + 1) : null;
  };
  for (let s = 0; s < words.length; s++) {
    if (ARTICLES.has(want[0]) || SLOT.has(want[0])) continue; // a phrase never starts on an optional word in practice
    const end = match(0, s);
    if (end !== null && end >= s) return [s, end];
  }
  return null;
}

/** True when the sentence uses the phrase (in any inflected form). */
export function usesPhrase(sentence: string, phrase: string): boolean {
  return findPhrase(tokens(sentence), phrase) !== null;
}

/** Index of the token that is exactly this word form (or its plural/-s/-ed/-ing), or -1. */
export function findForm(toks: string[], form: string): number {
  const f = normWord(form);
  if (!f || /\s/.test(form.trim())) return -1;
  const set = formsOf(f);
  return toks.findIndex(t => set.has(normWord(t)));
}

const okLength = (e: Example) => { const n = tokens(e.en).length; return n >= MIN_ORDER_WORDS && n <= 30; };

/** Not a negative or pessimistic sentence (the word and the item being practised do not count against it). */
const warmEnough = (word: Word, e: Example, item: string) => !isNegative(e.en, e.vi ?? '', `${word.term} ${item}`);

/** The word's own example sentences that contain the collocation (negative ones left out). */
export function examplesForPhrase(word: Word, phrase: string): Example[] {
  return (word.examples ?? []).filter(e => e.en?.trim() && okLength(e) && usesPhrase(e.en, phrase) && warmEnough(word, e, phrase));
}

/** The word's own example sentences that contain this word form (negative ones left out). */
export function examplesForForm(word: Word, form: string): Example[] {
  return (word.examples ?? []).filter(e => e.en?.trim() && okLength(e) && findForm(tokens(e.en), form) >= 0 && warmEnough(word, e, form));
}

// ---------- parts of speech ----------

export type Pos = 'noun' | 'verb' | 'adj' | 'adv';
export const POS_CHOICES: Pos[] = ['noun', 'verb', 'adj', 'adv'];
export const POS_LABEL: Record<Pos, string> = {
  noun: 'Danh từ (noun)', verb: 'Động từ (verb)', adj: 'Tính từ (adjective)', adv: 'Trạng từ (adverb)',
};

/** Maps the many ways a part of speech gets written (n, n., noun, danh từ, adjective, tt…) to one of four. */
export function normPos(pos?: string): Pos | null {
  const p = (pos ?? '').toLowerCase().trim().replace(/[.()[\]]/g, '');
  if (!p) return null;
  if (/^(n|noun|nouns|danh từ|dt|countable noun|uncountable noun|c|u)$/.test(p) || p.startsWith('noun')) return 'noun';
  if (/^(v|vt|vi|verb|động từ|đt|phrasal verb)$/.test(p) || p.startsWith('verb')) return 'verb';
  if (/^(adj|a|adjective|tính từ|tt)$/.test(p) || p.startsWith('adj')) return 'adj';
  if (/^(adv|adverb|trạng từ|trt|phó từ)$/.test(p) || p.startsWith('adv')) return 'adv';
  return null;
}

/** The word itself plus its recorded forms, each with a known part of speech when possible. Duplicates removed. */
export function wordFamily(word: Word): WordForm[] {
  const out: WordForm[] = [];
  const seen = new Set<string>();
  const add = (f: WordForm) => {
    const k = f.word.trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(f);
  };
  add({ word: word.term.trim(), pos: word.pos ?? '', meaning: word.meaning });
  for (const f of word.forms ?? []) add(f);
  return out;
}

// ---------- questions ----------

export interface ChoiceQ { kind: 'meaning' | 'pos'; key: string; prompt: string; sub?: string; example?: Example; choices: string[]; correct: number; speakText: string }
export interface WriteQ { kind: 'write'; key: string; coll: Collocation; word: Word }
export type CollQuestion = ChoiceQ | (OrderQ & { coll: Collocation }) | WriteQ;
export type FormQuestion = ChoiceQ | OrderQ | FillQ;

/** Four meanings: the right one plus the word's other collocations, then collocations and meanings of other words. */
export function buildMeaningQ(word: Word, coll: Collocation, pool: Word[], key: string, rng: Rng = Math.random): ChoiceQ {
  const answer = coll.meaning.trim();
  const norm = (s: string) => s.trim().toLowerCase();
  const seen = new Set([norm(answer)]);
  const own = shuffle(word.collocations.filter(c => c.phrase !== coll.phrase).map(c => c.meaning), rng);
  const others = shuffle(pool.filter(w => w.id !== word.id).flatMap(w => [...w.collocations.map(c => c.meaning), w.meaning]), rng);
  const distractors: string[] = [];
  for (const m of [...own, ...others]) {
    if (distractors.length === 3) break;
    if (!m?.trim() || seen.has(norm(m))) continue;
    seen.add(norm(m));
    distractors.push(m.trim());
  }
  const choices = shuffle([answer, ...distractors], rng);
  return { kind: 'meaning', key, prompt: coll.phrase, choices, correct: choices.indexOf(answer), speakText: coll.phrase };
}

/** Which part of speech is this form? The four choices are always noun, verb, adjective, adverb. */
export function buildPosQ(form: WordForm, key: string, example?: Example): ChoiceQ | null {
  const pos = normPos(form.pos);
  if (!pos) return null;
  const choices = POS_CHOICES.map(p => POS_LABEL[p]);
  return { kind: 'pos', key, prompt: form.word, sub: form.meaning || undefined, example, choices, correct: POS_CHOICES.indexOf(pos), speakText: form.word };
}

export function buildOrderQ(word: Word, ex: Example, key: string, rng: Rng = Math.random): OrderQ | null {
  if (tokens(ex.en).length > MAX_ORDER_WORDS + 4) return null;
  return makeQuestion(word, ex, 'order', key, rng) as OrderQ;
}

/** Blanks the form in the sentence; the hint is the base word (the word being studied), as in a word-formation exercise. */
export function buildFormFillQ(word: Word, form: WordForm, ex: Example, key: string): FillQ | null {
  const toks = tokens(ex.en);
  const i = findForm(toks, form.word);
  if (i < 0) return null;
  const m = toks[i].match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/)!;
  const base = word.term.trim().replace(/^to /i, '');
  if (normWord(m[2]) === normWord(base)) return null; // the answer would just be the hint
  return {
    kind: 'fill', word, example: ex, key, answer: m[2], hint: base.toUpperCase(),
    before: toks.slice(0, i).join(' ') + (i > 0 ? ' ' : '') + m[1],
    after: m[3] + (i < toks.length - 1 ? ' ' + toks.slice(i + 1).join(' ') : ''),
  };
}

/** Sentences available for each collocation / form: the word's own first, then any fetched ones. */
export type SentenceMap = Record<string, Example[]>;
export const sentenceKey = (s: string) => s.trim().toLowerCase();

/** One question per collocation for the chosen kind (order needs a sentence; write and meaning always work). */
export function buildCollSet(word: Word, kind: CollKind, pool: Word[], extra: SentenceMap, rng: Rng = Math.random): CollQuestion[] {
  const out: CollQuestion[] = [];
  for (const [n, coll] of shuffle(word.collocations.filter(c => c.phrase.trim()), rng).entries()) {
    const key = `${kind}-${n}`;
    if (kind === 'meaning') { if (coll.meaning.trim()) out.push(buildMeaningQ(word, coll, pool, key, rng)); continue; }
    if (kind === 'write') { out.push({ kind: 'write', key, coll, word }); continue; }
    const sents = [...examplesForPhrase(word, coll.phrase), ...(extra[sentenceKey(coll.phrase)] ?? [])];
    const ex = sents[0];
    const q = ex && buildOrderQ(word, ex, key, rng);
    if (q) out.push({ ...q, coll });
  }
  // Meaning questions need at least two different meanings to be a choice.
  return out.filter(q => q.kind !== 'meaning' || (q as ChoiceQ).choices.length >= 2);
}

export function buildFormSet(word: Word, kind: FormKind, extra: SentenceMap, rng: Rng = Math.random): FormQuestion[] {
  const out: FormQuestion[] = [];
  const fam = wordFamily(word);
  for (const [n, form] of shuffle(fam, rng).entries()) {
    const key = `${kind}-${n}`;
    const sents = [...examplesForForm(word, form.word), ...(extra[sentenceKey(form.word)] ?? [])];
    if (kind === 'pos') { const q = buildPosQ(form, key, sents[0]); if (q) out.push(q); continue; }
    for (const ex of sents) {
      const q = kind === 'order' ? buildOrderQ(word, ex, key, rng) : buildFormFillQ(word, form, ex, key);
      if (q) { out.push(q); break; }
    }
  }
  return out;
}

/** Highlights where the phrase sits in an example: [before, phrase, after]. */
export function splitAround(sentence: string, phrase: string): [string, string, string] | null {
  const toks = tokens(sentence);
  const span = findPhrase(toks, phrase);
  if (!span) return null;
  const [a, b] = span;
  // Punctuation stuck to the first/last word stays outside the highlight: "(tight tolerance)." → "(" + "tight tolerance" + ")."
  const lead = toks[a].match(/^[^A-Za-z0-9]*/)![0];
  const trail = toks[b].match(/[^A-Za-z0-9]*$/)![0];
  const mid = toks.slice(a, b + 1).join(' ');
  return [toks.slice(0, a).join(' ') + (a ? ' ' : '') + lead, mid.slice(lead.length, mid.length - trail.length), trail + (b < toks.length - 1 ? ' ' : '') + toks.slice(b + 1).join(' ')];
}

// ---------- marking collocations and phrasal verbs in a sentence ----------

export type MarkKind = 'coll' | 'pv';
export interface Found { kind: MarkKind; phrase: string; meaning: string; tokens: number[] }

/**
 * Phrasal verbs from the built-in list that occur in the sentence. The verb may be inflected, and for a
 * two-word phrasal verb up to three words may sit between verb and particle ("carried the experiment out").
 */
export function findPhrasalVerbs(toks: string[]): Found[] {
  const words = toks.map(normWord);
  const out: Found[] = [];
  for (const pv of PHRASAL_VERBS) {
    const verbForms = formsOf(pv.verb);
    for (let i = 0; i < words.length; i++) {
      if (!verbForms.has(words[i])) continue;
      const maxGap = pv.particles.length === 1 ? 3 : 1;
      let hit: number[] | null = null;
      for (let g = 0; g <= maxGap && !hit; g++) {
        const start = i + 1 + g;
        // Words between verb and particle form the object: no particle among them, and no clause break (comma…).
        const gap = toks.slice(i + 1, start);
        if (gap.some((t, k) => PARTICLE_SET.has(words[i + 1 + k]) || /[,;:.!?]$/.test(t))) break;
        if (pv.particles.every((p, k) => words[start + k] === p)) hit = [i, ...pv.particles.map((_, k) => start + k)];
      }
      if (hit) { out.push({ kind: 'pv', phrase: pv.phrase, meaning: pv.meaning, tokens: hit }); break; }
    }
  }
  const span = (f: Found) => f.tokens[f.tokens.length - 1] - f.tokens[0];
  return out.filter(a => !out.some(b => b !== a && (
    // A longer phrasal verb wins over a shorter one it contains ("run out of" over "run out").
    (b.tokens.length > a.tokens.length && a.tokens.every(t => b.tokens.includes(t))) ||
    // On the same verb, the particle right after it wins ("carried out a test on" is carry out, not carry on).
    (b.tokens[0] === a.tokens[0] && b.tokens.length === a.tokens.length && span(b) < span(a)))));
}

/** The word's collocations and the phrasal verbs found in a sentence, with the token indexes each covers. */
export function annotate(sentence: string, word?: Pick<Word, 'collocations'>): { tokens: string[]; found: Found[] } {
  const toks = tokens(sentence);
  const pvs = findPhrasalVerbs(toks);
  const pvSet = new Set(pvs.map(p => p.phrase));
  const colls: Found[] = [];
  for (const c of word?.collocations ?? []) {
    if (!c.phrase.trim() || pvSet.has(c.phrase.trim().toLowerCase())) continue;
    const span = findPhrase(toks, c.phrase);
    if (span) colls.push({ kind: 'coll', phrase: c.phrase, meaning: c.meaning, tokens: Array.from({ length: span[1] - span[0] + 1 }, (_, k) => span[0] + k) });
  }
  // A phrasal verb that is also one of the word's collocations keeps the user's own meaning.
  for (const p of pvs) {
    const own = word?.collocations.find(c => c.phrase.trim().toLowerCase() === p.phrase);
    if (own?.meaning.trim()) p.meaning = own.meaning;
  }
  return { tokens: toks, found: [...colls, ...pvs] };
}
