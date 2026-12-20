import { db } from './db';
import { parseQuestion, sheetsOf, type Lesson } from './tenses';

/**
 * A private pack of grammar lessons (format "grammar-pack-v1"), e.g. the user's own book typed out.
 * It is imported on the Nhập page and kept only in this browser (IndexedDB, meta key "grammar-pack"),
 * never in the app's public code. Its lessons replace bundled lessons with the same id and add new ones.
 */
export const PACK_FORMAT = 'grammar-pack-v1';
export const PACK_KEY = 'grammar-pack';
export interface GrammarPack { format: typeof PACK_FORMAT; title: string; lessons: Lesson[]; importedAt?: number }

export function isGrammarPack(j: unknown): boolean {
  return !!j && typeof j === 'object' && (j as { format?: unknown }).format === PACK_FORMAT;
}

/** Checks a pack: every lesson has an id, a name and lists, and every question can be read. */
export function parsePack(text: string): GrammarPack {
  let j: GrammarPack;
  try { j = JSON.parse(text); } catch { throw new Error('File không phải JSON hợp lệ.'); }
  if (!isGrammarPack(j)) throw new Error(`File không phải gói bài ngữ pháp (cần "format": "${PACK_FORMAT}").`);
  if (!Array.isArray(j.lessons) || !j.lessons.length) throw new Error('Gói không có bài học nào.');
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const l of j.lessons) {
    const name = l?.name ?? l?.id ?? '?';
    if (!l || typeof l.id !== 'string' || typeof l.name !== 'string') { problems.push(`Bài "${name}" thiếu id hoặc tên.`); continue; }
    if (ids.has(l.id)) problems.push(`Trùng id bài "${l.id}".`);
    ids.add(l.id);
    for (const k of ['theory', 'exercises', 'reading', 'writing'] as const) if (!Array.isArray(l[k])) problems.push(`Bài "${name}" thiếu "${k}".`);
    if (problems.length) continue;
    for (const { key, sheet } of sheetsOf(l)) {
      if (!Array.isArray(sheet.questions)) { problems.push(`Bài "${name}", phần ${key}: thiếu câu hỏi.`); continue; }
      if (sheet.table !== undefined && !(Array.isArray(sheet.table) && sheet.table.every(r => typeof r === 'string' && r.trim().startsWith('|'))))
        problems.push(`Bài "${name}", phần ${key}: bảng phải là các dòng "| ô | ô |".`);
      for (const q of sheet.questions) {
        try { parseQuestion(q); } catch (e) { problems.push(`Bài "${name}", phần ${key}: ${(e as Error).message}`); }
      }
    }
  }
  if (problems.length) throw new Error(`Gói có ${problems.length} lỗi:\n` + problems.slice(0, 8).join('\n'));
  return { format: PACK_FORMAT, title: typeof j.title === 'string' ? j.title : 'Bài ngữ pháp', lessons: j.lessons };
}

export async function savePack(p: GrammarPack): Promise<void> {
  await db.meta.put({ key: PACK_KEY, value: { ...p, importedAt: Date.now() } });
}
export async function loadPack(): Promise<GrammarPack | null> {
  return ((await db.meta.get(PACK_KEY))?.value as GrammarPack | undefined) ?? null;
}
export async function removePack(): Promise<void> { await db.meta.delete(PACK_KEY); }

/** Bundled lessons with the pack's lessons put in their place (same id) or added; "Từ loại" first, then the tenses. */
export function mergeLessons(bundled: Lesson[], pack: GrammarPack | null): Lesson[] {
  const byId = new Map(bundled.map(l => [l.id, l] as const));
  for (const l of pack?.lessons ?? []) byId.set(l.id, l);
  const order = [...bundled.map(l => l.id), ...(pack?.lessons ?? []).map(l => l.id).filter(id => !bundled.some(b => b.id === id))];
  const all = order.map(id => byId.get(id)!);
  return [...all.filter(l => l.group === 'parts'), ...all.filter(l => l.group !== 'parts')];
}
