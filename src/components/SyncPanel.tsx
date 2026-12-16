import { useEffect, useState } from 'react';
import { connectGist, disconnectGist, getGistConfig, lastSyncAt, syncGist, TOKEN_URL } from '../lib/gist';
import { mergeJson, type MergeResult } from '../lib/sync';

const summary = (r: MergeResult) =>
  r.added + r.updated + r.deleted + r.history === 0 && !r.settings ? 'Hai bên đã giống nhau.'
    : `Thêm ${r.added} từ, cập nhật ${r.updated}, xoá ${r.deleted}, thêm ${r.history} lượt ôn/luyện.${r.settings ? ' Đã nhận cài đặt ôn tập mới hơn.' : ''}`;

/** "Đồng bộ" section of Settings: GitHub Gist (automatic) and merge-from-file (manual). */
export function SyncPanel() {
  const [cfg, setCfg] = useState(getGistConfig());
  const [last, setLast] = useState(lastSyncAt());
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const on = () => setLast(lastSyncAt());
    window.addEventListener('gist-synced', on);
    return () => window.removeEventListener('gist-synced', on);
  }, []);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setMsg('');
    try { setMsg(await fn()); } catch (e) { setMsg('Lỗi: ' + (e as Error).message); }
    finally { setBusy(false); setCfg(getGistConfig()); setLast(lastSyncAt()); }
  };
  const connect = () => run(async () => {
    const how = await connectGist(token);
    setToken('');
    if (how === 'created') return 'Đã tạo gist bí mật và tải dữ liệu máy này lên. Làm tương tự trên máy kia với cùng token.';
    const r = await syncGist();
    return 'Đã tìm thấy dữ liệu đồng bộ. ' + summary(r);
  });
  const mergeFile = (f?: File) => f && run(async () => 'Đã gộp file. ' + summary(await mergeJson(await f.text())));

  return (
    <div className="stack">
      <div className="field-label">Tự động qua GitHub Gist</div>
      {cfg ? (
        <>
          <div className="small">Đã kết nối. Web tự đồng bộ khi mở, khi chuyển sang ứng dụng khác và mỗi 10 phút.
            {last ? ` Lần gần nhất: ${new Date(last).toLocaleString('vi-VN')}.` : ''}</div>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => run(async () => 'Đã đồng bộ. ' + summary(await syncGist()))}>
              {busy ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}</button>
            <button className="btn" disabled={busy} onClick={() => { if (confirm('Ngắt kết nối trên máy này? Dữ liệu vẫn giữ nguyên.')) { disconnectGist(); setCfg(null); setMsg(''); } }}>Ngắt kết nối</button>
          </div>
        </>
      ) : (
        <>
          <ol className="install-steps small">
            <li>Mở <a href={TOKEN_URL} target="_blank" rel="noreferrer">trang tạo token GitHub</a> (đã chọn sẵn quyền <b>gist</b>). Chọn thời hạn (Expiration), bấm <b>Generate token</b> và chép token.</li>
            <li>Dán token vào ô dưới rồi bấm <b>Kết nối</b>. Làm như vậy trên cả máy tính và điện thoại.</li>
          </ol>
          <div className="row">
            <input type="password" placeholder="ghp_…" value={token} onChange={e => setToken(e.target.value)} style={{ flex: 1, minWidth: 180 }} autoComplete="off" />
            <button className="btn primary" disabled={busy || !token.trim()} onClick={connect}>{busy ? 'Đang kết nối…' : 'Kết nối'}</button>
          </div>
          <div className="muted tiny">Đồng bộ: từ, thư mục, tiến độ ôn (FSRS), lịch sử học, cài đặt ôn tập và "Từ luyện hôm nay". Giọng đọc và giao diện sáng/tối giữ riêng từng máy.</div>
          <div className="muted tiny">Token chỉ lưu trong trình duyệt này, không nằm trong file sao lưu. Dữ liệu nằm trong một gist bí mật của bạn.</div>
        </>
      )}
      <div className="field-label">Thủ công bằng file</div>
      <div className="small muted">Ở máy này bấm <b>Sao lưu ra file</b> bên dưới, gửi file sang máy kia (Zalo, Drive, AirDrop…), rồi ở máy kia bấm <b>Gộp từ file</b>. Gộp giữ dữ liệu của cả hai máy, không ghi đè.</div>
      <div className="row">
        <label className="btn">Gộp từ file<input type="file" accept=".json,application/json" hidden onChange={e => { mergeFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      {msg && <div className="small">{msg}</div>}
    </div>
  );
}

/** Background sync while the app is open (only when a gist is connected). */
export function useAutoSync() {
  useEffect(() => {
    const go = () => { if (getGistConfig() && navigator.onLine) syncGist().catch(e => console.warn('Gist sync failed', e)); };
    go();
    const onVis = () => { if (document.visibilityState === 'hidden') go(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', go);
    const t = setInterval(() => { if (document.visibilityState === 'visible') go(); }, 10 * 60 * 1000);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', go); clearInterval(t); };
  }, []);
}
