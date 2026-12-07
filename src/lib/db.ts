import Dexie, { type Table } from 'dexie';
import type { Attempt, Deck, ReviewLog, Settings, StudyDay, Word } from './types';

export interface Meta { key: string; value: unknown }

class VocabDB extends Dexie {
  decks!: Table<Deck, number>;
  words!: Table<Word, number>;
  attempts!: Table<Attempt, number>;
  reviews!: Table<ReviewLog, number>;
  studyDays!: Table<StudyDay, string>;
  meta!: Table<Meta, string>;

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
  }
}

export const db = new VocabDB();

export const DEFAULT_SETTINGS: Settings = { newPerDay: 10, maxPractice: 5, theme: 'system' };

export async function getSettings(): Promise<Settings> {
  const row = await db.meta.get('settings');
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await db.meta.put({ key: 'settings', value: next });
  return next;
}
