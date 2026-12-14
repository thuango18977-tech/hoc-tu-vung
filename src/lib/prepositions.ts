/**
 * Our own preposition checks, run beside LanguageTool:
 * 1. The collocation being practised has a preposition ("depend on", "interested in", "pay attention to") and the
 *    sentence uses the same words with another preposition ("depend of") or without it ("listen music").
 *    Another preposition is fine when the word's own example sentences use it too ("responsible to").
 * 2. A short list of preposition mistakes Vietnamese learners often make, checked in the whole sentence
 *    ("discuss about", "mention about", "married with", "explain me").
 */
import { findPhrase, formsOf } from './wordpractice';
import { normWord, tokens } from './grammar';
import type { ArticleMatch } from './articles';
import { PHRASAL_VERBS } from '../data/phrasal-verbs';

/** Word + preposition pairs that are right in their own sense, so writing one of them is not a wrong preposition. */
export const VALID_PAIRS = new Set([
  ...PHRASAL_VERBS.filter(v => v.particles.length === 1).map(v => `${v.verb} ${v.particles[0]}`),
  ...`talk to|talk about|talk with|think of|think about|look at|look for|look after|look into|look like|speak to|speak with|speak about
agree with|agree to|agree on|agree about|apply for|apply to|arrive at|arrive in|wait for|wait on|deal with|care about|care for|hear of
hear about|hear from|worry about|dream of|dream about|laugh at|laugh about|write to|write about|learn about|learn from|ask for|ask about
search for|believe in|good at|good for|good with|good to|bad at|bad for|responsible for|responsible to|known for|known as|famous for
different from|different to|different than|similar to|interested in|afraid of|proud of|tired of|full of|aware of|capable of|fond of
keen on|focus on|rely on|depend on|consist of|consist in|belong to|listen to|graduate from|graduate in|work on|work for|work with|work in
work at|come from|come to|come in|go to|go for|go with|get to|get in|get on|get at|run for|run into|run on|take on|take in|take to
point at|point to|point out|refer to|reply to|respond to|react to|lead to|result in|result from|succeed in|participate in|invest in
pay for|pay to|vote for|fight for|fight with|fight against|compare with|compare to|provide for|provide with|prepare for|thank for`
    .split(/[|\n]/).map(x => x.trim()).filter(Boolean),
]);
/** Words that cannot take an object without their preposition ("listen music", "depend the weather"). */
const NEEDS_PREP = new Set('listen depend rely belong apologize apologise consist participate succeed refer reply respond react interested afraid proud aware capable fond keen responsible'.split(' '));
const WH = new Set('what how whether who whom where when which why if that'.split(' '));
const BE_LIKE = new Set("is am are was were be been being seem seems seemed feel feels felt become became very so too really quite not more less extremely i'm you're he's she's we're they're it's".split(' '));
/** "proud to be", "wait to go": "to" before a verb is an infinitive, not a preposition. */
const looksLikeVerb = (t: Record<string, string> | null, w: string) => !!t && /v/.test(t[w] ?? '') && !/[od]/.test(t[w] ?? '');

export const PREPOSITIONS = new Set('about at by for from in into of on onto to toward towards upon with within without over under through between among against'.split(' '));
/** Pairs that mean the same here, so swapping them is not a mistake. */
const SAME = [['on', 'upon'], ['toward', 'towards'], ['among', 'amongst']];
const same = (a: string, b: string) => a === b || SAME.some(p => p.includes(a) && p.includes(b));

const match = (offset: number, length: number, value: string, message: string, id: string): ArticleMatch =>
  ({ offset, length, message, replacements: [{ value }], rule: { id, issueType: 'grammar' } });

/** Character offset of each whitespace token in the text. */
function starts(text: string, raw: string[]): number[] {
  const out: number[] = [];
  let pos = 0;
  for (const r of raw) { pos = text.indexOf(r, pos); out.push(pos); pos += r.length; }
  return out;
}
const core = (tok: string) => tok.replace(/^[^A-Za-z0-9']+/, '').replace(/[^A-Za-z0-9']+$/, '');
const coreStart = (tok: string) => tok.length - tok.replace(/^[^A-Za-z0-9']+/, '').length;
const used = (sentences: string[], phrase: string) => sentences.some(s => findPhrase(tokens(s), phrase) !== null);

/** Wrong or missing preposition inside the collocation. */
export function collocationPreposition(text: string, phrase: string, examples: string[] = [], table: Record<string, string> | null = null): ArticleMatch | null {
  const want = phrase.trim().toLowerCase().split(/\s+/).map(w => w.replace(/[()]/g, '')).filter(Boolean);
  const raw = tokens(text);
  if (findPhrase(raw, phrase) !== null) return null;
  const words = raw.map(normWord);
  const at = starts(text, raw);
  for (let i = 1; i < want.length; i++) {
    const p = want[i];
    if (!PREPOSITIONS.has(p)) continue;
    const before = want[i - 1];

    // Another preposition in its place: "depend of the weather". Only for words tied to their preposition
    // (after most verbs another preposition just starts another phrase: "wait at the lights", "talk for an hour").
    const bound = NEEDS_PREP.has(before) || i >= 2;
    for (const alt of bound ? PREPOSITIONS : []) {
      if (same(alt, p)) continue;
      const variant = [...want.slice(0, i), alt, ...want.slice(i + 1)].join(' ');
      const r = findPhrase(raw, variant);
      if (!r || used(examples, variant)) continue;
      const k = words.findIndex((w, j) => j >= r[0] && j <= r[1] && w === alt && j > 0 && formsOf(before).has(words[j - 1]));
      const kk = k >= 0 ? k : words.findIndex((w, j) => j >= r[0] && j <= r[1] && w === alt);
      if (kk < 0) continue;
      if (VALID_PAIRS.has(`${before} ${alt}`) || (alt === 'to' && looksLikeVerb(table, words[kk + 1] ?? ''))) continue;
      const tok = raw[kk];
      const fixed = /^[A-Z]/.test(core(tok)) ? p[0].toUpperCase() + p.slice(1) : p;
      return match(at[kk] + coreStart(tok), core(tok).length, fixed,
        `Sai giới từ: "${phrase}" đi với "${p}", không dùng "${alt}".`, 'LOCAL_WRONG_PREPOSITION');
    }

    // No preposition at all: "listen music", "interested physics". Only when something follows that it should introduce.
    const rest = [...want.slice(0, i), ...want.slice(i + 1)];
    if (i === want.length - 1) {
      // Preposition last ("listen to"): the word before it must be followed by an object, not the end of the sentence.
      const r = findPhrase(raw, rest.join(' '));
      if (!r) continue;
      if (rest.length < 2 && !NEEDS_PREP.has(before)) continue; // "think it is", "look pale": many words work alone
      const last = r[1];
      const isAdj = !!table && /j/.test(table[before] ?? '') && !/v/.test(table[before] ?? '');
      if (rest.length < 2 && isAdj && !BE_LIKE.has(words[r[0] - 1] ?? '')) continue; // "proud parents"
      // "afraid he will…", "afraid it's…", "afraid Tom will…": a clause follows, no preposition needed.
      if (isAdj && (/^(i|he|she|we|they|you|it|there|this|that|to)('|$)/.test(words[last + 1] ?? '') || /^[A-Z]/.test(raw[last + 1] ?? ''))) continue;
      if (WH.has(words[last + 1] ?? '')) continue;
      if (/[,.!?;:]$/.test(raw[last]) || last + 1 >= raw.length) continue;
      const next = words[last + 1];
      if (PREPOSITIONS.has(next) || ['up', 'out', 'off', 'down', 'back', 'away', 'and', 'or', 'but', 'so', 'because', 'when', 'if', 'that', 'very', 'too', 'well', 'carefully', 'again', 'now', 'today'].includes(next) || /ly$/.test(next)) continue;
      if (used(examples, rest.join(' ') + ' ' + next)) continue;
      const tok = raw[last];
      const c = core(tok);
      return match(at[last] + coreStart(tok), c.length, `${c} ${p}`,
        `Thiếu giới từ: "${phrase}" cần "${p}" trước tân ngữ.`, 'LOCAL_MISSING_PREPOSITION');
    }
    if (rest.length >= 2) {
      // Preposition in the middle ("pay attention to sth" written as "pay attention sth" is caught above; here "within" in "fall within range").
      const r = findPhrase(raw, rest.join(' '));
      if (!r || used(examples, rest.join(' '))) continue;
      const k = words.findIndex((w, j) => j > r[0] && j <= r[1] && formsOf(want[i + 1]).has(w));
      if (k < 0) continue;
      const tok = raw[k];
      return match(at[k] + coreStart(tok), core(tok).length, `${p} ${core(tok)}`,
        `Thiếu giới từ: "${phrase}" cần "${p}" ở đây.`, 'LOCAL_MISSING_PREPOSITION');
    }
  }
  return null;
}

interface Rule { re: RegExp; fix: (m: RegExpExecArray) => string; msg: string }
const OBJ = '(me|him|her|us|them|you|it|the|a|an|this|that|my|your|his|our|their)';
/** Preposition mistakes learners often make. Group 1 is the part that gets replaced. */
const RULES: Rule[] = [
  { re: /\b((discuss(?:es|ed|ing)?) about)\b/gi, fix: m => m[2], msg: '"discuss" không đi với "about": discuss something.' },
  { re: /\b((mention(?:s|ed|ing)?) about)\b/gi, fix: m => m[2], msg: '"mention" không đi với "about": mention something.' },
  { re: /\b((emphasi[sz](?:e|es|ed|ing)) on)\b/gi, fix: m => m[2], msg: 'Động từ "emphasize" không cần "on" (danh từ thì "emphasis on").' },
  { re: /\b((comprise(?:s|d)?) of)\b/gi, fix: m => m[2], msg: '"comprise" không đi với "of" (hoặc dùng "consist of").' },
  { re: /\b((?:(is|are|was|were|am|be|been|get|gets|got|getting)\s+)?(marr(?:y|ies|ied|ying)) with)\b/gi, fix: m => m[2] ? `${m[2]} ${m[3]} to` : m[3], msg: 'Nói "marry someone" hoặc "be married to someone", không dùng "with".' },
  { re: /\b((depend(?:s|ed|ing)?) (of|from|in))\b/gi, fix: m => `${m[2]} on`, msg: '"depend" đi với "on".' },
  { re: /\b((interested) (about|on|for|with))\b/gi, fix: m => `${m[2]} in`, msg: '"interested" đi với "in".' },
  { re: /\b((consist(?:s|ed|ing)?) (from|by|with))\b/gi, fix: m => `${m[2]} of`, msg: '"consist" đi với "of".' },
  { re: /\b((responsible) (of|about|with))\b/gi, fix: m => `${m[2]} for`, msg: '"responsible" đi với "for".' },
  { re: /\b((afraid) (from|with))\b/gi, fix: m => `${m[2]} of`, msg: '"afraid" đi với "of".' },
  { re: /\b((arriv(?:e|es|ed|ing)) to)\b/gi, fix: m => `${m[2]} at`, msg: '"arrive" đi với "at" (nơi nhỏ) hoặc "in" (thành phố, nước), không dùng "to".' },
  { re: new RegExp(`\\b((listen(?:s|ed|ing)?) ${OBJ})\\b`, 'gi'), fix: m => `${m[2]} to ${m[3]}`, msg: '"listen" cần "to" trước tân ngữ: listen to something.' },
  { re: /\b((listen(?:s|ed|ing)?) (music|songs?|podcasts?|radio))\b/gi, fix: m => `${m[2]} to ${m[3]}`, msg: '"listen" cần "to" trước tân ngữ: listen to music.' },
  { re: /\b((explain(?:s|ed|ing)?) (me|him|her|us|them))\b(?!(?:\s+\S+){0,3}\s+to\b)/gi, fix: m => `${m[2]} to ${m[3]}`, msg: 'Nói "explain something to someone", không nói "explain someone".' },
  { re: /\b((?:i|we|you|they|he|she|it|to|don't|doesn't|didn't|still|may|might|often) (lack(?:s|ed)?) of)\b/gi, fix: m => m[1].replace(/ of$/i, ''), msg: 'Động từ "lack" không cần "of" (danh từ thì "a lack of").' },
];

/** Common preposition mistakes anywhere in the sentence. */
export function commonPrepositionMistakes(text: string): ArticleMatch[] {
  const out: ArticleMatch[] = [];
  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = r.re.exec(text))) {
      const offset = m.index + m[0].indexOf(m[1]);
      out.push(match(offset, m[1].length, r.fix(m), r.msg, 'LOCAL_COMMON_PREPOSITION'));
    }
  }
  return out;
}
