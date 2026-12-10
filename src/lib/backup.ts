import { db, saveSettings } from './db';
import { exportSyncData } from './sync';

const TABLES = ['decks', 'words', 'attempts', 'reviews', 'studyDays', 'meta', 'folders'] as const;
const FORMAT = 'vocab-backup-v1';

export async function exportAll(): Promise<string> {
  await saveSettings({ lastBackupAt: Date.now() });
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await db.table(t).toArray();
  tables.studyDays = (await exportSyncData()).tables.studyDays!; // with each device's share, so merging the file elsewhere adds up right
  return JSON.stringify({ format: FORMAT, exportedAt: Date.now(), tables });
}

export async function restoreAll(json: string): Promise<void> {
  let data: any;
  try { data = JSON.parse(json); } catch { throw new Error('File sao lưu không đọc được'); }
  if (data?.format !== FORMAT || typeof data.tables !== 'object' || data.tables === null) throw new Error('Không phải file sao lưu của ứng dụng');
  for (const t of TABLES) {
    if (data.tables[t] !== undefined && !Array.isArray(data.tables[t])) throw new Error(`Bảng ${t} trong file bị hỏng`);
  }
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      if (data.tables[t]?.length) await db.table(t).bulkAdd(data.tables[t]);
    }
  });
}
