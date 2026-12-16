import Dexie, { type Table } from 'dexie';
import type { Attempt, Deck, Folder, ReviewLog, Settings, StudyDay, Word } from './types';

export interface Meta { key: string; value: unknown }

class VocabDB extends Dexie {
  decks!: Table<Deck, number>;
  words!: Table<Word, number>;
  attempts!: Table<Attempt, number>;
  reviews!: Table<ReviewLog, number>;
  studyDays!: Table<StudyDay, string>;
  meta!: Table<Meta, string>;
  folders!: Table<Folder, number>;

  constructor() {
    super('vocab-app');
    this.version(1).stores({
      decks: '++id,name',
      words: '++id,deckId,[deckId+termKey],state',
      attempts: '++id,wordId,day',
      reviews: '++id,wordId,day',
      studyDays: 'day',
      meta: 'key',
    });
    // v2: topic folders (many-to-many via words.folderIds).
    this.version(2).stores({
      folders: '++id,name',
      words: '++id,deckId,[deckId+termKey],state,*folderIds',
    });
  }
}

export const db = new VocabDB();

// Every word carries the time of its last change, so two devices can tell which copy is newer when they sync.
// A write that sets updatedAt itself (sync merge, restore) keeps that value.
db.words.hook('creating', (_key, obj) => { if (obj.updatedAt === undefined) obj.updatedAt = Date.now(); });
db.words.hook('updating', mods => ('updatedAt' in mods ? undefined : { updatedAt: Date.now() }));

export const DEFAULT_SETTINGS: Settings = { newPerDay: 10, maxPractice: 5, theme: 'system', retention: 0.9, maxReviews: 0, maxInterval: 36500, fuzz: false };

export async function getSettings(): Promise<Settings> {
  const row = await db.meta.get('settings');
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
}

/** Settings that stay with one device: its voice, light/dark look and backup date. The rest syncs. */
export const DEVICE_SETTINGS = ['voiceURI', 'theme', 'lastBackupAt'] as const;
/** When a synced setting last changed here, so two devices can tell whose settings are newer. */
export const SETTINGS_AT_KEY = 'settings:at';

export async function saveSettings(patch: Partial<Settings>, now = Date.now()): Promise<Settings> {
  const cur = await getSettings();
  const next = { ...cur, ...patch };
  const shared = Object.keys(patch).some(k => !(DEVICE_SETTINGS as readonly string[]).includes(k)
    && JSON.stringify(cur[k as keyof Settings]) !== JSON.stringify(next[k as keyof Settings]));
  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'settings', value: next });
    if (shared) await db.meta.put({ key: SETTINGS_AT_KEY, value: now });
  });
  return next;
}
