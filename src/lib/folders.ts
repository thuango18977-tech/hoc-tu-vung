import { db } from './db';
import type { Folder } from './types';
import { recordFolderDeletion } from './sync';

function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) throw new Error('Tên thư mục không được để trống');
  return n;
}

async function assertUnique(name: string, exceptId?: number) {
  const all = await db.folders.toArray();
  if (all.some(f => f.id !== exceptId && f.name.toLowerCase() === name.toLowerCase())) throw new Error(`Đã có thư mục "${name}"`);
}

export async function createFolder(name: string, now = Date.now()): Promise<number> {
  const n = cleanName(name);
  return db.transaction('rw', db.folders, async () => {
    await assertUnique(n);
    return db.folders.add({ name: n, createdAt: now });
  });
}

/**
 * Renames a folder. Other devices match folders by name, so for sync this is "old name deleted,
 * new name created now", and the folder's words are touched so their newer copies carry the new name.
 */
export async function renameFolder(id: number, name: string, now = Date.now()): Promise<void> {
  const n = cleanName(name);
  await db.transaction('rw', db.folders, db.words, db.meta, async () => {
    await assertUnique(n, id);
    const f = await db.folders.get(id);
    if (!f || f.name === n) return;
    if (f.name.toLowerCase() !== n.toLowerCase()) await recordFolderDeletion(f.name, now);
    await db.folders.update(id, { name: n, createdAt: now });
    await db.words.where('folderIds').equals(id).modify(w => { w.updatedAt = now; });
  });
}

/** Deletes the folder only; its words stay in their decks. */
export async function deleteFolder(id: number): Promise<void> {
  await db.transaction('rw', db.folders, db.words, db.meta, async () => {
    const f = await db.folders.get(id);
    if (f) await recordFolderDeletion(f.name);
    await db.words.where('folderIds').equals(id).modify(w => { w.folderIds = (w.folderIds ?? []).filter(x => x !== id); });
    await db.folders.delete(id);
  });
}

export async function addToFolder(folderId: number, wordIds: number[]): Promise<void> {
  await db.words.where('id').anyOf(wordIds).modify(w => {
    const ids = w.folderIds ?? [];
    if (!ids.includes(folderId)) w.folderIds = [...ids, folderId];
  });
}

export async function removeFromFolder(folderId: number, wordIds: number[]): Promise<void> {
  await db.words.where('id').anyOf(wordIds).modify(w => { w.folderIds = (w.folderIds ?? []).filter(x => x !== folderId); });
}

/** Finds folders by name (case-insensitive), creating the missing ones. Call inside a transaction that includes db.folders. */
export async function folderIdsByName(names: string[], now = Date.now()): Promise<number[]> {
  const all: Folder[] = await db.folders.toArray();
  const out: number[] = [];
  for (const raw of names) {
    const n = raw.trim().replace(/\s+/g, ' ');
    if (!n) continue;
    let f = all.find(x => x.name.toLowerCase() === n.toLowerCase());
    if (!f) { f = { id: await db.folders.add({ name: n, createdAt: now }), name: n, createdAt: now }; all.push(f); }
    if (!out.includes(f.id!)) out.push(f.id!);
  }
  return out;
}

export const VOCAB1_NAME = 'Vocabulary 1';
const VOCAB1_DONE = 'migration:vocabulary-1';

/**
 * One-time move: puts every word that already exists in the Bộ từ decks into a "Vocabulary 1" folder.
 * Words keep their decks; nothing is deleted. Waits until there is at least one word, then never runs again.
 * Skipped when a "Vocabulary 1" folder already exists (it arrived from another device that already ran the move).
 * Returns the folder id when it ran, null otherwise.
 */
export async function migrateVocabulary1(now = Date.now()): Promise<number | null> {
  return db.transaction('rw', db.meta, db.folders, db.words, async () => {
    if (await db.meta.get(VOCAB1_DONE)) return null;
    if (!(await db.words.count())) return null;
    // The folder came from another device through sync or a backup: the move already ran there.
    // Running it again would also pull words the user had filed elsewhere into Vocabulary 1.
    const existing = (await db.folders.toArray()).some(f => f.name.toLowerCase() === VOCAB1_NAME.toLowerCase());
    if (existing) { await db.meta.put({ key: VOCAB1_DONE, value: now }); return null; }
    const [id] = await folderIdsByName([VOCAB1_NAME], now);
    await db.words.toCollection().modify(w => {
      const ids = w.folderIds ?? [];
      if (!ids.includes(id)) w.folderIds = [...ids, id];
    });
    await db.meta.put({ key: VOCAB1_DONE, value: now });
    return id;
  });
}

/** How folder lists are ordered: by name, by the number in the name, or by when the folder was added. */
export type FolderSort = 'name-asc' | 'name-desc' | 'num-asc' | 'num-desc' | 'new-first' | 'old-first';
export const FOLDER_SORTS: { value: FolderSort; label: string }[] = [
  { value: 'name-asc', label: 'Tên A → Z' },
  { value: 'name-desc', label: 'Tên Z → A' },
  { value: 'num-asc', label: 'Số thứ tự bé → lớn' },
  { value: 'num-desc', label: 'Số thứ tự lớn → bé' },
  { value: 'new-first', label: 'Mới thêm nhất trước' },
  { value: 'old-first', label: 'Thêm sớm nhất trước' },
];
const SORT_KEY = 'folder-sort';
const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });

export function getFolderSort(): FolderSort {
  try {
    const v = localStorage.getItem(SORT_KEY);
    if (FOLDER_SORTS.some(s => s.value === v)) return v as FolderSort;
  } catch { /* no storage */ }
  return 'name-asc';
}
export function setFolderSort(mode: FolderSort): void {
  try { localStorage.setItem(SORT_KEY, mode); } catch { /* no storage */ }
}

/** The last whole number in a folder's name ("Vocabulary 12" → 12), or null. */
export function folderNumber(name: string): number | null {
  const m = name.match(/(\d+)(?!.*\d)/);
  return m ? Number(m[1]) : null;
}

/**
 * Sorts folders. Names compare naturally ("Vocabulary 2" before "Vocabulary 10").
 * Number order puts folders with no number in the name last, A → Z.
 * Added order uses the id: it grows as folders are created and, unlike createdAt, does not change on rename.
 */
export function sortFolders<T extends Pick<Folder, 'id' | 'name'>>(list: T[], mode: FolderSort): T[] {
  const byName = (a: T, b: T) => collator.compare(a.name, b.name) || (a.id ?? 0) - (b.id ?? 0);
  const cmp: Record<FolderSort, (a: T, b: T) => number> = {
    'name-asc': byName,
    'name-desc': (a, b) => byName(b, a),
    'num-asc': (a, b) => byNumber(a, b, 1) || byName(a, b),
    'num-desc': (a, b) => byNumber(a, b, -1) || byName(a, b),
    'new-first': (a, b) => (b.id ?? 0) - (a.id ?? 0),
    'old-first': (a, b) => (a.id ?? 0) - (b.id ?? 0),
  };
  return [...list].sort(cmp[mode]);
}
function byNumber(a: { name: string }, b: { name: string }, dir: 1 | -1): number {
  const x = folderNumber(a.name), y = folderNumber(b.name);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return (x - y) * dir;
}

/** All folders in the order the user picked on the Thư mục page. */
export async function listFolders(mode: FolderSort = getFolderSort()): Promise<Folder[]> {
  return sortFolders(await db.folders.toArray(), mode);
}
