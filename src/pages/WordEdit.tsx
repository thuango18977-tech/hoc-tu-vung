import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { StatePill } from '../components/ui';
import type { Word } from '../lib/types';

export default function WordEdit() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const [w, setW] = useState<Word | null>(null);
  const [saved, setSaved] = useState(false);
  const attempts = useLiveQuery(() => db.attempts.where('wordId').equals(id).reverse().sortBy('at'), [id]);
  useEffect(() => { db.words.get(id).then(x => setW(x ?? null)); }, [id]);
  if (!w) return null;

  const set = (patch: Partial<Word>) => { setW({ ...w, ...patch }); setSaved(false); };
  const save = async () => {
    await db.words.put({
      ...w, term: w.term.trim(), termKey: w.term.trim().toLowerCase(), meaning: w.meaning.trim(),
      collocations: w.collocations.filter(c => c.phrase.trim()),
      examples: w.examples.filter(e => e.en.trim()),
    });
    setSaved(true);
  };
  const remove = async () => {
    if (!confirm(`Xóa từ "${w.term}" và toàn bộ lịch sử học của nó?`)) return;
    await db.transaction('rw', db.words, db.attempts, db.reviews, async () => {
      await db.words.delete(id);
      await db.attempts.where('wordId').equals(id).delete();
      await db.reviews.where('wordId').equals(id).delete();
    });
    nav('/decks');
  };

  return (
    <div className="stack">
      <div className="row spread"><h1 style={{ margin: 0 }}>Sửa từ</h1><StatePill state={w.state} /></div>
      <div className="panel stack">
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <label style={{ flex: 2 }}>Từ<input type="text" value={w.term} onChange={e => set({ term: e.target.value })} /></label>
          <label style={{ flex: 1 }}>IPA<input type="text" value={w.ipa ?? ''} onChange={e => set({ ipa: e.target.value })} /></label>
          <label style={{ flex: 1 }}>Từ loại<input type="text" value={w.pos ?? ''} onChange={e => set({ pos: e.target.value })} /></label>
        </div>
        <label>Nghĩa<input type="text" value={w.meaning} onChange={e => set({ meaning: e.target.value })} /></label>

        <h2>Collocation</h2>
        {w.collocations.map((c, i) => (
          <div className="row" style={{ flexWrap: 'nowrap' }} key={i}>
            <input type="text" placeholder="cụm tiếng Anh" value={c.phrase} onChange={e => set({ collocations: w.collocations.map((x, j) => j === i ? { ...x, phrase: e.target.value } : x) })} />
            <input type="text" placeholder="nghĩa" value={c.meaning} onChange={e => set({ collocations: w.collocations.map((x, j) => j === i ? { ...x, meaning: e.target.value } : x) })} />
            <button className="icon-btn" aria-label="Xóa" onClick={() => set({ collocations: w.collocations.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <div><button className="btn" onClick={() => set({ collocations: [...w.collocations, { phrase: '', meaning: '' }] })}>+ Thêm collocation</button></div>

        <h2>Ví dụ</h2>
        {w.examples.map((x, i) => (
          <div className="row" style={{ flexWrap: 'nowrap' }} key={i}>
            <input type="text" placeholder="câu tiếng Anh" value={x.en} onChange={e => set({ examples: w.examples.map((y, j) => j === i ? { ...y, en: e.target.value } : y) })} />
            <input type="text" placeholder="dịch" value={x.vi} onChange={e => set({ examples: w.examples.map((y, j) => j === i ? { ...y, vi: e.target.value } : y) })} />
            <button className="icon-btn" aria-label="Xóa" onClick={() => set({ examples: w.examples.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <div><button className="btn" onClick={() => set({ examples: [...w.examples, { en: '', vi: '' }] })}>+ Thêm ví dụ</button></div>

        <div className="row spread" style={{ marginTop: 20 }}>
          <button className="btn bad" onClick={remove}>Xóa từ</button>
          <div className="row">{saved && <span className="muted small">Đã lưu</span>}<button className="btn" onClick={() => nav(-1)}>Quay lại</button><button className="btn primary" onClick={save}>Lưu</button></div>
        </div>
      </div>

      <h2>Câu bạn đã tự đặt</h2>
      <div className="panel">
        {attempts?.length ? attempts.map(a => (
          <div key={a.id} className="ex">
            <div>{a.text}</div>
            <div className="small muted">{a.mode === 'write' ? 'Viết' : 'Nói'} · {a.phrase} · {a.day} · <span style={{ color: a.correct ? 'var(--good)' : 'var(--bad)' }}>{a.correct ? 'dùng đúng' : 'chưa đúng'}</span></div>
          </div>
        )) : <div className="muted">Chưa có câu nào.</div>}
      </div>
    </div>
  );
}
