import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MODE_LABEL, type Direction, type DrillMode } from '../../lib/drill';
import { saveTodayPicks, setPicked } from '../../lib/todaypicks';
import { DIR_LABEL } from '../drill/DrillRunner';
import type { Folder, Word } from '../../lib/types';

const MODES: DrillMode[] = ['combo', 'quiz', 'type', 'flashcard'];
const SHOW_MAX = 200;

export interface PickPractice { mode: DrillMode; dir: Direction }

/**
 * "Từ luyện hôm nay" on the Hôm nay page: the words picked for today (as chips),
 * a picker over all words (search + folder filter) and a button to practise them.
 */
export default function TodayPicks({ words, folders, picks, onStart }: {
  words: Word[]; folders: Folder[]; picks: number[]; onStart: (p: PickPractice) => void;
}) {
  const [open, setOpen] = useState(picks.length === 0);
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const [mode, setMode] = useState<DrillMode>('combo');
  const [dir, setDir] = useState<Direction>('en');

  const byId = useMemo(() => new Map(words.map(w => [w.id!, w])), [words]);
  const picked = picks.map(id => byId.get(id)).filter((w): w is Word => !!w);
  const pickSet = new Set(picked.map(w => w.id!));

  const query = q.trim().toLowerCase();
  const shown = useMemo(() => words
    .filter(w => (!folder || w.folderIds?.includes(Number(folder))) &&
      (!query || w.term.toLowerCase().includes(query) || w.meaning.toLowerCase().includes(query)))
    .sort((a, b) => a.term.localeCompare(b.term)), [words, folder, query]);
  const allShownPicked = shown.length > 0 && shown.every(w => pickSet.has(w.id!));
  const quizNeedsMore = (mode === 'quiz' || mode === 'combo') && words.length < 4;

  return (
    <div className="panel stack today-picks">
      <div className="row spread">
        <div>
          <h2 style={{ margin: 0 }}>🎯 Từ luyện hôm nay</h2>
          <div className="muted small">Chọn các từ trong Bộ từ để luyện trong ngày. Danh sách tự làm mới sang ngày mai.</div>
        </div>
        <button className={`btn ${open ? '' : 'primary'}`} onClick={() => setOpen(o => !o)}>{open ? 'Xong' : '+ Chọn từ'}</button>
      </div>

      {picked.length > 0 ? (
        <>
          <div className="chips" aria-label="Từ đã chọn">
            {picked.map(w => (
              <span key={w.id} className="chip pick-chip">
                <Link to={`/word/${w.id}/learn`} title={w.meaning}>{w.term}</Link>
                <button className="x" aria-label={`Bỏ ${w.term}`} onClick={() => setPicked([w.id!], false)}>×</button>
              </span>
            ))}
            <button className="link-btn small" onClick={() => saveTodayPicks([])}>Bỏ hết</button>
          </div>
          <div>
            <div className="field-label">Chế độ</div>
            <div className="seg">{MODES.map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>)}</div>
          </div>
          <div>
            <div className="field-label">Hướng</div>
            <div className="seg">{(Object.keys(DIR_LABEL) as Direction[]).map(d => <button key={d} className={dir === d ? 'on' : ''} onClick={() => setDir(d)}>{DIR_LABEL[d]}</button>)}</div>
          </div>
          {quizNeedsMore && <div className="warn small">Cần ít nhất 4 từ trong Bộ từ để có đủ 4 đáp án.</div>}
          <div className="row">
            <button className="btn primary big" onClick={() => onStart({ mode, dir })}>Luyện {picked.length} từ đã chọn</button>
          </div>
        </>
      ) : !open && <div className="muted small">Chưa chọn từ nào cho hôm nay.</div>}

      {open && (
        <div className="stack pick-box">
          <div className="row filter-row">
            <input type="search" placeholder="Tìm từ hoặc nghĩa…" aria-label="Tìm từ để chọn" value={q} onChange={e => setQ(e.target.value)} />
            <select aria-label="Lọc theo thư mục" value={folder} onChange={e => setFolder(e.target.value)}>
              <option value="">Tất cả từ ({words.length})</option>
              {folders.map(f => <option key={f.id} value={f.id}>📁 {f.name}</option>)}
            </select>
          </div>
          <div className="row spread small muted" style={{ padding: '0 4px' }}>
            <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
              <input type="checkbox" checked={allShownPicked} disabled={!shown.length}
                onChange={() => setPicked(shown.map(w => w.id!), !allShownPicked)} />
              {allShownPicked ? 'Bỏ chọn' : 'Chọn'} tất cả {shown.length} từ đang hiện
            </label>
            <span>Đã chọn <b>{picked.length}</b></span>
          </div>
          <div className="pick-list" role="list">
            {shown.slice(0, SHOW_MAX).map(w => {
              const on = pickSet.has(w.id!);
              return (
                <label key={w.id} role="listitem" className={`pick-row${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => setPicked([w.id!], !on)} aria-label={`Chọn ${w.term}`} />
                  <span className="pick-term">{w.term}{w.level && <span className="tiny muted"> · {w.level}</span>}</span>
                  <span className="pick-meaning">{w.meaning}</span>
                </label>
              );
            })}
            {!shown.length && <div className="muted small" style={{ padding: 12 }}>Không có từ nào khớp.</div>}
            {shown.length > SHOW_MAX && <div className="muted small" style={{ padding: 12 }}>Còn {shown.length - SHOW_MAX} từ nữa, gõ để tìm hoặc lọc theo thư mục.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
