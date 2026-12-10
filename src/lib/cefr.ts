import { db } from './db';
import type { CefrLevel, Word } from './types';

/**
 * CEFR level lookup from bundled data (works offline).
 * Data: CEFR-J Vocabulary Profile 1.5 (A1–B2, Tono Laboratory, TUFS) and
 * Octanove Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0), via
 * https://github.com/openlanguageprofiles/olp-en-cefrj — see src/data/CEFR-SOURCES.md.
 */
export const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function isLevel(v: unknown): v is CefrLevel {
  return typeof v === 'string' && (LEVELS as string[]).includes(v);
}

/** Table entries look like "n3v4": part-of-speech letter + level number (1 = A1 … 6 = C2). */
export type CefrTable = Record<string, string>;

let table: Promise<CefrTable> | null = null;
/** Loads the bundled table once; it is a separate chunk so the first page stays light. */
export function loadCefr(): Promise<CefrTable> {
  return (table ??= import('../data/cefr-words.json').then(m => m.default as CefrTable));
}

const POS_CODE: [RegExp, string][] = [
  [/^(n|noun|nouns|danh từ|dt)$/, 'n'],
  [/^(v|vt|vi|verb|phrasal verb|động từ|đt)$/, 'v'],
  [/^(adj|a|adjective|tính từ|tt)$/, 'j'],
  [/^(adv|adverb|trạng từ|phó từ)$/, 'r'],
  [/^(prep|preposition|giới từ)$/, 'p'],
  [/^(conj|conjunction|liên từ)$/, 'c'],
  [/^(det|determiner|từ hạn định)$/, 'd'],
  [/^(pron|pronoun|đại từ)$/, 'o'],
];

/** Maps the free-text part of speech of a word ("n", "noun", "danh từ", "(v)", "n, v") to a table letter. */
export function posCode(pos?: string): string | undefined {
  for (const part of (pos ?? '').toLowerCase().replace(/[().]/g, ' ').split(/[,;/&]+/)) {
    const p = part.trim().replace(/\s+/g, ' ');
    const hit = POS_CODE.find(([re]) => re.test(p));
    if (hit) return hit[1];
  }
  return undefined;
}

function entryLevel(entry: string, pos?: string): number {
  const pairs = [...entry.matchAll(/([a-z])(\d)/g)].map(m => [m[1], Number(m[2])] as const);
  const exact = pos ? pairs.filter(([p]) => p === pos) : [];
  return Math.min(...(exact.length ? exact : pairs).map(([, l]) => l));
}

/** Simple base-form guesses for inflected words: studies → study, stopped → stop, making → make. */
function baseForms(key: string): string[] {
  const out: string[] = [];
  const add = (s: string) => { if (s.length > 1 && !out.includes(s)) out.push(s); };
  if (key.endsWith('ies')) add(key.slice(0, -3) + 'y');
  if (key.endsWith('es')) add(key.slice(0, -2));
  if (key.endsWith('s') && !key.endsWith('ss')) add(key.slice(0, -1));
  if (key.endsWith('ied')) add(key.slice(0, -3) + 'y');
  if (key.endsWith('ed')) { add(key.slice(0, -2)); add(key.slice(0, -1)); if (/(.)\1ed$/.test(key)) add(key.slice(0, -3)); }
  if (key.endsWith('ing')) { add(key.slice(0, -3)); add(key.slice(0, -3) + 'e'); if (/(.)\1ing$/.test(key)) add(key.slice(0, -4)); }
  return out;
}

/** Level of a term from the table, or null when the word is not in the lists. */
export function lookupLevel(t: CefrTable, term: string, pos?: string): CefrLevel | null {
  let key = term.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');
  if (!key) return null;
  if (key.startsWith('to ') && !t[key]) key = key.slice(3);
  const code = posCode(pos);
  const own = Object.prototype.hasOwnProperty.call(t, key) ? t[key] : undefined;
  if (own) return LEVELS[entryLevel(own, code) - 1];
  for (const base of baseForms(key)) {
    const e = Object.prototype.hasOwnProperty.call(t, base) ? t[base] : undefined;
    if (e) return LEVELS[entryLevel(e, code) - 1];
  }
  return null;
}

export async function levelFor(term: string, pos?: string): Promise<CefrLevel | null> {
  return lookupLevel(await loadCefr(), term, pos);
}

/** Fields to store on a word whose level is chosen automatically. */
export async function autoLevel(w: Pick<Word, 'term' | 'pos'>): Promise<Pick<Word, 'level' | 'levelManual'>> {
  return { level: await levelFor(w.term, w.pos), levelManual: false };
}

/**
 * Gives every word that has not been looked up yet (level undefined) its level from the table.
 * Words the user set by hand are never touched. Returns how many words were updated.
 */
export async function fillMissingLevels(): Promise<number> {
  const todo = await db.words.filter(w => w.level === undefined).toArray();
  if (!todo.length) return 0;
  const t = await loadCefr();
  await db.transaction('rw', db.words, async () => {
    for (const w of todo) {
      const cur = await db.words.get(w.id!);
      if (cur && cur.level === undefined) await db.words.update(w.id!, { level: lookupLevel(t, cur.term, cur.pos), levelManual: false });
    }
  });
  return todo.length;
}
