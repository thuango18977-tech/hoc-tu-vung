import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { addToFolder, deleteFolder, removeFromFolder, renameFolder } from '../lib/folders';
import { StatePill } from '../components/ui';
import { MODE_LABEL, pickWords, type DrillMode } from '../lib/drill';
import DrillRunner, { loadSetup, saveSetup, SetupOptions, type DrillSetup } from './drill/DrillRunner';
import ModeGrid, { type StudyMode } from './drill/ModeGrid';
import GrammarPractice from './grammar/GrammarPractice';
import SentenceRunner from './listen/SentenceRunner';
import ReadingPractice from './reading/ReadingPractice';
import DialoguePractice from './dialogue/DialoguePractice';
import { DictationCard, SpeakingCard } from './listen/SentenceCards';

const isMode = (m: string | null): m is DrillMode => !!m && m in MODE_LABEL;

export default function FolderView() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const folder = useLiveQuery(() => db.folders.get(id), [id]);
  const words = useLiveQuery(() => db.words.toArray(), []);
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const [name, setName] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [deckId, setDeckId] = useState<number | 'all'>('all');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [params, setParams] = useSearchParams();
  const [setup, setSetup] = useState<DrillSetup>(loadSetup);
  const [showOptions, setShowOptions] = useState(false);
  if (folder === undefined && words) return <div className="panel">Không tìm thấy thư mục. <Link to="/folders">Về danh sách thư mục</Link></div>;
  if (!folder || !words || !decks) return null;

  const inFolder = words.filter(w => w.folderIds?.includes(id));
  const mode = params.get('mode');
  const updateSetup = (patch: Partial<DrillSetup>) => { const next = { ...setup, ...patch }; setSetup(next); saveSetup(next); };
  const startMode = (m: StudyMode) => { if (isMode(m)) updateSetup({ mode: m }); setParams({ mode: m }); };
  const back = <a href="#" onClick={e => { e.preventDefault(); setParams({}); }}>← 📁 {folder.name}</a>;

  if (mode === 'grammar' && inFolder.length) {
    return (
      <div className="stack">
        <div className="small">{back}</div>
        <GrammarPractice words={inFolder} title={`Ngữ pháp · ${folder.name}`} />
      </div>
    );
  }

  if (mode === 'reading' && inFolder.length) {
    return (
      <div className="stack">
        <div className="small">{back}</div>
        <ReadingPractice words={inFolder} pool={inFolder.length >= 4 ? inFolder : words} title={`Đọc hiểu · ${folder.name}`} onExit={() => setParams({})} />
      </div>
    );
  }

  if (mode === 'talk' && inFolder.length) {
    return (
      <div className="stack">
        <div className="small">{back}</div>
        <DialoguePractice words={inFolder} title={`Hội thoại · ${folder.name}`} onExit={() => setParams({})} />
      </div>
    );
  }

  if ((mode === 'dictation' || mode === 'speaking') && inFolder.length) {
    const dict = mode === 'dictation';
    return (
      <div className="stack">
        <div className="small">{back}</div>
        <SentenceRunner key={mode} words={inFolder} count={setup.count} exitLabel="Về thư mục" onExit={() => setParams({})}
          title={`${dict ? 'Nghe chép' : 'Speaking'} · ${folder.name}`}
          card={(item, done) => dict ? <DictationCard item={item} onDone={done} /> : <SpeakingCard item={item} onDone={done} />} />
      </div>
    );
  }

  if (isMode(mode) && inFolder.length) {
    return (
      <div className="stack">
        <div className="small">{back} · {MODE_LABEL[mode]}</div>
        <DrillRunner key={mode} mode={mode} dir={setup.dir} all={words} exitLabel="Về thư mục"
          pick={() => pickWords(words, { kind: 'folder', id }, setup.count)} onExit={() => setParams({})} />
      </div>
    );
  }
  const query = q.trim().toLowerCase();
  const candidates = words.filter(w => !w.folderIds?.includes(id) && (deckId === 'all' || w.deckId === deckId) &&
    (!query || w.term.toLowerCase().includes(query) || w.meaning.toLowerCase().includes(query)));

  const saveName = async () => {
    if (name === null) return;
    try { await renameFolder(id, name); setName(null); setErr(''); } catch (e) { setErr((e as Error).message); }
  };
  const remove = async () => {
    if (!confirm(`Xoá thư mục "${folder.name}"? Các từ vẫn được giữ nguyên trong bộ từ.`)) return;
    await deleteFolder(id);
    nav('/folders');
  };
  const toggle = (wid: number) => setPicked(p => { const n = new Set(p); n.has(wid) ? n.delete(wid) : n.add(wid); return n; });
  const addPicked = async () => { await addToFolder(id, [...picked]); setPicked(new Set()); };
  const allShownPicked = candidates.length > 0 && candidates.every(w => picked.has(w.id!));

  return (
    <div className="stack">
      <div className="small"><Link to="/folders">← Thư mục</Link></div>
      <div className="row spread">
        {name === null ? (
          <h1 style={{ margin: 0 }}>📁 {folder.name} <button className="icon-btn" title="Đổi tên" aria-label="Đổi tên" onClick={() => setName(folder.name)}>✏️</button></h1>
        ) : (
          <div className="row" style={{ flexWrap: 'nowrap', flex: 1 }}>
            <input type="text" autoFocus value={name} onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setName(null); }} />
            <button className="btn primary" onClick={saveName}>Lưu</button>
            <button className="btn" onClick={() => { setName(null); setErr(''); }}>Huỷ</button>
          </div>
        )}
        <div className="row">
          <button className="btn" disabled={!inFolder.length} onClick={() => nav(`/session?folder=${id}`)} title="Học từ mới và ôn theo lịch SRS, chỉ với từ trong thư mục này">Ôn SRS</button>
        </div>
      </div>
      {err && <div className="small" style={{ color: 'var(--bad)' }}>{err}</div>}

      <div className="panel stack">
        <div className="row spread">
          <b>Chế độ học</b>
          <button className="btn small-btn" onClick={() => setShowOptions(o => !o)}>⚙ {showOptions ? 'Ẩn tuỳ chọn' : 'Tuỳ chọn'}</button>
        </div>
        {showOptions && <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}><SetupOptions setup={setup} onChange={updateSetup} /></div>}
        <ModeGrid onPick={startMode} disabled={!inFolder.length} />
        {!inFolder.length && <div className="small muted">Thêm từ vào thư mục để bắt đầu học.</div>}
        {inFolder.length > 0 && words.length < 4 && <div className="warn small">Trắc nghiệm cần ít nhất 4 từ để có đủ 4 đáp án; hiện chỉ có {words.length}.</div>}
      </div>

      <div className="panel" style={{ padding: 8 }}>
        <div className="row spread" style={{ padding: '4px 8px' }}>
          <b>{inFolder.length} từ trong thư mục</b>
          <button className="btn small-btn" onClick={() => setAdding(a => !a)}>{adding ? 'Đóng' : '+ Thêm từ'}</button>
        </div>
        {inFolder.length ? (
          <table className="table-2">
            <tbody>
              {inFolder.map(w => (
                <tr key={w.id} className="click" onClick={() => nav(`/word/${w.id}/learn`)}>
                  <td><b>{w.term}</b></td><td>{w.meaning}</td><td><StatePill state={w.state} /></td>
                  <td style={{ width: 40 }}><button className="icon-btn" title="Bỏ khỏi thư mục" aria-label={`Bỏ ${w.term} khỏi thư mục`}
                    onClick={e => { e.stopPropagation(); removeFromFolder(id, [w.id!]); }}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="muted" style={{ padding: 12 }}>Thư mục còn trống. Bấm “+ Thêm từ” để chọn từ.</div>}
      </div>

      {adding && (
        <div className="panel stack">
          <b>Chọn từ để thêm</b>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="text" placeholder="Tìm từ hoặc nghĩa…" value={q} onChange={e => setQ(e.target.value)} />
            <select style={{ width: 220 }} value={deckId} onChange={e => setDeckId(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              <option value="all">Mọi bộ từ</option>
              {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="row spread">
            <label className="row small" style={{ gap: 6 }}>
              <input type="checkbox" checked={allShownPicked} onChange={() => setPicked(p => {
                const n = new Set(p);
                candidates.forEach(w => allShownPicked ? n.delete(w.id!) : n.add(w.id!));
                return n;
              })} /> Chọn tất cả ({candidates.length})
            </label>
            <button className="btn primary" disabled={!picked.size} onClick={addPicked}>Thêm {picked.size || ''} từ vào thư mục</button>
          </div>
          <div className="pick-list">
            {candidates.map(w => (
              <label key={w.id} className="pick-row">
                <input type="checkbox" checked={picked.has(w.id!)} onChange={() => toggle(w.id!)} />
                <b>{w.term}</b><span className="muted">{w.meaning}</span>
              </label>
            ))}
            {!candidates.length && <div className="muted small">Không còn từ nào khớp.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
