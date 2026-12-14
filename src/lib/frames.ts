/**
 * The preposition a collocation usually comes with, so it can be shown and used whole:
 * "certain degree" → "to a certain degree", "certain way" → "in a certain way", "depend" → "depend on".
 *
 * Three sources, in this order:
 * 1. A short hand-made list of fixed phrases ("to a certain degree", "in the long run").
 * 2. Counting, in example sentences (the word's own + the bundled Tatoeba corpus), the preposition right before the
 *    phrase (an article may sit between: "to a") and right after it. Shown only when one preposition is clearly the
 *    usual one: at least 3 sentences and at least half of them.
 * 3. A hand-made list of words tied to their preposition ("interested in", "proportional to"), used when the
 *    sentences say nothing clear.
 */
import { ARTICLES, findPhrase, formsOf, SLOT } from './wordpractice';
import { normWord, tokens } from './grammar';
import { PREPOSITIONS, VALID_PAIRS } from './prepositions';
import { commonPreps, usualPrep, type Follower } from './followers';

export interface Frame {
  /** Words before the phrase, e.g. ["to", "a"]. */
  before: string[];
  /** Preposition after the phrase, e.g. "on". */
  after: string;
  /** Where it came from: the hand-made list or counted in sentences. */
  source: 'list' | 'examples' | 'ngrams';
  /** For counted frames: sentences that used the frame / sentences with the phrase. */
  hits?: number;
  total?: number;
  /**
   * The phrase cannot stand alone ("under certain", "a high"): the words that usually complete it, most common first
   * ("circumstances", "conditions"), and what kind of word goes there ("danh từ số nhiều").
   */
  next?: string[];
  slot?: string;
}

/** Fixed phrases: what goes before (with ~ for the phrase) and after. Keys are the phrase without leading articles. */
const PHRASES: Record<string, string> = {
  'certain degree': 'to a ~', 'some degree': 'to ~', 'great degree': 'to a ~', 'large degree': 'to a ~', 'lesser degree': 'to a ~',
  'certain extent': 'to a ~', 'some extent': 'to ~', 'great extent': 'to a ~', 'large extent': 'to a ~', 'lesser extent': 'to a ~',
  'what extent': 'to ~', 'such an extent': 'to ~', 'certain way': 'in a ~', 'different way': 'in a ~', 'similar way': 'in a ~',
  'same way': 'in the ~', 'long run': 'in the ~', 'short term': 'in the ~', 'long term': 'in the ~', 'meantime': 'in the ~',
  'first place': 'in the ~', 'end': '', 'other hand': 'on the ~', 'one hand': 'on ~', 'whole': 'on the ~', 'average': 'on ~',
  'purpose': '', 'time being': 'for the ~', 'most part': 'for the ~', 'large scale': 'on a ~', 'small scale': 'on a ~',
  'global scale': 'on a ~', 'regular basis': 'on a ~', 'daily basis': 'on a ~', 'case-by-case basis': 'on a ~',
  'great deal': 'a ~ of', 'wide range': 'a ~ of', 'wide variety': 'a ~ of', 'high degree': 'a ~ of', 'large number': 'a ~ of',
  'large amount': 'a ~ of', 'vast majority': 'the ~ of', 'point of view': 'from ~', 'my point of view': 'from ~',
  'addition': 'in ~ to', 'contrast': 'in ~ to', 'spite': 'in ~ of', 'terms': 'in ~ of', 'respect': 'with ~ to', 'regard': 'with ~ to',
  'accordance': 'in ~ with', 'charge': 'in ~ of', 'favor': 'in ~ of', 'favour': 'in ~ of', 'advance': 'in ~',
  'take advantage': '~ of', 'pay attention': '~ to', 'take care': '~ of', 'take part': '~ in', 'make use': '~ of',
  'look forward': '~ to', 'get rid': '~ of', 'make sense': '~ of', 'keep track': '~ of', 'take into account': '',
};

/** Words tied to the preposition that follows them. Used when example sentences give no clear answer. */
const AFTER: Record<string, string> = Object.fromEntries(`
depend on|dependent on|independent of|rely on|reliant on|interested in|interest in|responsible for|responsibility for|afraid of
proud of|aware of|capable of|fond of|keen on|focus on|concentrate on|insist on|consist of|belong to|listen to|participate in
succeed in|refer to|reply to|respond to|react to|apologize for|apologise for|contribute to|contribution to|result in|cope with
comply with|familiar with|satisfied with|similar to|different from|good at|famous for|full of|tired of|emphasis on|impact on
influence on|access to|approach to|solution to|attitude towards|demand for|need for|reason for|respect for|lack of|knowledge of
exposure to|exposed to|resistant to|resistance to|sensitive to|prone to|vulnerable to|accustomed to|committed to|devoted to
related to|relevant to|according to|prior to|due to|equivalent to|proportional to|proportionate to|perpendicular to|parallel to
tangent to|relative to|subject to|susceptible to|superior to|inferior to|increase in|decrease in|reduction in|rise in|drop in
benefit from|suffer from|derive from|differ from|distinguish from|protect from|prevent from|recover from|arise from|consist in
believe in|invest in|specialize in|specialise in|involved in|engaged in|located in|rich in|abundant in|attached to|connected to
adapt to|adjust to|object to|amount to|lead to|addicted to|allergic to|essential for|suitable for|eligible for
qualified for|search for|wait for|account for|compensate for|prepare for|deal with|associated with|compatible with|consistent with
equipped with|filled with|identical to|opposed to|composed of|made of|ashamed of|conscious of|typical of|short of|in charge of
congratulate on|comment on|role in|based on|dependence on|reliance on|effect on`.trim().split(/[|\n]/).map(x => x.trim().split(' ')).map(([w, p]) => [w, p]));

const DETS = new Set([...ARTICLES, 'some', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'any', 'no', 'every', 'each']);

const parse = (f: string): { before: string[]; after: string } | null => {
  if (!f) return null;
  const [b, a = ''] = f.split('~').map(s => s.trim());
  return { before: b ? b.split(' ') : [], after: a };
};

const words = (phrase: string) => phrase.trim().toLowerCase().replace(/[()]/g, '').split(/\s+/).filter(Boolean);
const stripArticles = (ws: string[]) => { let i = 0; while (i < ws.length - 1 && ARTICLES.has(ws[i])) i++; return ws.slice(i); };

/** Hand-made frame for this phrase, if the list has one. */
export function listFrame(phrase: string): Frame | null {
  const ws = stripArticles(words(phrase));
  if (!ws.length) return null;
  const key = ws.join(' ');
  if (key in PHRASES) {
    const f = parse(PHRASES[key]);
    if (!f) return null;
    // "a certain degree" already has its article: "to" + "a certain degree".
    const own = ws.length < words(phrase).length;
    const before = own && f.before.length && DETS.has(f.before[f.before.length - 1]) ? f.before.slice(0, -1) : f.before;
    return { before, after: f.after, source: 'list' };
  }
  return null;
}

/** The word the preposition hangs on: the last word, skipping adverbs ("depend heavily" → "depend"). */
export function headWord(phrase: string): string {
  const ws = words(phrase);
  let k = ws.length - 1;
  while (k > 0 && /ly$/.test(ws[k]) && !PREPOSITIONS.has(ws[k])) k--;
  const w = ws[k] ?? '';
  return PREPOSITIONS.has(ws[ws.length - 1] ?? '') || SLOT.has(w) || ARTICLES.has(w) ? '' : w;
}

/**
 * A two-word "word + preposition" collocation whose preposition is rare after that word ("claim in", "claim about"):
 * probably not a real collocation. Returns the usual preposition to suggest instead, or '' when the pair is fine.
 */
export function suspectPair(phrase: string, followers: Follower[] | null): string | null {
  const ws = words(phrase);
  if (ws.length !== 2 || !PREPOSITIONS.has(ws[1]) || PREPOSITIONS.has(ws[0])) return null;
  if (VALID_PAIRS.has(ws.join(' '))) return null;
  const listed = AFTER[ws[0]];
  if (listed === ws[1]) return null;
  if (!followers?.length) return listed ? listed : null;
  if (commonPreps(followers).has(ws[1])) return null;
  return listed || usualPrep(followers) || '';
}

function afterFromList(phrase: string): Frame | null {
  const ws = words(phrase);
  // An adverb after the word keeps its preposition: "depend heavily" → "depend heavily on".
  let k = ws.length - 1;
  while (k > 0 && /ly$/.test(ws[k]) && !PREPOSITIONS.has(ws[k])) k--;
  const last = ws[k];
  if (!last || PREPOSITIONS.has(ws[ws.length - 1]) || SLOT.has(last)) return null;
  // The last word itself or its base form ("depends" → "depend").
  for (const [w, p] of Object.entries(AFTER)) {
    if (w === last || (formsOf(w).has(last) && last.startsWith(w.slice(0, -1)))) return { before: [], after: p, source: 'list' };
  }
  return null;
}

/** A tag string from the CEFR table, like "v3" or "j4n2"; verbs only when it has a v and neither noun nor adjective. */
const verbOnly = (t: Record<string, string> | null, w: string) => !!t && /v/.test(t[w] ?? '') && !/[nj]/.test(t[w] ?? '');

/**
 * Counts which preposition comes before / after the phrase in these sentences.
 * table: the CEFR part-of-speech table (optional), so that "to" before a verb is read as an infinitive, not a preposition.
 */
export function countFrame(phrase: string, sentences: string[], table: Record<string, string> | null = null): Frame | null {
  const ws = words(phrase);
  if (!ws.length) return null;
  const first = stripArticles(ws)[0];
  const last = ws[ws.length - 1];
  // A phrase that starts with a verb ("make a decision"): what stands before it is the rest of the sentence.
  const skipBefore = PREPOSITIONS.has(first) || verbOnly(table, first) || (!table && ws.length === 1);
  const skipAfter = PREPOSITIONS.has(last) || SLOT.has(last);
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  let total = 0;
  for (const s of sentences) {
    const raw = tokens(s);
    const span = findPhrase(raw, phrase);
    if (!span) continue;
    total++;
    const w = raw.map(normWord);
    const [a, b] = span;
    if (!skipBefore && a > 0 && !/[,;:.!?]$/.test(raw[a - 1])) {
      let j = a - 1;
      const det = DETS.has(w[j]) && !ARTICLES.has(ws[0]) ? w[j--] : '';
      if (j >= 0 && PREPOSITIONS.has(w[j])) {
        const key = [w[j], det].filter(Boolean).join(' ');
        before.set(key, (before.get(key) ?? 0) + 1);
      }
    }
    if (!skipAfter && b + 1 < w.length && !/[,;:.!?)"]$/.test(raw[b])) {
      const p = w[b + 1];
      if (PREPOSITIONS.has(p) && !(p === 'to' && verbOnly(table, w[b + 2] ?? ''))) after.set(p, (after.get(p) ?? 0) + 1);
    }
  }
  if (total < 3) return null;
  const best = (m: Map<string, number>, merge: boolean): [string, number] | null => {
    // "to a" and "to the" both count for "to"; the article is kept only when one of them is clearly usual.
    const byPrep = new Map<string, number>();
    for (const [k, n] of m) { const p = k.split(' ')[0]; byPrep.set(p, (byPrep.get(p) ?? 0) + n); }
    const top = [...byPrep].sort((x, y) => y[1] - x[1])[0];
    if (!top || top[1] < 3 || top[1] / total < 0.5) return null;
    if (!merge) return top;
    const det = [...m].filter(([k]) => k.split(' ')[0] === top[0]).sort((x, y) => y[1] - x[1])[0];
    return [det[1] / top[1] >= 0.7 ? det[0] : top[0], top[1]];
  };
  const bf = best(before, true);
  const af = best(after, false);
  if (!bf && !af) return null;
  return { before: bf ? bf[0].split(' ') : [], after: af ? af[0] : '', source: 'examples', hits: Math.max(bf?.[1] ?? 0, af?.[1] ?? 0), total };
}

/**
 * Collocations that stop before their noun, and the nouns that usually complete them. Keys are the phrase as saved;
 * a key also matches a longer phrase that ends with it ("under certain" matches "only under certain").
 */
const NEXT: Record<string, string> = {
  'under certain': 'circumstances conditions', 'under normal': 'conditions circumstances', 'under no': 'circumstances',
  'under these': 'conditions circumstances', 'under such': 'conditions circumstances', 'under ideal': 'conditions',
  'under extreme': 'conditions', 'under heavy': 'load', 'under high': 'pressure', 'under great': 'pressure',
  'in certain': 'cases situations', 'in some': 'cases ways', 'in most': 'cases', 'in many': 'ways cases', 'in all': 'cases',
  'in rare': 'cases', 'in extreme': 'cases', 'in such': 'cases', 'in this': 'case way', 'in that': 'case',
  'to a certain': 'degree extent', 'to a great': 'extent degree', 'to a large': 'extent degree', 'to some': 'extent degree',
  'a certain': 'degree amount', 'a high': 'degree level', 'a low': 'level', 'a wide': 'range variety', 'a great': 'deal number',
  'a large': 'number amount', 'a small': 'number amount', 'a huge': 'amount number', 'a significant': 'amount number',
  'a growing': 'number', 'a variety': 'of', 'at high': 'temperatures speed', 'at low': 'temperatures speed',
  'at room': 'temperature', 'at the same': 'time', 'at a high': 'speed level', 'at a low': 'speed level', 'at full': 'speed',
  'on a regular': 'basis', 'on a daily': 'basis', 'on a large': 'scale', 'on a small': 'scale', 'in the long': 'run term',
  'in the short': 'term', 'in the near': 'future', 'in the first': 'place', 'for the first': 'time', 'for a long': 'time',
  'in good': 'condition shape', 'in bad': 'condition shape', 'with great': 'care accuracy', 'with high': 'accuracy precision',
  'of high': 'quality', 'of great': 'importance', 'of little': 'importance use', 'by a factor': 'of',
};

const NOT_HEAD = new Set([...DETS, 'certain', 'such', 'many', 'much', 'more', 'most', 'few', 'several', 'various', 'all', 'both', 'other', 'same']);
/**
 * True when the phrase stops before the word it is about: it ends with an article or determiner ("in the"), or it is
 * only a preposition/article plus adjectives ("under certain", "a high"), with no noun or verb in it.
 * table: the CEFR part-of-speech table; without it only the article/determiner rule is used.
 */
export function isIncomplete(phrase: string, table: Record<string, string> | null = null): boolean {
  const ws = words(phrase);
  if (!ws.length) return false;
  const last = ws[ws.length - 1];
  if (DETS.has(last) || ['certain', 'such', 'several', 'various', 'no'].includes(last)) return ws.length > 1 || last !== 'no';
  if (!table) return false;
  const tag = (w: string) => table[w] ?? '';
  const adjOnly = (w: string) => /j/.test(tag(w)) && !/[nv]/.test(tag(w));
  if (!adjOnly(last) && !NOT_HEAD.has(last)) return false;
  const hasLead = ws.some(w => PREPOSITIONS.has(w) || DETS.has(w));
  const hasHead = ws.some(w => !NOT_HEAD.has(w) && !PREPOSITIONS.has(w) && /[nv]/.test(tag(w)) && !adjOnly(w));
  return hasLead && !hasHead;
}

/** Words that complete an incomplete phrase: the hand list, else the word that most often follows it in the sentences. */
export function completionOf(phrase: string, sentences: string[], table: Record<string, string> | null = null): Pick<Frame, 'next' | 'slot'> | null {
  if (!isIncomplete(phrase, table)) return null;
  const key = words(phrase).join(' ');
  const listed = Object.keys(NEXT).filter(k => key === k || key.endsWith(' ' + k)).sort((a, b) => b.length - a.length)[0];
  let next: string[] = listed ? NEXT[listed].split(' ') : [];
  if (!next.length) {
    const count = new Map<string, number>();
    let total = 0;
    for (const s of sentences) {
      const raw = tokens(s);
      const span = findPhrase(raw, phrase);
      if (!span || /[,;:.!?]$/.test(raw[span[1]])) continue;
      const w = normWord(raw[span[1] + 1] ?? '');
      if (!w || DETS.has(w) || PREPOSITIONS.has(w)) continue;
      total++;
      count.set(w, (count.get(w) ?? 0) + 1);
    }
    next = [...count].sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 2 && n / total >= 0.25).slice(0, 2).map(([w]) => w);
  }
  const plural = next.length > 0 && next.every(w => /[^s]s$/.test(w) && w !== 'basis');
  const last = words(phrase).at(-1)!;
  const many = ['certain', 'several', 'various', 'many', 'few', 'these', 'those', 'some', 'most', 'all'].includes(last) && !/^(to|a)\b/.test(key);
  return { next, slot: plural || (!next.length && many) ? 'danh từ số nhiều' : 'danh từ' };
}

/** The frame to show for a collocation, or null when nothing is clear. */
export function frameOf(phrase: string, sentences: string[], table: Record<string, string> | null = null, followers: Follower[] | null = null): Frame | null {
  let base = baseFrame(phrase, sentences, table);
  // Any other word: the preposition that follows it in Google Books, when one clearly does.
  if (followers?.length && !base?.after && !(base?.source === 'list' && phraseListed(phrase))) {
    const head = headWord(phrase);
    const tag = table?.[head] ?? '';
    // "to" after a verb or adjective is mostly an infinitive ("decide to", "able to"); keep it for nouns only.
    const p = head && !isIncomplete(phrase, table) ? usualPrep(followers, !/[vj]/.test(tag) || /n/.test(tag)) : '';
    if (p) base = { ...(base ?? { before: [] }), after: p, source: base?.source ?? 'ngrams' };
  }
  const c = completionOf(phrase, sentences, table);
  if (!c) return base;
  return { ...(base ?? { before: [], after: '', source: c.next?.length ? 'list' : 'examples' }), ...c };
}

function baseFrame(phrase: string, sentences: string[], table: Record<string, string> | null): Frame | null {
  const ws = words(phrase);
  if (!ws.length || ws.length > 6) return null;
  const key = stripArticles(ws).join(' ');
  if (key in PHRASES) return listFrame(phrase);
  const counted = countFrame(phrase, sentences, table);
  if (counted) {
    // The word list fills in the side the sentences said nothing about.
    if (!counted.after) { const l = afterFromList(phrase); if (l) return { ...counted, after: l.after }; }
    return counted;
  }
  return afterFromList(phrase);
}

const phraseListed = (phrase: string) => stripArticles(words(phrase)).join(' ') in PHRASES;

/** The whole frame as text: "to a certain degree", "depend on". */
export function framedText(phrase: string, f: Frame | null): string {
  if (!f) return phrase.trim();
  return [...f.before, phrase.trim(), f.next?.[0] ?? '', f.after].filter(Boolean).join(' ');
}

/** Quick filter for the corpus: sentences that contain some form of the longest real word of the phrase. */
export function candidates<T extends { low: string; en: string }>(list: T[], phrase: string, max = 400): string[] {
  const ws = words(phrase).filter(w => !ARTICLES.has(w) && !SLOT.has(w));
  if (!ws.length) return [];
  const key = [...ws].sort((x, y) => y.length - x.length)[0];
  const forms = [...formsOf(key)];
  const out: string[] = [];
  for (const x of list) {
    if (forms.some(f => x.low.includes(f))) { out.push(x.en); if (out.length >= max) break; }
  }
  return out;
}

/**
 * Collocations whose meaning is probably copied rather than their own: the same Vietnamese meaning on two or more
 * collocations of the word ("lay claim", "claim on", "claim in" all "yêu cầu bồi thường"), or a multi-word
 * collocation that just repeats the word's meaning.
 */
export function doubtfulMeanings(word: { meaning: string; collocations: { phrase: string; meaning: string }[] }): Set<string> {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const count = new Map<string, number>();
  for (const c of word.collocations) if (c.phrase.trim() && c.meaning.trim()) count.set(norm(c.meaning), (count.get(norm(c.meaning)) ?? 0) + 1);
  const out = new Set<string>();
  for (const c of word.collocations) {
    const m = norm(c.meaning);
    if (!m) continue;
    if ((count.get(m) ?? 0) >= 2 || (words(c.phrase).length >= 2 && m === norm(word.meaning))) out.add(c.phrase.trim());
  }
  return out;
}
