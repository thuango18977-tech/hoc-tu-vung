/**
 * Groups collocation suggestions by pattern, each with what the pattern means:
 * "GET + ADJ — trở nên: get better, get ready", "ADJ + LOAD — tải trọng như thế nào: heavy load, full load".
 *
 * Hand-made patterns (src/data/patterns.ts) come first for words whose meaning changes with the pattern.
 * For every other word the patterns are built from the Datamuse suggestions: the slot is the side of the other
 * word and its part of speech, and the meaning comes from a template on the word's own part of speech and meaning.
 */
import { PATTERN_SOURCE } from '../data/patterns';
import type { Suggestion } from './suggest';

/** Words that name a place on their own, so "get home", "go abroad" form the PLACE pattern. */
export const PLACES = new Set('home abroad outside inside downstairs upstairs overseas indoors outdoors downtown'.split(/\s+/));
/** Places that need "to" after a verb of movement: "get to school", never "get school". */
export const TO_PLACES = new Set('school work office class church bed hospital university college town'.split(/\s+/));

export interface PatternItem { phrase: string; score: number; vi?: string }
export interface PatternGroup {
  /** "GET + ADJ" */
  label: string;
  /** What the pattern means in Vietnamese: "trở nên". */
  meaning: string;
  /** Hand-made or built from the suggestions. */
  source: 'list' | 'auto';
  items: PatternItem[];
}

interface Hand { label: string; slot: string; meaning: string; items: PatternItem[] }

function parseSource(line: string): Hand {
  const [label, slot, meaning, list = ''] = line.split('|').map(s => s.trim());
  const items = list.split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const [phrase, vi = ''] = s.split('=').map(x => x.trim());
    return { phrase, score: Infinity, vi };
  });
  return { label, slot, meaning, items };
}

const HAND: Record<string, Hand[]> = Object.fromEntries(Object.entries(PATTERN_SOURCE).map(([w, lines]) => [w, lines.map(parseSource)]));

/** Hand-made patterns for a word (by its lower-case form), or none. */
export function handPatterns(term: string): Hand[] {
  return HAND[term.trim().toLowerCase()] ?? [];
}

const SLOT_NAME: Record<string, string> = { adj: 'ADJ', n: 'N', v: 'V', adv: 'ADV', place: 'PLACE', ving: 'V-ING', ved: 'V3', prep: 'PREP' };

/** The slot of a suggestion: side of the other word + what kind of word it is ("after-adj", "before-prep"). */
export function slotOf(s: Suggestion, verb: boolean): string {
  const side = s.side ?? (s.phrase.toLowerCase().startsWith((s.other ?? '') + ' ') ? 'before' : 'after');
  const w = (s.other ?? '').toLowerCase();
  const tags = s.tags ?? [];
  if (side === 'before' && ['under', 'within', 'beyond', 'without'].includes(w)) return 'before-prep';
  if (side === 'after' && PLACES.has(w)) return 'after-place';
  if (verb && side === 'after' && tags.includes('v') && /..ing$/.test(w)) return 'after-ving';
  if (verb && side === 'after' && tags.includes('v') && /..ed$/.test(w)) return 'after-ved';
  const pos = tags.find(t => ['adj', 'n', 'v', 'adv'].includes(t)) ?? 'n';
  return `${side}-${pos}`;
}

/** "tải trọng, gánh nặng" → "tải trọng": the first, short part of a meaning. */
function shortMeaning(m: string, term: string): string {
  const first = m.split(/[,;/(]/)[0].trim();
  return first && first.length <= 30 ? first : term;
}

/** What a pattern means, from the word's part of speech ('n' | 'v' | 'j' | other) and meaning. */
export function autoMeaning(slot: string, pos: string, m: string): string {
  const v: Record<string, Record<string, string>> = {
    n: {
      'before-adj': `${m} như thế nào (tính chất, mức độ)`,
      'before-n': `loại ${m}, ${m} của / về cái gì`,
      'before-v': `làm gì với ${m}`,
      'before-adv': `${m} như thế nào`,
      'before-prep': `trong tình trạng, hoàn cảnh ${m}`,
      'after-n': `cái gì của / liên quan đến ${m}`,
      'after-adj': `${m} ở trạng thái nào`,
      'after-v': `${m} làm gì (${m} là chủ ngữ)`,
      'after-place': `${m} ở đâu`,
    },
    v: {
      'after-n': `${m} cái gì (tân ngữ)`,
      'after-adj': `${m} + trạng thái: trở nên / ở trạng thái nào`,
      'after-place': `${m} đến / ở đâu`,
      'after-ving': `${m} + hoạt động (làm gì)`,
      'after-ved': `${m} + trạng thái bị động (bị / được)`,
      'after-adv': `${m} như thế nào`,
      'after-v': `${m} rồi làm gì`,
      'before-n': `ai / cái gì ${m} (chủ ngữ)`,
      'before-adv': `${m} như thế nào (mức độ, cách thức)`,
      'before-adj': `${m} như thế nào (mức độ, cách thức)`,
      'before-v': `làm gì để ${m}`,
      'before-prep': `${m} trong hoàn cảnh nào`,
    },
    j: {
      'after-n': `cái gì ${m} (tính từ đứng trước danh từ)`,
      'before-adv': `${m} đến mức nào (mức độ)`,
      'before-adj': `${m} đến mức nào (mức độ)`,
      'before-v': `trở nên / vẫn ${m}`,
      'before-n': `${m} về mặt nào`,
      'after-adj': `${m} và có tính chất gì nữa`,
      'after-v': `${m} để làm gì`,
      'before-prep': `${m} trong hoàn cảnh nào`,
    },
  };
  return v[pos]?.[slot] ?? v.n[slot] ?? 'cụm hay gặp';
}

const labelOf = (slot: string, term: string) => {
  const [side, kind] = slot.split('-');
  const name = SLOT_NAME[kind] ?? kind.toUpperCase();
  const t = term.trim().toUpperCase();
  return side === 'before' ? `${name} + ${t}` : `${t} + ${name}`;
};

/**
 * Groups the suggestions for `term` into patterns.
 * `pos`: the word's part of speech as a CEFR table letter ('n', 'v', 'j'...); `meaning`: its Vietnamese meaning.
 */
export function groupPatterns(term: string, suggestions: Suggestion[], pos = '', meaning = ''): PatternGroup[] {
  const hand = handPatterns(term);
  const verb = pos === 'v' || hand.length > 0;
  const m = shortMeaning(meaning, term.trim());
  const groups: PatternGroup[] = hand.map(h => ({ label: h.label.replace(/~/g, term.trim().toUpperCase()), meaning: h.meaning, source: 'list', items: [...h.items] }));
  const seen = new Set(groups.flatMap(g => g.items.map(i => i.phrase.toLowerCase())));
  const auto = new Map<string, PatternGroup>();
  for (let s of suggestions) {
    const k = s.phrase.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    let slot = slotOf(s, verb);
    // A verb of movement (it has a hand-made PLACE pattern) + a place noun: "get school" → "get to school".
    if (s.side === 'after' && s.other && TO_PLACES.has(s.other) && hand.some(h => h.slot === 'after-place')) {
      const phrase = `${term.trim()} to ${s.other}`;
      if (seen.has(phrase.toLowerCase())) continue;
      seen.add(phrase.toLowerCase());
      s = { ...s, phrase }; slot = 'after-place';
    }
    const owner = hand.findIndex(h => h.slot === slot);
    if (owner >= 0) { groups[owner].items.push({ phrase: s.phrase, score: s.score }); continue; }
    if (!auto.has(slot)) auto.set(slot, { label: labelOf(slot, term), meaning: autoMeaning(slot, pos, m), source: 'auto', items: [] });
    auto.get(slot)!.items.push({ phrase: s.phrase, score: s.score });
  }
  const total = (g: PatternGroup) => g.items.reduce((a, i) => a + (Number.isFinite(i.score) ? i.score : 0), 0);
  return [...groups, ...[...auto.values()].sort((a, b) => total(b) - total(a))].filter(g => g.items.length);
}
