/**
 * More of our own grammar checks, for mistakes LanguageTool lets pass:
 * - tense: past in a when/if clause while the main clause is present or future
 *   ("When you violated the law, you can be fined" → "When you violate");
 * - a bare singular countable noun anywhere in the sentence ("I bought new car" → "a new car"), the same check as for the
 *   collocation (articles.ts), limited to src/data/countable-nouns.json: nouns that the bundled Tatoeba sentences use with
 *   a/an or in the plural at least 4 times and almost never bare (built by counting; a noun such as "law" that is often
 *   used bare, "study law", is left out). Tested on the other half of the sentences: about 1 false flag in 750;

 * - "punish" with an amount of money → "fine".
 */
import type { CefrTable } from './cefr';
import { ANY_NOUN, IRREGULAR, missingArticle, UNCOUNTABLE, type ArticleMatch } from './articles';
import { normWord, tokens } from './grammar';
import countableList from '../data/countable-nouns.json';

const COUNTABLE = new Set(countableList as string[]);

const mk = (offset: number, length: number, value: string, message: string, id: string): ArticleMatch =>
  ({ offset, length, message, replacements: [{ value }], rule: { id, issueType: 'grammar' } });

function starts(text: string, raw: string[]): number[] {
  const out: number[] = [];
  let pos = 0;
  for (const r of raw) { pos = text.indexOf(r, pos); out.push(pos); pos += r.length; }
  return out;
}
const core = (tok: string) => tok.replace(/^[^A-Za-z']+/, '').replace(/[^A-Za-z']+$/, '');

const SUBJECTS: Record<string, 'base' | 's'> = { i: 'base', you: 'base', we: 'base', they: 'base', he: 's', she: 's', it: 's' };
const PRESENT_MAIN = /\b(can|will|may|must|should|shall|won't|can't|cannot|mustn't|shouldn't)\b|'ll\b/i;
const PAST_MAIN = /\b(would|could|might|had|was|were|did|wouldn't|couldn't)\b/i;
const CLAUSE_START = new Set(['when', 'whenever', 'if', 'once']);

/** Base form of a past-tense verb, or null when the word is not one. */
export function pastToBase(t: CefrTable, w: string): string | null {
  const rev = Object.entries(IRREGULAR).find(([past]) => past === w);
  if (rev && /^(made|took|got|gave|found|built|wrote|drew|bought|brought|chose|saw|had|did|kept|held|ran|sent|spent|left|led|met|paid|sold|told|thought|felt|became|began|showed)$/.test(w)) return rev[1];
  if (!/ed$/.test(w)) return null;
  const tries = [w.replace(/ied$/, 'y'), w.replace(/(.)\1ed$/, '$1'), w.replace(/ed$/, ''), w.replace(/d$/, '')];
  for (const x of tries) if (x !== w && /v/.test(t[x] ?? '')) return x;
  return null;
}
const thirdPerson = (v: string) =>
  v === 'have' ? 'has' : v === 'do' ? 'does' : v === 'go' ? 'goes'
    : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : /(s|sh|ch|x|z|o)$/.test(v) ? v + 'es' : v + 's';

/** "When you violated the law, you can be fined": the when/if clause should be present too. */
export function tenseMismatch(text: string, t: CefrTable): ArticleMatch[] {
  const out: ArticleMatch[] = [];
  const parts = text.split(/,/);
  if (parts.length < 2) return out;
  let base = 0;
  const clauses = parts.map(p => { const c = { text: p, offset: base }; base += p.length + 1; return c; });
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    const raw = tokens(c.text);
    const words = raw.map(normWord);
    if (!CLAUSE_START.has(words[0]) || words.length < 3) continue;
    const other = clauses.filter((_, j) => j !== i).map(x => x.text).join(',');
    if (!PRESENT_MAIN.test(other) || PAST_MAIN.test(other)) continue;
    const subj = SUBJECTS[words[1]];
    if (!subj) continue;
    const at = starts(c.text, raw);
    const verb = words[2];
    let fixed: string | null = null;
    if (verb === 'was') fixed = words[1] === 'i' ? 'am' : 'is';
    else if (verb === 'were') fixed = subj === 's' ? 'is' : 'are';
    else {
      const b = pastToBase(t, verb);
      if (b) fixed = subj === 's' ? thirdPerson(b) : b;
    }
    if (!fixed) continue;
    const tok = core(raw[2]);
    out.push(mk(c.offset + at[2] + raw[2].indexOf(tok), tok.length, fixed,
      `Sai thì: vế chính nói về hiện tại/tương lai (can, will…) nên vế "${words[0]}" cũng dùng hiện tại: "${words[1]} ${fixed}", không dùng quá khứ "${verb}".`,
      'LOCAL_TENSE_MISMATCH'));
  }
  return out;
}

/** Bare singular countable nouns anywhere in the sentence (only words that are nothing but nouns). */
export function bareNouns(text: string, t: CefrTable, skip: string): ArticleMatch[] {
  const raw = tokens(text);
  const words = raw.map(normWord);
  const skipWords = new Set(skip.toLowerCase().split(/\s+/).map(normWord));
  const nounOnly = (w: string) => /^n\d$/.test(t[w] ?? '') && !UNCOUNTABLE.has(w);
  const countable = (w: string) => COUNTABLE.has(w) && nounOnly(w);
  const out: ArticleMatch[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!countable(w) || skipWords.has(w) || /^[A-Z]/.test(raw[i]) && i > 0) continue;
    if (i + 1 < words.length && !/[,.!?;:]$/.test(raw[i]) && /n/.test(t[words[i + 1]] ?? '')) continue; // head comes later
    const phrase = i > 0 && !/[,.!?;:]$/.test(raw[i - 1]) && nounOnly(words[i - 1]) ? `${words[i - 1]} ${w}` : w;
    const m = missingArticle(text, phrase, t, ANY_NOUN);
    if (m && !out.some(x => x.offset === m.offset)) out.push({ ...m, rule: { ...m.rule, id: 'LOCAL_MISSING_ARTICLE_ANY' } });
  }
  return out;
}

const PUNISH: Record<string, string> = { punish: 'fine', punished: 'fined', punishes: 'fines', punishing: 'fining' };
/** "be punished a certain amount" → "be fined a certain amount". */
export function punishMoney(text: string): ArticleMatch[] {
  const re = /\b(punish(?:ed|es|ing)?)\b(?=\s+(?:(?:a|an|the)\s+)?(?:certain\s+|large\s+|small\s+|huge\s+|big\s+)?(?:amount|sum|fine|money|\$|\d))/gi;
  const out: ArticleMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const word = m[1];
    const fix = PUNISH[word.toLowerCase()];
    out.push(mk(m.index, word.length, /^[A-Z]/.test(word) ? fix[0].toUpperCase() + fix.slice(1) : fix,
      'Phạt tiền dùng "fine" (be fined + số tiền, vd. "be fined 5 million dong"); "punish" không đi trực tiếp với số tiền.', 'LOCAL_PUNISH_MONEY'));
  }
  return out;
}
