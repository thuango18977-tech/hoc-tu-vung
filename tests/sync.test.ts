import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { exportSyncData, mergeData, recordWordDeletion, type SyncData } from '../src/lib/sync';
import { addSeconds, recordActivity } from '../src/lib/activity';
import { deleteFolder, renameFolder } from '../src/lib/folders';
import { getSettings, saveSettings } from '../src/lib/db';
import { loadTodayPicks, saveTodayPicks } from '../src/lib/todaypicks';
import type { Word } from '../src/lib/types';

const word = (deckId: number, term: string, extra: Partial<Word> = {}): Word => ({
  deckId, term, termKey: term.toLowerCase(), meaning: 'm-' + term, collocations: [], examples: [],
  state: 'new', srs: null, nextCollocation: 0, createdAt: 1, ...extra,
});
const asDevice = (id: string) => localStorage.setItem('device-id', id);
const reset = async () => { await db.delete(); await db.open(); };

/** Builds device A's data, returns it as A would upload it. */
async function deviceA(): Promise<SyncData> {
  asDevice('A'); await reset();
  // Padding so A's ids differ from B's.
  await db.decks.add({ name: 'zz', createdAt: 0 });
  const deck = await db.decks.add({ name: 'Main', createdAt: 1 });
  const folder = await db.folders.add({ name: 'Physics', createdAt: 5 });
  const w1 = await db.words.add(word(deck, 'force', { folderIds: [folder] }));
  await db.words.add(word(deck, 'torque'));
  await db.reviews.add({ wordId: w1, grade: 3, at: 1000, day: '2026-12-10' });
  await recordActivity('review', new Date('2026-12-10T05:00:00Z').getTime());
  await addSeconds(60, new Date('2026-12-10T05:00:00Z').getTime());
  return exportSyncData();
}

beforeEach(() => localStorage.clear());

describe('sync merge', () => {
  it('stamps updatedAt on create and on every change', async () => {
    await reset();
    const id = await db.words.add(word(1, 'a'));
    const t0 = (await db.words.get(id))!.updatedAt!;
    expect(t0).toBeTypeOf('number');
    await new Promise(r => setTimeout(r, 5));
    await db.words.update(id, { meaning: 'x' });
    expect((await db.words.get(id))!.updatedAt!).toBeGreaterThan(t0);
    const w = (await db.words.get(id))!;
    await new Promise(r => setTimeout(r, 5));
    await db.words.put({ ...w, starred: true });
    expect((await db.words.get(id))!.updatedAt!).toBeGreaterThan(w.updatedAt!);
  });

  it('brings words, folders, history and study time from another device', async () => {
    const a = await deviceA();
    asDevice('B'); await reset();
    const deck = await db.decks.add({ name: 'Main', createdAt: 1 });
    await db.words.add(word(deck, 'stress'));
    await addSeconds(30, new Date('2026-12-10T06:00:00Z').getTime());

    const r = await mergeData(a);
    expect(r.added).toBe(2);
    const words = await db.words.toArray();
    expect(words.map(w => w.term).sort()).toEqual(['force', 'stress', 'torque']);
    const force = words.find(w => w.term === 'force')!;
    expect(force.deckId).toBe(deck);
    const physics = (await db.folders.toArray()).find(f => f.name === 'Physics')!;
    expect(force.folderIds).toEqual([physics.id]);
    const reviews = await db.reviews.toArray();
    expect(reviews).toHaveLength(1);
    expect(reviews[0].wordId).toBe(force.id);
    const day = (await db.studyDays.get('2026-12-10'))!;
    expect(day.seconds).toBe(90);
    expect(day.reviews).toBe(1);

    // Merging the same data again changes nothing (no double counting).
    const again = await mergeData(a);
    expect(again).toEqual({ added: 0, updated: 0, deleted: 0, history: 0 });
    expect((await db.studyDays.get('2026-12-10'))!.seconds).toBe(90);
  });

  it('keeps the newer copy of a word', async () => {
    const a = await deviceA();
    const remoteForce = a.tables.words!.find(w => w.term === 'force')!;
    asDevice('B'); await reset();
    const deck = await db.decks.add({ name: 'Main', createdAt: 1 });
    await db.words.add(word(deck, 'force', { meaning: 'older', updatedAt: remoteForce.updatedAt! - 100 }));
    await db.words.add(word(deck, 'torque', { meaning: 'newer here', updatedAt: Date.now() + 100000 }));
    const r = await mergeData(a);
    expect(r.updated).toBe(1);
    expect((await db.words.filter(w => w.termKey === 'force').first())!.meaning).toBe('m-force');
    expect((await db.words.filter(w => w.termKey === 'torque').first())!.meaning).toBe('newer here');
  });

  it('deletes words and folders that the other device deleted', async () => {
    const a = await deviceA();
    // B starts as a copy of A.
    asDevice('B'); await reset(); await mergeData(a);
    // A deletes "torque" and the Physics folder.
    asDevice('A'); await reset(); await mergeData(a);
    await new Promise(r => setTimeout(r, 5));
    const torque = (await db.words.filter(w => w.termKey === 'torque').first())!;
    await recordWordDeletion(torque); await db.words.delete(torque.id!);
    await deleteFolder((await db.folders.toArray())[0].id!);
    const a2 = await exportSyncData();

    asDevice('B'); await reset(); await mergeData(a);
    const r = await mergeData(a2);
    expect(r.deleted).toBe(1);
    expect((await db.words.toArray()).map(w => w.term)).toEqual(['force']);
    expect(await db.folders.count()).toBe(0);
    expect((await db.words.toArray())[0].folderIds).toEqual([]);
  });

  it('a word edited after the other side deleted it survives', async () => {
    const a = await deviceA();
    asDevice('B'); await reset(); await mergeData(a);
    const tomb = { kind: 'word' as const, key: 'main|torque', at: Date.now() };
    await new Promise(r => setTimeout(r, 5));
    const t = (await db.words.filter(w => w.termKey === 'torque').first())!;
    await db.words.update(t.id!, { meaning: 'edited' });
    const remote: SyncData = { ...a, tables: { ...a.tables, words: a.tables.words!.filter(w => w.term !== 'torque'), meta: [{ key: 'sync:tombstones', value: [tomb] }] } };
    await mergeData(remote);
    expect((await db.words.filter(w => w.termKey === 'torque').first())!.meaning).toBe('edited');
  });

  it('a renamed folder arrives renamed, without a duplicate under the old name', async () => {
    const a = await deviceA();
    asDevice('B'); await reset(); await mergeData(a);
    asDevice('A'); await reset(); await mergeData(a);
    await new Promise(r => setTimeout(r, 5));
    await renameFolder((await db.folders.toArray())[0].id!, 'Mechanics');
    const a2 = await exportSyncData();

    asDevice('B'); await reset(); await mergeData(a);
    await mergeData(a2);
    const folders = await db.folders.toArray();
    expect(folders.map(f => f.name)).toEqual(['Mechanics']);
    expect((await db.words.filter(w => w.termKey === 'force').first())!.folderIds).toEqual([folders[0].id]);
  });

  it('a folder renamed back to its old name is kept', async () => {
    const a = await deviceA();
    asDevice('A'); await reset(); await mergeData(a);
    const id = (await db.folders.toArray())[0].id!;
    await renameFolder(id, 'Mechanics', 100_000);
    await renameFolder(id, 'Physics', 200_000);
    const a2 = await exportSyncData();
    asDevice('B'); await reset(); await mergeData(a2);
    expect((await db.folders.toArray()).map(f => f.name)).toEqual(['Physics']);
  });

  it('study settings follow the newer device; voice, theme and backup date stay', async () => {
    asDevice('A'); await reset();
    await saveSettings({ newPerDay: 25, retention: 0.85, theme: 'dark', voiceURI: 'voice-A' }, 2000);
    const a = await exportSyncData();
    asDevice('B'); await reset();
    await saveSettings({ newPerDay: 5, theme: 'light', voiceURI: 'voice-B' }, 1000);
    const r = await mergeData(a);
    expect(r.settings).toBe(true);
    const s = await getSettings();
    expect([s.newPerDay, s.retention, s.theme, s.voiceURI]).toEqual([25, 0.85, 'light', 'voice-B']);
    // Changing only the theme does not make B's study settings newer.
    await saveSettings({ theme: 'dark' }, 3000);
    await saveSettings({ newPerDay: 30 }, 4000);
    const b = await exportSyncData();
    asDevice('A'); await reset(); await saveSettings({ newPerDay: 25, theme: 'dark' }, 2000);
    await mergeData(b);
    expect((await getSettings()).newPerDay).toBe(30);
    expect((await getSettings()).theme).toBe('dark');
  });

  it("today's picked words follow the newer device, matched by term", async () => {
    const now = new Date('2026-12-16T08:00:00Z').getTime();
    const a = await deviceA();
    asDevice('A'); await reset(); await mergeData(a);
    const force = (await db.words.filter(w => w.termKey === 'force').first())!;
    await saveTodayPicks([force.id!], now);
    const a2 = await exportSyncData();
    asDevice('B'); await reset();
    await db.decks.add({ name: 'pad', createdAt: 0 }); await db.words.add(word(1, 'pad1')); await db.words.add(word(1, 'pad2'));
    await mergeData(a2);
    const forceB = (await db.words.filter(w => w.termKey === 'force').first())!;
    expect(forceB.id).not.toBe(force.id);
    expect(await loadTodayPicks(now)).toEqual([forceB.id]);
  });
});
