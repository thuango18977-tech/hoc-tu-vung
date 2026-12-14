/**
 * Our own check for a missing article before the collocation, run beside LanguageTool, which often lets it pass
 * ("I think you should use flow chart for this part" → "use a flow chart").
 *
 * It only looks at the collocation being practised, and only flags it when all of these hold:
 * - the collocation is a noun phrase (it has no article, preposition or pronoun of its own) and ends in a singular noun;
 * - that noun is countable: not in the uncountable list below, not an -ness/-ism/-ics/-ing word, and the learner's
 *   own example sentences never use it bare;
 * - in the sentence it comes right after a verb, a preposition or "be" (skipping adjectives such as "a simple flow chart"),
 *   or starts the sentence as the subject, with no a/an/the/this/my… in front.
 * Parts of speech come from the bundled CEFR word list (src/data/cefr-words.json).
 */
import type { CefrTable } from './cefr';
import { findPhrase, SLOT } from './wordpractice';
import { normWord, tokens } from './grammar';

/** Same shape as a LanguageTool match, so it goes through the same scoring and correcting. */
export interface ArticleMatch {
  message: string; offset: number; length: number;
  replacements: { value: string }[];
  rule: { id: string; issueType: string };
}

/** Nouns that are usually uncountable (no a/an), common in study, science and engineering. */
export const UNCOUNTABLE = new Set(`
advice information knowledge research evidence feedback homework progress news equipment furniture luggage baggage
software hardware data traffic weather music money work help fun luck health safety stuff mail email
water air oil gas steel iron wood plastic concrete sand glass paper rice bread food fuel electricity energy power
heat light gravity friction pressure stress strain tension compression torque inertia momentum mass weight speed
velocity acceleration temperature humidity corrosion wear damage fatigue rust noise vibration radiation pollution
attention awareness care courage patience confidence experience practice training education teamwork leadership
time space nature society history physics mathematics maths math engineering science technology mechanics
transport transportation accommodation access permission behavior behaviour production construction maintenance
management development employment unemployment safety security insurance importance performance
`.split(/\s+/).filter(Boolean));

const MASS_SUFFIX = /(ness|ism|ics|ing)$/;
/** Often uncountable (stability, resistance…) but not always (ability, distance…): flag only when examples show "a …". */
const UNSURE_SUFFIX = /(ity|ance|ence|tion|sion|ment|ure)$/;

/** Verbs that do not take an object noun right after them. */
const NOT_OBJECT_VERBS = new Set('do does did can could will would shall should may might must let'.split(' '));
const BE = new Set("is am are was were be been being become becomes became it's that's there's here's he's she's what's i'm you're we're they're".split(' '));
/** Verbs followed by a bare verb ("help design", "let go"): a noun/verb word after them is likely a verb. */
const BARE_INF = new Set('help helps helped make makes made let lets have has had see saw watch hear heard feel felt go come dare rather'.split(' '));
/** "kind of …", "type of …": a bare noun is fine after these. */
const OF_HEADS = new Set('kind kinds type types sort sorts form forms version versions part lot lots number amount piece'.split(' '));
/** "by car", "at school", "in class": fixed phrases where the noun goes without an article. */
const BARE_AFTER_PREP = new Set('school class home work bed hospital church college university prison sea town foot time fact practice'.split(' '));
const SUBJECT_NEXT = new Set('is was can will would could should must may might has helps shows makes gives needs requires allows lets'.split(' '));

export const IRREGULAR: Record<string, string> = {
  made: 'make', took: 'take', taken: 'take', got: 'get', gave: 'give', given: 'give', found: 'find', built: 'build',
  wrote: 'write', written: 'write', drew: 'draw', drawn: 'draw', bought: 'buy', brought: 'bring', chose: 'choose',
  chosen: 'choose', saw: 'see', seen: 'see', had: 'have', did: 'do', done: 'do', kept: 'keep', held: 'hold', ran: 'run',
  sent: 'send', spent: 'spend', set: 'set', put: 'put', left: 'leave', led: 'lead', met: 'meet', paid: 'pay', sold: 'sell',
  told: 'tell', thought: 'think', felt: 'feel', became: 'become', began: 'begin', begun: 'begin', showed: 'show', shown: 'show',
};

/** Part-of-speech codes for a word or, failing that, for its base form (used → use, drawing → draw). */
function codes(t: CefrTable, w: string): string {
  if (t[w] && !/(ing|ed)$/.test(w)) return t[w];
  if (IRREGULAR[w]) return t[IRREGULAR[w]] ?? '';
  const tries = [
    w.replace(/ies$/, 'y'), w.replace(/ied$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, ''), w.replace(/ed$/, ''), w.replace(/d$/, ''),
    w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/(.)\1(ed|ing)$/, '$1'),
  ];
  for (const x of tries) if (x !== w && t[x]) return (t[w] ?? '') + t[x];
  return t[w] ?? '';
}
const has = (c: string, letter: string) => c.includes(letter);
const DETERMINERS = new Set('a an the this that these those my your his her its our their which whose what such no any some every each either neither another one'.split(' '));
const isDeterminer = (t: CefrTable, w: string) => DETERMINERS.has(w) || has(t[w] ?? '', 'd') || /'s$/.test(w) || /^\d/.test(w);

/** a or an, by sound: "an hour", "a university". */
export function articleFor(word: string): 'a' | 'an' {
  const w = word.toLowerCase();
  if (/^(hour|honest|honou?r|heir)/.test(w)) return 'an';
  if (/^(uni|use|usu|uti|eu|one|once|ur[aeiou])/.test(w)) return 'a';
  return /^[aeiou]/.test(w) ? 'an' : 'a';
}

/** Where a bare countable noun phrase sits in a token list: the index the article should go before, or -1 if none is missing. */
function bareAt(t: CefrTable, words: string[], raw: string[], start: number, end: number): number {
  // Step back over adjectives (and an adverb in front of one): "use simple flow chart" → the article goes before "simple".
  let s = start;
  for (let k = 0; k < 3 && s > 0; k++) {
    const w = words[s - 1];
    if (/[.!?;:]$/.test(raw[s - 1])) break;
    const c = t[w] ?? '';
    if (DETERMINERS.has(w)) break;
    if (has(c, 'j') && !has(c, 'd') && !has(c, 'v') || (has(c, 'r') && !has(c, 'p') && s < start && has(t[words[s]] ?? '', 'j'))) { s--; continue; }
    break;
  }
  const prev = s > 0 && !/[.!?;:]$/.test(raw[s - 1]) ? words[s - 1] : '';
  const first = words[s];
  const firstIsVerb = has(t[first] ?? '', 'v');
  if (!prev) {
    // Sentence start: only as a subject ("Flow chart is useful"), not an order ("Draw diagram…" is too unsure).
    return SUBJECT_NEXT.has(words[end + 1] ?? '') ? s : -1;
  }
  if (isDeterminer(t, prev) && !BE.has(prev)) return -1;
  // The phrase is only the first part of a longer noun ("table tennis", "machine learning", "exam questions").
  const next = /[,.!?;:]$/.test(raw[end]) ? '' : (words[end + 1] ?? '');
  const nc = next ? codes(t, next) : '';
  if (has(nc, 'n') && !/[pdco]/.test(nc)) return -1;
  // "mistake after mistake", "from country to country".
  if (['after', 'to', 'by'].includes(next) && words[end + 2] === words[end]) return -1;
  if (/^[A-Z]/.test(raw[end + 1] ?? '') && !/[,.!?;:]$/.test(raw[end])) return -1; // "Project Gutenberg"
  if (BE.has(prev) || (prev === 'not' && BE.has(words[s - 2] ?? ''))) return s;
  const pc = codes(t, prev);
  if (has(pc, 'p')) {
    if (prev === 'by' || BARE_AFTER_PREP.has(words[end])) return -1;
    if (prev === 'to' && firstIsVerb) return -1; // "to design …" is an infinitive
    if (prev === 'of' && OF_HEADS.has(words[s - 2] ?? '')) return -1;
    return s;
  }
  if (has(pc, 'v') && !NOT_OBJECT_VERBS.has(prev)) {
    // "the design flow chart": the word before is a noun here, not a verb.
    if (s >= 2 && isDeterminer(t, words[s - 2])) return -1;
    // "a new answering machine": an -ing word after an adjective is part of the noun.
    if (/ing$/.test(prev) && s >= 2 && has(t[words[s - 2]] ?? '', 'j')) return -1;
    return s;
  }
  return -1;
}

/** Whether the learner's example sentences show the noun as countable (true), uncountable (false) or say nothing (null). */
function countableIn(t: CefrTable, examples: string[], phrase: string, head: string): boolean | null {
  let seen: boolean | null = null;
  for (const e of examples) {
    const raw = tokens(e);
    const words = raw.map(normWord);
    if (words.some(w => w === `${head}s` || w === `${head}es`)) seen = true;
    const at = findPhrase(raw, phrase);
    if (!at || words[at[1]] !== head) continue;
    if (bareAt(t, words, raw, at[0], at[1]) >= 0) return false; // used bare where an article would be needed → uncountable
    if (at[0] > 0 && ['a', 'an'].includes(words[at[0] - 1])) seen = true;
  }
  return seen;
}

/** Marker for checking any noun of the sentence, not the collocation: the message then also offers the plural. */
export const ANY_NOUN: string[] = [];

export function missingArticle(text: string, phrase: string, t: CefrTable, examples: string[] = []): ArticleMatch | null {
  const want = phrase.trim().toLowerCase().split(/\s+/).map(normWord).filter(Boolean);
  if (!want.length || want.some(w => SLOT.has(w) || /[dpo]/.test(t[w] ?? ''))) return null;
  const head = want[want.length - 1];
  const hc = t[head] ?? '';
  if (!has(hc, 'n') || UNCOUNTABLE.has(head) || MASS_SUFFIX.test(head)) return null;
  // A one-word item that is also an adjective ("light") is too unsure; one that is also a verb ("book", "plan")
  // is checked, but not right after verbs that take a bare verb ("help plan").
  const oneWordVerb = want.length === 1 && has(hc, 'v');
  if (want.length === 1 && has(hc, 'j')) return null;

  const evidence = countableIn(t, examples, phrase, head);
  if (evidence === false) return null;
  if (UNSURE_SUFFIX.test(head) && evidence !== true) return null;

  const raw = tokens(text);
  const words = raw.map(normWord);
  const at = findPhrase(raw, phrase);
  if (!at || words[at[1]] !== head) return null; // plural ("flow charts") needs no article
  const s = bareAt(t, words, raw, at[0], at[1]);
  if (s < 0) return null;
  if (oneWordVerb && s > 0 && BARE_INF.has(words[s - 1])) return null;

  // Character offsets of tokens s … at[1] (without trailing punctuation).
  const starts: number[] = [];
  let pos = 0;
  for (const r of raw) { pos = text.indexOf(r, pos); starts.push(pos); pos += r.length; }
  const offset = starts[s];
  const lastTok = raw[at[1]];
  const endChar = starts[at[1]] + lastTok.replace(/[^A-Za-z0-9]+$/, '').length;
  const span = text.slice(offset, endChar);
  const art = articleFor(words[s]);
  const article = offset === 0 || /[.!?]\s*$/.test(text.slice(0, offset)) ? art[0].toUpperCase() + art.slice(1) : art;
  const fixed = article !== art ? span[0].toLowerCase() + span.slice(1) : span;
  return {
    message: `Thiếu mạo từ: "${head}" là danh từ đếm được số ít nên cần ${art === 'an' ? 'an' : 'a'} (hoặc the, this, my…) đứng trước`
      + (examples === ANY_NOUN ? `, hoặc dùng số nhiều (${head}s).` : '.'),
    offset, length: span.length,
    replacements: [{ value: `${article} ${fixed}` }],
    rule: { id: 'LOCAL_MISSING_ARTICLE', issueType: 'grammar' },
  };
}
