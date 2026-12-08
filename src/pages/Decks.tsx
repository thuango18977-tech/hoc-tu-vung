import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../lib/db';
import { STATE_LABEL, StatePill } from '../components/ui';
import type { WordState } from '../lib/types';

const STATES: WordState[] = ['new', 'remembering', 'practicing', 'mastered'];

export default function Decks() {
  const nav = useNavigate();
  const [deckId, setDeckId] = useState<number | 'all'>('all');
  const [state, setState] = useState<WordState | 'all' | 'missing'>('all');
  const [q, setQ] = useState('');
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const words = useLiveQuery(() => db.words.toArray(), []);
  if (!decks || !words) return null;
  if (!decks.length) return <div><h1>Bộ từ</h1><div className="panel">Chưa có bộ từ nào. <Link to="/import">Nhập bộ từ đầu tiên</Link> hoặc <Link to="/word/new">thêm từng từ</Link>.</div></div>;

  const query = q.trim().toLowerCase();
  const shown = words.filter(w =>
    (deckId === 'all' || w.deckId === deckId) &&
    (state === 'all' || (state === 'missing' ? w.collocations.length === 0 : w.state === state)) &&
    (!query || w.term.toLowerCase().includes(query) || w.meaning.toLowerCase().includes(query)));
  const missing = words.filter(w => w.collocations.length === 0 && (deckId === 'all' || w.deckId === deckId)).length;
  const deckName = new Map(decks.map(d => [d.id!, d.name]));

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
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input type="text" placeholder="Tìm từ hoặc nghĩa…" value={q} onChange={e => setQ(e.target.value)} />
        <select style={{ width: 220 }} value={state} onChange={e => setState(e.target.value as typeof state)}>
          <option value="all">Mọi trạng thái</option>
          {STATES.map(s => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}
          <option value="missing">Thiếu collocation</option>
        </select>
      </div>
      <div className="panel" style={{ padding: 8 }}>
        <table>
          <thead><tr><th>Từ</th><th>Nghĩa</th><th>Collocation</th><th>Trạng thái</th>{deckId === 'all' && <th>Bộ</th>}</tr></thead>
          <tbody>
            {shown.map(w => (
              <tr key={w.id} className="click" onClick={() => nav(`/word/${w.id}`)}>
                <td><b>{w.term}</b></td>
                <td>{w.meaning}</td>
                <td className="small">{w.collocations.length ? w.collocations.map(c => c.phrase).join(', ') : <span style={{ color: 'var(--bad)' }}>thiếu collocation</span>}</td>
                <td><StatePill state={w.state} /></td>
                {deckId === 'all' && <td className="small muted">{deckName.get(w.deckId)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <div className="muted" style={{ padding: 12 }}>Không có từ nào khớp.</div>}
      </div>
    </div>
  );
}
