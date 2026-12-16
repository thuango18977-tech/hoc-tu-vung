import { db, DEVICE_SETTINGS, SETTINGS_AT_KEY } from './db';
import { TODAY_PICKS_KEY, type StoredPicks } from './todaypicks';
import { deviceId } from './device';
import type { Attempt, DayCounts, Deck, Folder, ReviewLog, Settings, StudyDay, Word } from './types';

/**
 * Merging data from another device (via a file or a GitHub Gist).
 *
 * Ids are local to each device, so records are matched by stable keys instead:
 * decks and folders by name, words by deck name + term, history by word + time.
 * For a word in both places the copy with the later updatedAt wins. Deletions travel as tombstones.
 */

export const SYNC_FORMAT = 'vocab-backup-v1';
const TOMB_KEY = 'sync:tombstones';

export interface Tombstone { kind: 'word' | 'folder'; key: string; at: number }

export interface SyncData {
  format: string;
  exportedAt: number;
  tables: {
    decks?: Deck[]; words?: Word[]; attempts?: Attempt[]; reviews?: ReviewLog[];
    studyDays?: StudyDay[]; folders?: Folder[]; meta?: { key: string; value: unknown }[];
  };
}

interface SyncedPicks { day: string; keys: string[]; at: number }

export interface MergeResult { added: number; updated: number; deleted: number; history: number; settings?: boolean }

export const wordKey = (deckName: string, termKey: string) => `${deckName.trim().toLowerCase()}|${termKey}`;
const folderKey = (name: string) => name.trim().toLowerCase();

async function getTombstones(): Promise<Tombstone[]> {
  return ((await db.meta.get(TOMB_KEY))?.value as Tombstone[] | undefined) ?? [];
}

/** Remembers that a word or folder was deleted here, so syncing removes it on other devices too. */
export async function recordDeletion(kind: Tombstone['kind'], key: string, at = Date.now()): Promise<void> {
  const list = await getTombstones();
  list.push({ kind, key, at });
  await db.meta.put({ key: TOMB_KEY, value: list });
}

export async function recordWordDeletion(word: Word): Promise<void> {
  const deck = await db.decks.get(word.deckId);
  await recordDeletion('word', wordKey(deck?.name ?? '', word.termKey));
}
export async function recordFolderDeletion(name: string, at = Date.now()): Promise<void> {
  await recordDeletion('folder', folderKey(name), at);
}

const ZERO: DayCounts = { seconds: 0, reviews: 0, newWords: 0, attempts: 0 };
const FIELDS = ['seconds', 'reviews', 'newWords', 'attempts'] as const;

/** Study days with each device's share filled in (rows from before syncing belong to this device). */
function withDevices(days: StudyDay[], me: string): StudyDay[] {
  return days.map(d => d.byDevice ? d : { ...d, byDevice: { [me]: { seconds: d.seconds, reviews: d.reviews, newWords: d.newWords, attempts: d.attempts } } });
}

/** Everything another device needs to merge, without settings or other per-device notes. */
export async function exportSyncData(): Promise<SyncData> {
  const me = deviceId();
  const [decks, words, attempts, reviews, studyDays, folders, tomb] = await Promise.all([
    db.decks.toArray(), db.words.toArray(), db.attempts.toArray(), db.reviews.toArray(),
    db.studyDays.toArray(), db.folders.toArray(), getTombstones(),
  ]);
  const meta: { key: string; value: unknown }[] = [{ key: TOMB_KEY, value: tomb }];
  // Study settings, without the ones that belong to this device.
  const settings = (await db.meta.get('settings'))?.value as Partial<Settings> | undefined;
  const settingsAt = (await db.meta.get(SETTINGS_AT_KEY))?.value as number | undefined;
  if (settings && settingsAt) {
    const shared: Record<string, unknown> = { ...settings };
    for (const k of DEVICE_SETTINGS) delete shared[k];
    meta.push({ key: 'settings', value: shared }, { key: SETTINGS_AT_KEY, value: settingsAt });
  }
  // Today's picked words, by deck + term (ids differ between devices).
  const picks = (await db.meta.get(TODAY_PICKS_KEY))?.value as StoredPicks | undefined;
  if (picks?.at) {
    const deckName = new Map(decks.map(d => [d.id!, d.name]));
    const byId = new Map(words.map(w => [w.id!, w]));
    const keys = picks.ids.map(id => byId.get(id)).filter((w): w is Word => !!w).map(w => wordKey(deckName.get(w.deckId) ?? '', w.termKey));
    meta.push({ key: TODAY_PICKS_KEY, value: { day: picks.day, keys, at: picks.at } satisfies SyncedPicks });
  }
  return {
    format: SYNC_FORMAT, exportedAt: Date.now(),
    tables: { decks, words, attempts, reviews, studyDays: withDevices(studyDays, me), folders, meta },
  };
}

export function parseSyncData(json: string): SyncData {
  let data: any;
  try { data = JSON.parse(json); } catch { throw new Error('File không đọc được'); }
  if (data?.format !== SYNC_FORMAT || typeof data.tables !== 'object' || data.tables === null) throw new Error('Không phải file dữ liệu của ứng dụng');
  for (const [t, v] of Object.entries(data.tables)) if (v !== undefined && !Array.isArray(v)) throw new Error(`Bảng ${t} trong file bị hỏng`);
  return data as SyncData;
}

/** Merges another device's data into this one. Nothing local is lost except what the other side deleted later. */
export async function mergeData(remote: SyncData): Promise<MergeResult> {
  const r = remote.tables;
  const res: MergeResult = { added: 0, updated: 0, deleted: 0, history: 0 };
  const me = deviceId();
  await db.transaction('rw', [db.decks, db.words, db.attempts, db.reviews, db.studyDays, db.folders, db.meta], async () => {
    // Tombstones: union of both sides, newest per key.
    const remoteTomb = ((r.meta ?? []).find(m => m.key === TOMB_KEY)?.value as Tombstone[] | undefined) ?? [];
    const tombMap = new Map<string, Tombstone>();
    for (const t of [...(await getTombstones()), ...remoteTomb]) {
      const k = `${t.kind}:${t.key}`;
      if (!tombMap.has(k) || tombMap.get(k)!.at < t.at) tombMap.set(k, t);
    }
    const tombAt = (kind: Tombstone['kind'], key: string) => tombMap.get(`${kind}:${key}`)?.at;

    // Decks by name.
    const localDecks = await db.decks.toArray();
    const deckByName = new Map(localDecks.map(d => [d.name.trim().toLowerCase(), d]));
    const deckIdMap = new Map<number, number>();
    const remoteDeckName = new Map<number, string>();
    for (const d of r.decks ?? []) {
      remoteDeckName.set(d.id!, d.name);
      let local = deckByName.get(d.name.trim().toLowerCase());
      if (!local) {
        const id = await db.decks.add({ name: d.name, createdAt: d.createdAt });
        local = { id, name: d.name, createdAt: d.createdAt };
        deckByName.set(d.name.trim().toLowerCase(), local);
      }
      deckIdMap.set(d.id!, local.id!);
    }

    // Folders by name; a folder deleted after it was made stays deleted.
    const folderByName = new Map((await db.folders.toArray()).map(f => [folderKey(f.name), f]));
    const folderIdMap = new Map<number, number>();
    for (const f of r.folders ?? []) {
      const k = folderKey(f.name);
      const del = tombAt('folder', k);
      if (del !== undefined && del >= f.createdAt) continue;
      let local = folderByName.get(k);
      if (!local) {
        const id = await db.folders.add({ name: f.name, createdAt: f.createdAt });
        local = { id, name: f.name, createdAt: f.createdAt };
        folderByName.set(k, local);
      }
      folderIdMap.set(f.id!, local.id!);
    }
    const goneFolders = new Set<number>();
    for (const [k, f] of folderByName) {
      const del = tombAt('folder', k);
      if (del !== undefined && del >= f.createdAt) { goneFolders.add(f.id!); await db.folders.delete(f.id!); folderByName.delete(k); }
    }

    // Words.
    const localDeckName = new Map([...deckByName.values()].map(d => [d.id!, d.name]));
    const localWords = await db.words.toArray();
    const localByKey = new Map(localWords.map(w => [wordKey(localDeckName.get(w.deckId) ?? '', w.termKey), w]));
    const remoteWordKey = new Map<number, string>();
    for (const w of r.words ?? []) {
      const key = wordKey(remoteDeckName.get(w.deckId) ?? '', w.termKey);
      remoteWordKey.set(w.id!, key);
      const deckId = deckIdMap.get(w.deckId);
      if (deckId === undefined) continue;
      const del = tombAt('word', key);
      const rAt = w.updatedAt ?? 0;
      if (del !== undefined && del >= rAt) continue;
      const local = localByKey.get(key);
      if (local && (local.updatedAt ?? 0) >= rAt) continue;
      const { id: _drop, ...rest } = w;
      const folderIds = (w.folderIds ?? []).map(id => folderIdMap.get(id)).filter((x): x is number => x !== undefined);
      const rec: Word = { ...rest, deckId, folderIds, updatedAt: rAt };
      if (local) { await db.words.put({ ...rec, id: local.id }); res.updated++; localByKey.set(key, { ...rec, id: local.id }); }
      else { const id = await db.words.add(rec); res.added++; localByKey.set(key, { ...rec, id }); }
    }
    // Local words deleted on the other device after their last change here; drop deleted folders from the rest.
    for (const [key, w] of localByKey) {
      const del = tombAt('word', key);
      if (del !== undefined && del >= (w.updatedAt ?? 0)) {
        await db.words.delete(w.id!);
        await db.attempts.where('wordId').equals(w.id!).delete();
        await db.reviews.where('wordId').equals(w.id!).delete();
        localByKey.delete(key);
        res.deleted++;
      } else if (w.folderIds?.some(id => goneFolders.has(id))) {
        await db.words.update(w.id!, { folderIds: w.folderIds.filter(id => !goneFolders.has(id)), updatedAt: w.updatedAt ?? 0 });
      }
    }

    // History (reviews, attempts): add what is missing, matched by word and time.
    const toLocalWord = (remoteId: number) => {
      const k = remoteWordKey.get(remoteId);
      return k === undefined ? undefined : localByKey.get(k)?.id;
    };
    const haveReviews = new Set((await db.reviews.toArray()).map(x => `${x.wordId}|${x.at}|${x.grade}`));
    for (const x of r.reviews ?? []) {
      const wordId = toLocalWord(x.wordId);
      if (wordId === undefined || haveReviews.has(`${wordId}|${x.at}|${x.grade}`)) continue;
      const { id: _drop, ...rest } = x;
      await db.reviews.add({ ...rest, wordId }); haveReviews.add(`${wordId}|${x.at}|${x.grade}`); res.history++;
    }
    const haveAttempts = new Set((await db.attempts.toArray()).map(x => `${x.wordId}|${x.at}|${x.mode}`));
    for (const x of r.attempts ?? []) {
      const wordId = toLocalWord(x.wordId);
      if (wordId === undefined || haveAttempts.has(`${wordId}|${x.at}|${x.mode}`)) continue;
      const { id: _drop, ...rest } = x;
      await db.attempts.add({ ...rest, wordId }); haveAttempts.add(`${wordId}|${x.at}|${x.mode}`); res.history++;
    }

    // Study days: keep each device's share (the larger, since a device's own counts only grow), totals = sum.
    const localDays = new Map(withDevices(await db.studyDays.toArray(), me).map(d => [d.day, d]));
    for (const d of r.studyDays ?? []) {
      const cur = localDays.get(d.day);
      const by: Record<string, DayCounts> = { ...(cur?.byDevice ?? {}) };
      const theirs = d.byDevice ?? { [`other:${d.day}`]: { seconds: d.seconds, reviews: d.reviews, newWords: d.newWords, attempts: d.attempts } };
      for (const [dev, c] of Object.entries(theirs)) {
        const mine = by[dev] ?? ZERO;
        by[dev] = { seconds: Math.max(mine.seconds, c.seconds), reviews: Math.max(mine.reviews, c.reviews), newWords: Math.max(mine.newWords, c.newWords), attempts: Math.max(mine.attempts, c.attempts) };
      }
      const total = { ...ZERO };
      for (const c of Object.values(by)) for (const f of FIELDS) total[f] += c[f];
      localDays.set(d.day, { day: d.day, ...total, byDevice: by });
    }
    await db.studyDays.bulkPut([...localDays.values()]);

    await db.meta.put({ key: TOMB_KEY, value: [...tombMap.values()] });

    // Settings and today's picks: the side that changed them last wins.
    const remoteMeta = (key: string) => (r.meta ?? []).find(m => m.key === key)?.value;
    const rSettingsAt = remoteMeta(SETTINGS_AT_KEY);
    const rSettings = remoteMeta('settings');
    const lSettingsAt = ((await db.meta.get(SETTINGS_AT_KEY))?.value as number | undefined) ?? 0;
    if (typeof rSettingsAt === 'number' && rSettingsAt > lSettingsAt && rSettings && typeof rSettings === 'object') {
      const mine = ((await db.meta.get('settings'))?.value as Partial<Settings> | undefined) ?? {};
      const next: Record<string, unknown> = { ...mine, ...(rSettings as object) };
      for (const k of DEVICE_SETTINGS) { if (k in mine) next[k] = mine[k]; else delete next[k]; }
      await db.meta.put({ key: 'settings', value: next });
      await db.meta.put({ key: SETTINGS_AT_KEY, value: rSettingsAt });
      res.settings = true;
    }
    const rPicks = remoteMeta(TODAY_PICKS_KEY) as SyncedPicks | undefined;
    const lPicks = (await db.meta.get(TODAY_PICKS_KEY))?.value as StoredPicks | undefined;
    if (rPicks && typeof rPicks.at === 'number' && Array.isArray(rPicks.keys) && rPicks.at > (lPicks?.at ?? 0)) {
      const ids = rPicks.keys.map(k => localByKey.get(k)?.id).filter((x): x is number => x !== undefined);
      await db.meta.put({ key: TODAY_PICKS_KEY, value: { day: rPicks.day, ids: [...new Set(ids)], at: rPicks.at } satisfies StoredPicks });
    }
  });
  return res;
}

export async function mergeJson(json: string): Promise<MergeResult> {
  return mergeData(parseSyncData(json));
}
