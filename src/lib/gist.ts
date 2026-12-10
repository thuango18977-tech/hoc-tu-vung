import { exportSyncData, mergeData, parseSyncData, type MergeResult } from './sync';

/**
 * Automatic sync through a secret GitHub Gist owned by the user.
 * The token (classic, "gist" scope only) and gist id stay in this browser's localStorage,
 * never in the database, backups or the gist itself.
 */

const API = 'https://api.github.com';
const FILE = 'hoc-tu-vung-sync.json';
const K = { token: 'sync:gist-token', id: 'sync:gist-id', last: 'sync:gist-last' };

export const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Hoc%20tu%20vung%20sync';

export interface GistConfig { token: string; gistId: string }

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export function getGistConfig(): GistConfig | null {
  const token = ls.get(K.token), gistId = ls.get(K.id);
  return token && gistId ? { token, gistId } : null;
}
export function lastSyncAt(): number | null { const v = ls.get(K.last); return v ? Number(v) : null; }
export function disconnectGist() { Object.values(K).forEach(ls.del); }

async function gh(token: string, path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(API + path, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (res.status === 401) throw new Error('Token không hợp lệ hoặc đã hết hạn. Hãy tạo token mới.');
  if (res.status === 403 || res.status === 404) throw new Error('Token thiếu quyền "gist" hoặc gist đã bị xoá.');
  if (!res.ok) throw new Error(`GitHub báo lỗi ${res.status}`);
  return res.json();
}

/** Content without the export time, so an unchanged database gives the same text and no upload. */
async function localContent(): Promise<string> {
  const data = await exportSyncData();
  return JSON.stringify({ ...data, exportedAt: 0 });
}

/** Saves the token and finds the user's sync gist, or creates a secret one with this device's data. */
export async function connectGist(token: string): Promise<'found' | 'created'> {
  token = token.trim();
  if (!token) throw new Error('Hãy dán token vào ô trên.');
  let found: string | undefined;
  for (let page = 1; page <= 10 && !found; page++) {
    const list: any[] = await gh(token, `/gists?per_page=100&page=${page}`);
    found = list.find(g => g.files && FILE in g.files)?.id;
    if (list.length < 100) break;
  }
  ls.set(K.token, token);
  if (found) { ls.set(K.id, found); return 'found'; }
  const content = await localContent();
  const g = await gh(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({ description: 'Học từ vựng — dữ liệu đồng bộ (tự động, đừng sửa tay)', public: false, files: { [FILE]: { content } } }),
  });
  ls.set(K.id, g.id); ls.set(K.last, String(Date.now()));
  return 'created';
}

let running: Promise<MergeResult & { uploaded: boolean }> | null = null;

/** Pulls the gist, merges it in, then uploads the merged data if it changed. */
export function syncGist(): Promise<MergeResult & { uploaded: boolean }> {
  if (running) return running;
  running = (async () => {
    const cfg = getGistConfig();
    if (!cfg) throw new Error('Chưa kết nối GitHub Gist.');
    const g = await gh(cfg.token, `/gists/${cfg.gistId}`);
    const f = g.files?.[FILE];
    if (!f) throw new Error('Gist không có file dữ liệu.');
    let text: string = f.content;
    if (f.truncated) {
      const raw = await fetch(f.raw_url);
      if (!raw.ok) throw new Error('Không tải được dữ liệu từ gist.');
      text = await raw.text();
    }
    const result = text ? await mergeData(parseSyncData(text)) : { added: 0, updated: 0, deleted: 0, history: 0 };
    const content = await localContent();
    let uploaded = false;
    if (content !== text) {
      await gh(cfg.token, `/gists/${cfg.gistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content } } }) });
      uploaded = true;
    }
    ls.set(K.last, String(Date.now()));
    window.dispatchEvent(new Event('gist-synced'));
    return { ...result, uploaded };
  })().finally(() => { running = null; });
  return running;
}
