/**
 * Free, rule-based check that an example sentence is used in the sense the word is learnt in.
 * Idea: the Vietnamese translation of a sentence that uses "bank" as "ngân hàng" says "ngân hàng"; one that uses it as
 * "bờ" (river bank) does not. So a sentence whose translation contains none of the meanings is probably another sense.
 * It can only judge sentences that have a translation and words that have a Vietnamese meaning.
 */
import type { Example, Word } from './types';
import { looksVietnamese } from './suggest';
import { usesPhrase, findForm } from './wordpractice';
import { tokens } from './grammar';

/** Very common syllables that say nothing about the sense ("sự", "làm", "một"…). */
const FILLER = new Set(('sự việc cái con người kẻ những các một của cho và với là có được bị làm ra vào lên xuống đi đến ' +
  'trong ngoài trên dưới tính nhà rất hơn nhất này đó ấy thì mà để khi đã đang sẽ vẫn không chưa').split(' '));

const vnorm = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** "(kỹ thuật) dung sai; sức chịu đựng, khoan dung" → ["dung sai", "sức chịu đựng", "khoan dung"]. */
export function meaningParts(meaning: string): string[] {
  return (meaning ?? '').split(/[;,/\n]|\s-\s/)
    .map(m => vnorm(m.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')))
    .filter(m => m && looksVietnamese(m));
}

/**
 * How well a Vietnamese sentence fits the meanings: 2 = contains a whole meaning, 1 = contains at least half of a
 * meaning's telling syllables, 0 = none, null = cannot tell (no meaning or no translation).
 */
export function senseScore(vi: string, meanings: string[]): 0 | 1 | 2 | null {
  const text = vnorm(vi ?? '');
  const parts = meanings.flatMap(meaningParts);
  if (!text || !parts.length) return null;
  const padded = ` ${text} `;
  let best: 0 | 1 | 2 = 0;
  for (const m of parts) {
    if (padded.includes(` ${m} `)) return 2;
    const syl = m.split(' ').filter(s => !FILLER.has(s));
    if (!syl.length) continue;
    const have = syl.filter(s => padded.includes(` ${s} `)).length;
    if (have / syl.length >= 0.5) best = 1;
  }
  return best;
}

/** Sorts examples so the ones that fit the meanings come first (stable otherwise). */
export function rankBySense<T extends Example>(list: T[], meanings: string[]): T[] {
  const s = (e: T) => senseScore(e.vi, meanings) ?? 0.5;
  return list.map((e, i) => ({ e, i, k: s(e) })).sort((a, b) => b.k - a.k || a.i - b.i).map(x => x.e);
}

export type IssueKind = 'meaning-not-vi' | 'coll-meaning-not-vi' | 'form-meaning-not-vi' | 'example-off-sense' | 'example-without-word';
export interface Issue { kind: IssueKind; text: string; detail?: string; index?: number }

export const ISSUE_LABEL: Record<IssueKind, string> = {
  'meaning-not-vi': 'Nghĩa của từ không phải tiếng Việt',
  'coll-meaning-not-vi': 'Nghĩa collocation không phải tiếng Việt',
  'form-meaning-not-vi': 'Nghĩa dạng từ không phải tiếng Việt',
  'example-off-sense': 'Câu ví dụ có thể dùng từ theo nghĩa khác',
  'example-without-word': 'Câu ví dụ không chứa từ',
};

/** The meanings a sentence may legitimately carry: the word's, and those of its collocations / forms it contains. */
function meaningsFor(word: Word, en: string): string[] {
  const out = [word.meaning];
  for (const c of word.collocations) if (c.phrase.trim() && usesPhrase(en, c.phrase)) out.push(c.meaning);
  const toks = tokens(en);
  for (const f of word.forms ?? []) if (f.word.trim() && !/\s/.test(f.word.trim()) && findForm(toks, f.word) >= 0) out.push(f.meaning);
  return out.filter(Boolean);
}

/** Whether the sentence contains the word itself, one of its forms, or one of its collocations. */
function hasWord(word: Word, en: string): boolean {
  if (usesPhrase(en, word.term)) return true;
  const toks = tokens(en);
  if ((word.forms ?? []).some(f => f.word.trim() && (/\s/.test(f.word.trim()) ? usesPhrase(en, f.word) : findForm(toks, f.word) >= 0))) return true;
  return word.collocations.some(c => c.phrase.trim() && usesPhrase(en, c.phrase));
}

/** Everything in a word that looks semantically wrong by these rules. */
export function auditWord(word: Word): Issue[] {
  const out: Issue[] = [];
  if (word.meaning.trim() && !meaningParts(word.meaning).length) out.push({ kind: 'meaning-not-vi', text: word.meaning });
  for (const c of word.collocations) {
    if (c.phrase.trim() && c.meaning.trim() && !meaningParts(c.meaning).length) out.push({ kind: 'coll-meaning-not-vi', text: c.phrase, detail: c.meaning });
  }
  for (const f of word.forms ?? []) {
    if (f.word.trim() && f.meaning?.trim() && !meaningParts(f.meaning).length) out.push({ kind: 'form-meaning-not-vi', text: f.word, detail: f.meaning });
  }
  word.examples.forEach((e, index) => {
    if (!e.en.trim()) return;
    if (!hasWord(word, e.en)) { out.push({ kind: 'example-without-word', text: e.en, detail: e.vi, index }); return; }
    if (senseScore(e.vi, meaningsFor(word, e.en)) === 0) out.push({ kind: 'example-off-sense', text: e.en, detail: e.vi, index });
  });
  return out;
}

/** Examples that fit the meanings (or cannot be judged), best first; those that clearly do not fit are dropped. */
export function keepSense<T extends Example>(list: T[], meanings: string[], max = Infinity): T[] {
  return rankBySense(list, meanings).filter(e => senseScore(e.vi, meanings) !== 0).slice(0, max);
}

export interface SenseOption { pos: string; vi: string; en?: string; agreed?: boolean }
interface SenseLike { pos: string; vi: string[]; en: string[]; hints?: Record<string, string>; agreed?: string[] }

/**
 * A few clearly different senses to choose from: the best meaning of each part of speech first (one both dictionaries
 * agree on when there is one), then the next ones, up to `max`. Each has an English gloss when one is known.
 */
export function senseOptions(senses: SenseLike[], max = 4): SenseOption[] {
  const queues = senses.filter(s => s.vi.length).map(s => {
    const agreed = s.agreed ?? [];
    const order = [...agreed, ...s.vi.filter(v => !agreed.includes(v))];
    return { s, order, used: 0 };
  });
  const out: SenseOption[] = [];
  const seen = new Set<string>();
  for (let round = 0; out.length < max && queues.some(q => q.used < q.order.length); round++) {
    for (const q of queues) {
      if (out.length >= max) break;
      while (q.used < q.order.length) {
        const vi = q.order[q.used++];
        const key = vi.replace(/^\([^)]*\)\s*/, '').toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const en = q.s.hints?.[vi] ?? (round === 0 ? q.s.en[0] : undefined);
        out.push({ pos: q.s.pos, vi, ...(en ? { en } : {}), ...(q.s.agreed?.includes(vi) ? { agreed: true } : {}) });
        break;
      }
    }
  }
  return out;
}
