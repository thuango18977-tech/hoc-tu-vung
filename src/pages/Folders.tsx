import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../lib/db';
import { createFolder, deleteFolder, FOLDER_SORTS, getFolderSort, listFolders, renameFolder, setFolderSort, type FolderSort } from '../lib/folders';
import { isDue } from '../lib/srs';

export default function Folders() {
  const nav = useNavigate();
  const [sort, setSort] = useState<FolderSort>(getFolderSort);
  const folders = useLiveQuery(() => listFolders(sort), [sort]);
  const words = useLiveQuery(() => db.words.toArray(), []);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  if (!folders || !words) return null;

  const create = async () => {
    try { const id = await createFolder(name); setName(''); setErr(''); nav(`/folders/${id}`); }
    catch (e) { setErr((e as Error).message); }
  };
  const saveRename = async () => {
    if (!editing) return;
    try { await renameFolder(editing.id, editing.name); setEditing(null); setErr(''); }
    catch (e) { setErr((e as Error).message); }
  };
  const remove = async (id: number, n: string, count: number) => {
    if (!confirm(`Xoá thư mục "${n}"? ${count} từ trong đó vẫn được giữ nguyên trong bộ từ.`)) return;
    await deleteFolder(id);
  };
  const now = Date.now();

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Thư mục chủ đề</h1>
      <p className="muted small" style={{ margin: 0 }}>Gom các từ cùng chủ đề vào một thư mục để học riêng. Một từ có thể nằm trong nhiều thư mục; xoá thư mục không xoá từ.</p>
      <div className="panel row" style={{ flexWrap: 'nowrap' }}>
        <input type="text" placeholder="Tên thư mục mới, ví dụ: Sức bền vật liệu" value={name}
          onChange={e => { setName(e.target.value); setErr(''); }} onKeyDown={e => { if (e.key === 'Enter') create(); }} />
        <button className="btn primary" style={{ whiteSpace: 'nowrap' }} onClick={create} disabled={!name.trim()}>+ Tạo thư mục</button>
      </div>
      {err && <div className="small" style={{ color: 'var(--bad)' }}>{err}</div>}
      {folders.length > 1 && (
        <label className="row folder-sort small muted">
          Sắp xếp
          <select aria-label="Sắp xếp thư mục" value={sort} onChange={e => { const v = e.target.value as FolderSort; setSort(v); setFolderSort(v); }}>
            {FOLDER_SORTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      )}
      {!folders.length ? (
        <div className="panel muted">Chưa có thư mục nào. Tạo một thư mục ở trên, rồi thêm từ vào từ trang thư mục hoặc chọn nhiều từ ở trang <Link to="/decks">Bộ từ</Link>.</div>
      ) : (
        <div className="folder-grid">
          {folders.map(f => {
            const ws = words.filter(w => w.folderIds?.includes(f.id!));
            const due = ws.filter(w => w.state !== 'new' && w.srs && isDue(w.srs, now)).length;
            const fresh = ws.filter(w => w.state === 'new').length;
            const isEditing = editing?.id === f.id;
            return (
              <div key={f.id} className="panel folder-card">
                {isEditing && editing ? (
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <input type="text" autoFocus value={editing.name} onChange={e => setEditing({ id: f.id!, name: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') saveRename(); if (e.key === 'Escape') setEditing(null); }} />
                    <button className="btn small-btn primary" onClick={saveRename}>Lưu</button>
                  </div>
                ) : (
                  <Link className="folder-name" to={`/folders/${f.id}`}>📁 {f.name}</Link>
                )}
                <div className="small muted">{ws.length} từ · {due} cần ôn · {fresh} mới</div>
                <div className="row">
                  <button className="btn small-btn primary" disabled={!ws.length} onClick={() => nav(`/folders/${f.id}?mode=combo`)} title="Kết hợp: trắc nghiệm rồi gõ nghĩa">Học ngay</button>
                  <button className="btn small-btn" disabled={!due && !fresh} onClick={() => nav(`/session?folder=${f.id}`)}>Ôn SRS</button>
                  <span style={{ flex: 1 }} />
                  <button className="icon-btn" title="Đổi tên" aria-label={`Đổi tên ${f.name}`} onClick={() => setEditing({ id: f.id!, name: f.name })}>✏️</button>
                  <button className="icon-btn" title="Xoá" aria-label={`Xoá ${f.name}`} onClick={() => remove(f.id!, f.name, ws.length)}>🗑</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
