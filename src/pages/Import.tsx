import { useState } from 'react';
import { Link } from 'react-router-dom';
import { importIntoDeck, parseQuizletText, parseVocabJson } from '../lib/importer';
import { isGrammarPack, parsePack, savePack } from '../lib/grammarpack';
import type { ImportWord } from '../lib/types';

interface Preview { deck: string; words: ImportWord[]; errors: { line: number; text: string }[] }

export default function Import() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [deck, setDeck] = useState('');
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [missing, setMissing] = useState(0);

  const show = (p: Preview) => { setPreview(p); setDeck(p.deck); setError(''); setResult(''); };

  const fromJson = (text: string) => {
    let raw: unknown = null;
    try { raw = JSON.parse(text); } catch { /* parseVocabJson reports it */ }
    if (isGrammarPack(raw)) {
      try {
        const p = parsePack(text);
        void savePack(p).then(() => { setPreview(null); setError(''); setResult(`Đã nhập ${p.lessons.length} bài ngữ pháp từ "${p.title}". Mở trang Ngữ pháp → Bài học để học. Nội dung chỉ lưu trên máy này.`); });
      } catch (e) { setError((e as Error).message); setPreview(null); }
      return;
    }
    try { const r = parseVocabJson(text); show({ ...r, errors: [] }); }
    catch (e) { setError((e as Error).message); setPreview(null); }
  };
  const onFile = async (f?: File) => { if (f) fromJson(await f.text()); };
  const fromPaste = () => {
    const t = paste.trim();
    if (t.startsWith('{')) return fromJson(t);
    const r = parseQuizletText(paste);
    if (!r.words.length) { setError('Không đọc được dòng nào. Mỗi dòng cần có từ và nghĩa cách nhau bằng dấu Tab (mặc định khi Export Quizlet).'); setPreview(null); return; }
    show({ deck: 'Quizlet', ...r });
  };
  const sample = async () => fromJson(await (await fetch('./sample-vocab.json')).text());
  const doImport = async () => {
    if (!preview) return;
    const r = await importIntoDeck(deck, preview.words);
    setMissing(preview.words.filter(w => !w.collocations.length).length);
    setResult(`Đã thêm ${r.added} từ mới, cập nhật ${r.updated} từ vào bộ "${deck.trim() || 'Bộ từ mới'}".`);
    setPreview(null); setPaste('');
  };

  return (
    <div className="stack">
      <div className="row spread"><h1 style={{ margin: 0 }}>Nhập từ vựng</h1><Link className="btn" to="/word/new">+ Thêm từng từ</Link></div>
      {result && <div className="panel" style={{ borderColor: 'var(--good)' }}>{result} {missing > 0 ? <><Link to="/fill">Chọn collocation gợi ý cho {missing} từ</Link> · </> : null}<Link to="/">Học ngay</Link></div>}
      <div className="stack cols-2">
      <div className="panel stack">
        <div><b>Cách 1: File từ Claude</b> <span className="muted small">(file .json có collocation và ví dụ)</span></div>
        <div className="row">
          <input type="file" accept=".json,application/json" onChange={e => onFile(e.target.files?.[0])} />
          <button className="btn" onClick={sample}>Dùng dữ liệu mẫu</button>
        </div>
      </div>
      <div className="panel stack">
        <div><b>Cách 2: Dán văn bản Export của Quizlet</b> <span className="muted small">(chỉ có từ và nghĩa; sau khi nhập, web sẽ gợi ý collocation để bạn chọn)</span></div>
        <textarea value={paste} onChange={e => setPaste(e.target.value)} placeholder={'tolerance\tdung sai\nstiffness\tđộ cứng'} />
        <div><button className="btn" disabled={!paste.trim()} onClick={fromPaste}>Xem trước</button></div>
      </div>
      </div>
      {error && <div className="warn" style={{ whiteSpace: 'pre-line' }}>{error}</div>}
      {preview && (
        <div className="panel stack">
          <div className="row spread">
            <b>Xem trước: {preview.words.length} từ</b>
            <label className="row" style={{ flexWrap: 'nowrap' }}>Vào bộ <input type="text" style={{ width: 260 }} value={deck} onChange={e => setDeck(e.target.value)} /></label>
          </div>
          {preview.errors.length > 0 && (
            <div className="warn small">Bỏ qua {preview.errors.length} dòng không có dấu Tab: {preview.errors.slice(0, 5).map(e => `dòng ${e.line}`).join(', ')}{preview.errors.length > 5 ? '…' : ''}</div>
          )}
          <table>
            <thead><tr><th>Từ</th><th>Nghĩa</th><th>Collocation</th></tr></thead>
            <tbody>
              {preview.words.slice(0, 50).map((w, i) => (
                <tr key={i}><td><b>{w.term}</b></td><td>{w.meaning}</td><td className="small">{w.collocations.map(c => c.phrase).join(', ') || <span className="muted">—</span>}</td></tr>
              ))}
            </tbody>
          </table>
          {preview.words.length > 50 && <div className="muted small">…và {preview.words.length - 50} từ nữa</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setPreview(null)}>Hủy</button>
            <button className="btn primary" onClick={doImport}>Nhập {preview.words.length} từ</button>
          </div>
        </div>
      )}
    </div>
  );
}
