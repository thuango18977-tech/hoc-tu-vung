import { useMemo, useState, type SyntheticEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../lib/db';
import { addToFolder, createFolder } from '../lib/folders';
import { STATE_LABEL, StatePill } from '../components/ui';
import { toggleStar } from '../lib/actions';
import { speak } from '../lib/speech';
import { LEVELS } from '../lib/cefr';
import { ExampleBackfill } from '../components/ExampleBackfill';
import { openIssues } from './SenseCheck';
import type { CefrLevel, Word, WordState } from '../lib/types';
import { warmExamples } from '../lib/tone';

const STATES: WordState[] = ['new', 'remembering', 'practicing', 'mastered'];

export default function Decks() {
  const nav = useNavigate();
  const [deckId, setDeckId] = useState<number | 'all'>('all');
  const [state, setState] = useState<WordState | 'all' | 'missing' | 'starred'>('all');
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<CefrLevel | 'all' | 'none'>('all');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState<string>('');
  const [newFolder, setNewFolder] = useState('');
  const [msg, setMsg] = useState('');
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const folders = useLiveQuery(() => db.folders.orderBy('name').toArray(), []);
  const words = useLiveQuery(() => db.words.toArray(), []);
  if (!decks || !words || !folders) return null;
  if (!decks.length) return <div><h1>Bộ từ</h1><div className="panel">Chưa có bộ từ nào. <Link to="/import">Nhập bộ từ đầu tiên</Link> hoặc <Link to="/word/new">thêm từng từ</Link>.</div></div>;

  const query = q.trim().toLowerCase();
  const shown = words.filter(w =>
    (deckId === 'all' || w.deckId === deckId) &&
    (level === 'all' || (level === 'none' ? !w.level : w.level === level)) &&
    (state === 'all' || (state === 'missing' ? w.collocations.length === 0 : state === 'starred' ? !!w.starred : w.state === state)) &&
    (!query || w.term.toLowerCase().includes(query) || w.meaning.toLowerCase().includes(query)));
  const missing = words.filter(w => w.collocations.length === 0 && (deckId === 'all' || w.deckId === deckId)).length;
  const deckName = new Map(decks.map(d => [d.id!, d.name]));
  const allShownPicked = shown.length > 0 && shown.every(w => picked.has(w.id!));
  const togglePick = (id: number) => setPicked(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setPicked(p => { const n = new Set(p); shown.forEach(w => allShownPicked ? n.delete(w.id!) : n.add(w.id!)); return n; });
  const folderTarget = target || (folders[0] ? String(folders[0].id) : 'new');
  const addPicked = async () => {
    try {
      const fid = folderTarget === 'new' ? await createFolder(newFolder) : Number(folderTarget);
      await addToFolder(fid, [...picked]);
      const name = folderTarget === 'new' ? newFolder.trim() : folders.find(f => f.id === fid)?.name;
      setMsg(`Đã thêm ${picked.size} từ vào thư mục "${name}".`);
      setPicked(new Set()); setNewFolder(''); setTarget(String(fid));
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <div className="stack">
      <div className="row spread">
        <h1 style={{ margin: 0 }}>Bộ từ</h1>
        <button className="btn primary" onClick={() => nav(`/word/new${deckId === 'all' ? '' : `?deck=${deckId}`}`)}>+ Thêm từ</button>
      </div>
      {missing > 0 && (
        <div className="warn row spread">
          <span>{missing} từ{deckId === 'all' ? '' : ' trong bộ này'} chưa có collocation.</span>
          <Link className="btn primary" to={`/fill${deckId === 'all' ? '' : `?deck=${deckId}`}`}>Chọn collocation gợi ý</Link>
        </div>
      )}
      <ExampleBackfill words={words} />
      <SenseBanner words={words} />
      <div className="row">
        {decks.map(d => {
          const ws = words.filter(w => w.deckId === d.id);
          return (
            <button key={d.id} className={`btn ${deckId === d.id ? 'primary' : ''}`} onClick={() => setDeckId(deckId === d.id ? 'all' : d.id!)}>
              {d.name} <span className="small">({ws.length})</span>
            </button>
          );
        })}
      </div>
      <div className="row filter-row">
        <input type="text" placeholder="Tìm từ hoặc nghĩa…" value={q} onChange={e => setQ(e.target.value)} />
        <select className="filter-state" value={state} onChange={e => setState(e.target.value as typeof state)}>
          <option value="all">Mọi trạng thái</option>
          {STATES.map(s => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}
          <option value="missing">Thiếu collocation</option>
          <option value="starred">★ Đã đánh dấu sao</option>
        </select>
        <select className="filter-level" aria-label="Lọc theo cấp độ" value={level} onChange={e => setLevel(e.target.value as typeof level)}>
          <option value="all">Mọi cấp độ</option>
          {LEVELS.map(l => <option key={l} value={l}>{l} ({words.filter(w => w.level === l && (deckId === 'all' || w.deckId === deckId)).length})</option>)}
          <option value="none">Chưa rõ cấp</option>
        </select>
      </div>
      {picked.size > 0 && (
        <div className="bulk row" style={{ flexWrap: 'nowrap' }}>
          <b style={{ whiteSpace: 'nowrap' }}>Đã chọn {picked.size} từ</b>
          <select value={folderTarget} onChange={e => setTarget(e.target.value)} aria-label="Thư mục đích">
            {folders.map(f => <option key={f.id} value={f.id}>📁 {f.name}</option>)}
            <option value="new">+ Thư mục mới…</option>
          </select>
          {folderTarget === 'new' && <input type="text" placeholder="Tên thư mục" value={newFolder} onChange={e => setNewFolder(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addPicked(); }} />}
          <button className="btn primary" style={{ whiteSpace: 'nowrap' }} disabled={folderTarget === 'new' && !newFolder.trim()} onClick={addPicked}>Thêm vào thư mục</button>
          <button className="btn" style={{ whiteSpace: 'nowrap' }} onClick={() => setPicked(new Set())}>Bỏ chọn</button>
        </div>
      )}
      {msg && <div className="small row spread"><span>{msg}</span><button className="link-btn" onClick={() => setMsg('')}>Ẩn</button></div>}
      <div className="row spread small muted" style={{ padding: '0 4px' }}>
        <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" aria-label="Chọn tất cả" checked={allShownPicked} onChange={toggleAll} /> Chọn tất cả
        </label>
        <span>{shown.length} từ</span>
      </div>
      <div className="word-list">
        {shown.map(w => (
          <WordCard key={w.id} w={w} picked={picked.has(w.id!)} deck={deckId === 'all' ? deckName.get(w.deckId) : undefined}
            onPick={() => togglePick(w.id!)} onOpen={() => nav(`/word/${w.id}/learn`)} />
        ))}
        {!shown.length && <div className="panel muted">Không có từ nào khớp.</div>}
      </div>
    </div>
  );
}

/** Small coloured CEFR tag: green for A, blue for B, purple for C. */
export function LevelBadge({ level, manual }: { level: CefrLevel; manual?: boolean }) {
  return <span className={`cefr cefr-${level[0].toLowerCase()}`} title={`Cấp độ ${level}${manual ? ' (bạn đặt)' : ' (tự động theo CEFR-J/Octanove)'}`}>{level}</span>;
}

const StarIcon = ({ on }: { on: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z" />
  </svg>
);
const SpeakerIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a10 10 0 0 1 0 14" />
  </svg>
);

/** One word as a card: term + "pos - /ipa/ - synonyms" on the left, meaning + example on the right. */
function WordCard({ w, picked, deck, onPick, onOpen }: { w: Word; picked: boolean; deck?: string; onPick: () => void; onOpen: () => void }) {
  const ipa = w.ipa?.trim();
  const sub = [w.pos?.trim(), ipa && (ipa.startsWith('/') || ipa.startsWith('[') ? ipa : `/${ipa}/`), w.synonyms?.slice(0, 3).join('; ')].filter(Boolean).join(' - ');
  const example = warmExamples(w)[0]?.en;
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  return (
    <div className={`word-card${picked ? ' picked' : ''}`} role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(); }}>
      <input type="checkbox" className="word-pick" aria-label={`Chọn ${w.term}`} checked={picked} onClick={stop} onChange={onPick} />
      <div className="word-left">
        <div className="word-term">{w.term} {w.state !== 'new' && <StatePill state={w.state} />}</div>
        {(sub || w.level) && <div className="word-sub">{w.level && <LevelBadge level={w.level} manual={!!w.levelManual} />}{sub}</div>}
        {deck && <div className="word-sub tiny">{deck}</div>}
      </div>
      <div className="word-right">
        <div className="word-meaning">{w.meaning}</div>
        {example && <div className="word-example">{example}</div>}
        {!w.collocations.length && <div className="tiny" style={{ color: 'var(--bad)' }}>thiếu collocation</div>}
      </div>
      <div className="word-actions" onClick={stop}>
        <button className={`word-icon star${w.starred ? ' on' : ''}`} title={w.starred ? 'Bỏ đánh dấu' : 'Đánh dấu sao'} aria-label={w.starred ? 'Bỏ đánh dấu' : 'Đánh dấu sao'}
          aria-pressed={!!w.starred} onClick={() => toggleStar(w.id!)}><StarIcon on={!!w.starred} /></button>
        <button className="word-icon" title="Phát âm" aria-label={`Phát âm ${w.term}`} onClick={() => speak(w.term)}><SpeakerIcon /></button>
      </div>
    </div>
  );
}

/** How many saved meanings / example sentences look wrong by the free sense rules, with a link to review them. */
function SenseBanner({ words }: { words: Word[] }) {
  const n = useMemo(() => openIssues(words).reduce((k, x) => k + x.issues.length, 0), [words]);
  if (!n) return null;
  return (
    <div className="warn row spread">
      <span>{n} nghĩa / câu ví dụ có thể sai nghĩa.</span>
      <Link className="btn primary" to="/check">Kiểm tra nghĩa</Link>
    </div>
  );
}
