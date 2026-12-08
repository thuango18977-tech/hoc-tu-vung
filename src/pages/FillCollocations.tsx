import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import CollocationSuggest from '../components/CollocationSuggest';
import { addPicked } from '../lib/suggest';
import { Speak } from '../components/ui';

/** Walks through words that have no collocation yet so the user can pick suggestions for each. */
export default function FillCollocations() {
  const [search] = useSearchParams();
  const deckId = Number(search.get('deck')) || 0;
  const [queue, setQueue] = useState<number[] | null>(null);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    db.words.toArray().then(ws => setQueue(ws
      .filter(w => w.collocations.length === 0 && (!deckId || w.deckId === deckId))
      .sort((a, b) => a.createdAt - b.createdAt).map(w => w.id!)));
  }, [deckId]);
  const wordId = queue?.[pos];
  const w = useLiveQuery(() => wordId === undefined ? undefined : db.words.get(wordId), [wordId]);

  if (!queue) return null;
  if (!queue.length) return <div className="stack"><h1>Bổ sung collocation</h1><div className="panel">Mọi từ đều đã có collocation. <Link to="/decks">Về Bộ từ</Link></div></div>;
  if (pos >= queue.length) return <div className="stack"><h1>Bổ sung collocation</h1><div className="panel">Xong {queue.length} từ! <Link to="/decks">Về Bộ từ</Link> · <Link to="/">Học ngay</Link></div></div>;
  if (!w) return null;

  return (
    <div className="stack">
      <div className="row spread"><h1 style={{ margin: 0 }}>Bổ sung collocation</h1><span className="muted">{pos + 1} / {queue.length}</span></div>
      <div className="progress"><div style={{ width: `${(pos / queue.length) * 100}%` }} /></div>
      <div className="panel stack">
        <div className="row spread">
          <div><span style={{ fontSize: 26, fontWeight: 700 }}>{w.term}</span> <Speak text={w.term} /> <span className="muted">— {w.meaning}</span></div>
          <Link className="small" to={`/word/${w.id}`}>Sửa chi tiết</Link>
        </div>
        <CollocationSuggest key={w.id} term={w.term} picked={w.collocations.map(c => c.phrase)} autoLoad
          onPick={async (c, ex) => {
            await db.transaction('rw', db.words, async () => {
              const stored = await db.words.get(w.id!);
              if (stored) await db.words.update(w.id!, addPicked(stored, c, ex));
            });
          }} />
        {w.collocations.length > 0 && (
          <div className="small">Đã chọn: {w.collocations.map(c => <span key={c.phrase}><b>{c.phrase}</b>{c.meaning && <span className="muted"> ({c.meaning})</span>}; </span>)}</div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {pos > 0 && <button className="btn" onClick={() => setPos(pos - 1)}>← Từ trước</button>}
          <button className="btn primary" onClick={() => setPos(pos + 1)}>{w.collocations.length ? 'Từ tiếp →' : 'Bỏ qua →'}</button>
        </div>
      </div>
      <div className="muted small">Mẹo: chọn 2–4 cụm hay dùng nhất cho mỗi từ. Nghĩa tiếng Việt là dịch máy, bạn có thể sửa ở “Sửa chi tiết”.</div>
    </div>
  );
}
