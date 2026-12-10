import { db } from './db';
import type { ReviewLog, Word } from './types';

/**
 * "Từ hay sai": words the user keeps getting wrong.
 * A word's count = misses in practice (Word.missCount: quiz/typing, dictation, speaking, reading, dialogue)
 * + "Quên" (grade 1) in SRS reviews, both counted since the user last marked it as remembered (missResetAt).
 */
export interface Mistake { word: Word; misses: number; forgets: number; total: number; lastAt: number }

export function rankMistakes(words: Word[], reviews: ReviewLog[]): Mistake[] {
  const byId = new Map(words.map(w => [w.id!, w]));
  const forgets = new Map<number, { n: number; last: number }>();
  for (const r of reviews) {
    if (r.grade !== 1) continue;
    const w = byId.get(r.wordId);
    if (!w || r.at <= (w.missResetAt ?? 0)) continue;
    const f = forgets.get(r.wordId) ?? { n: 0, last: 0 };
    forgets.set(r.wordId, { n: f.n + 1, last: Math.max(f.last, r.at) });
  }
  const out: Mistake[] = [];
  for (const w of words) {
    const misses = w.missCount ?? 0;
    const f = forgets.get(w.id!);
    const total = misses + (f?.n ?? 0);
    if (total > 0) out.push({ word: w, misses, forgets: f?.n ?? 0, total, lastAt: Math.max(w.lastMissAt ?? 0, f?.last ?? 0) });
  }
  return out.sort((a, b) => b.total - a.total || b.lastAt - a.lastAt);
}

export async function loadMistakes(folderId?: number): Promise<Mistake[]> {
  const [words, reviews] = await Promise.all([db.words.toArray(), db.reviews.filter(r => r.grade === 1).toArray()]);
  const pool = folderId === undefined ? words : words.filter(w => w.folderIds?.includes(folderId));
  return rankMistakes(pool, reviews);
}

/** "Đã nhớ": takes the words off the list; later misses count again from zero. */
export async function clearMistakes(ids: number[], now = Date.now()): Promise<void> {
  await db.words.where('id').anyOf(ids).modify(w => { w.missCount = 0; w.missResetAt = now; });
}
