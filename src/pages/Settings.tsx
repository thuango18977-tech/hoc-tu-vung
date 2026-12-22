import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings, saveSettings } from '../lib/db';
import { exportAll, restoreAll } from '../lib/backup';
import { englishVoices, setVoice, speak } from '../lib/speech';
import { dayKey } from '../lib/day';
import { InstallPanel } from '../components/Pwa';
import { SyncPanel } from '../components/SyncPanel';
import { FsrsPanel } from '../components/FsrsPanel';
import { GraderPanel } from '../components/GraderPanel';
import { LookupPanel } from '../components/LookupPanel';

export default function SettingsPage() {
  const s = useLiveQuery(getSettings);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const load = () => setVoices(englishVoices());
    load();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener('voiceschanged', load);
    return () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.removeEventListener('voiceschanged', load); };
  }, []);
  if (!s) return null;

  const backup = async () => {
    const blob = new Blob([await exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vocab-backup-${dayKey(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('Đã tải file sao lưu.');
  };
  const restore = async (f?: File) => {
    if (!f) return;
    if (!confirm('Khôi phục sẽ GHI ĐÈ toàn bộ dữ liệu hiện tại bằng dữ liệu trong file. Tiếp tục?')) return;
    try { await restoreAll(await f.text()); setMsg('Đã khôi phục dữ liệu.'); }
    catch (e) { setMsg('Không khôi phục được: ' + (e as Error).message + '. Dữ liệu hiện tại vẫn giữ nguyên.'); }
  };
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));

  return (
    <div className="stack">
      <h1>Cài đặt</h1>
      <div className="flow-2">
        <section className="stack">
          <div className="panel stack">
            <label>Số từ mới mỗi ngày<input type="number" min={0} max={100} value={s.newPerDay} onChange={e => saveSettings({ newPerDay: num(e.target.value, 0, 100) })} /></label>
            <label>Số từ luyện dùng tối đa mỗi buổi<input type="number" min={0} max={50} value={s.maxPractice} onChange={e => saveSettings({ maxPractice: num(e.target.value, 0, 50) })} /></label>
            <label>Giọng đọc
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select value={s.voiceURI ?? ''} onChange={e => { const v = e.target.value || undefined; saveSettings({ voiceURI: v }); setVoice(v); }}>
                  <option value="">Mặc định của trình duyệt</option>
                  {voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
                </select>
                <button className="btn" onClick={() => speak('The shaft must be machined to a tight tolerance.')}>Thử</button>
              </div>
            </label>
            <label>Giao diện
              <select value={s.theme} onChange={e => saveSettings({ theme: e.target.value as typeof s.theme })}>
                <option value="system">Theo hệ thống</option><option value="light">Sáng</option><option value="dark">Tối</option>
              </select>
            </label>
          </div>
        </section>
        <section className="stack">
          <h2>Lịch ôn (FSRS)</h2>
          <div className="panel"><FsrsPanel s={s} /></div>
        </section>
        <section className="stack">
          <h2>Tra từ điển</h2>
          <div className="panel"><LookupPanel /></div>
        </section>
        <section className="stack">
          <h2>Chấm câu viết</h2>
          <div className="panel"><GraderPanel /></div>
        </section>
        <section className="stack">
          <h2>Cài lên điện thoại</h2>
          <div className="panel stack"><InstallPanel /></div>
        </section>
        <section className="stack">
          <h2>Đồng bộ máy tính ↔ điện thoại</h2>
          <div className="panel"><SyncPanel /></div>
        </section>
        <section className="stack">
          <h2>Sao lưu</h2>
          <div className="panel stack">
            <div className="muted small">Dữ liệu nằm trong trình duyệt này. Hãy sao lưu định kỳ. {s.lastBackupAt ? `Lần gần nhất: ${new Date(s.lastBackupAt).toLocaleString('vi-VN')}.` : 'Chưa sao lưu lần nào.'}</div>
            <div className="row">
              <button className="btn primary" onClick={backup}>Sao lưu ra file</button>
              <label className="btn">Khôi phục từ file<input type="file" accept=".json" hidden onChange={e => { restore(e.target.files?.[0]); e.target.value = ''; }} /></label>
            </div>
            {msg && <div className="small">{msg}</div>}
          </div>
        </section>
      </div>
    </div>
  );
}
