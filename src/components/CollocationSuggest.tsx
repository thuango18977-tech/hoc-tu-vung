import { useEffect, useRef, useState } from 'react';
import { fetchExample, fetchSuggestions, mapLimit, translateVi, type Suggestion } from '../lib/suggest';
import type { Collocation, Example } from '../lib/types';
import { Speak } from './ui';

interface Item extends Suggestion { example?: Example | null; picking?: boolean }

interface Props {
  term: string;
  picked: string[];
  onPick: (c: Collocation, ex: Example | null) => void;
  autoLoad?: boolean;
}

/** Shows common collocations for `term` (with real example sentences) for the user to pick from. */
export default function CollocationSuggest({ term, picked, onPick, autoLoad }: Props) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const run = useRef(0);
  const key = term.trim().toLowerCase();
  const auto = useRef(autoLoad);
  auto.current = autoLoad;

  const load = async () => {
    if (!key) return;
    const id = ++run.current;
    setStatus('loading'); setItems(null);
    try {
      const s: Item[] = await fetchSuggestions(term);
      if (id !== run.current) return;
      setItems(s); setStatus('idle');
      await mapLimit(s, 5, x => fetchExample(x.phrase), (ex, i) => {
        if (id === run.current) setItems(cur => cur && cur.map((it, j) => j === i ? { ...it, example: ex } : it));
      });
    } catch {
      if (id === run.current) setStatus('error');
    }
  };

  useEffect(() => {
    run.current++; setItems(null); setStatus('idle');
    if (!auto.current || !key) return;
    const t = setTimeout(load, 700);
    return () => clearTimeout(t);
    // Only the term triggers a reload: picking a suggestion must not hide the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pick = async (i: number) => {
    const it = items![i];
    setItems(cur => cur && cur.map((x, j) => j === i ? { ...x, picking: true } : x));
    const ex = it.example ?? null;
    const [meaning, vi] = await Promise.all([translateVi(it.phrase), ex && !ex.vi ? translateVi(ex.en) : Promise.resolve(ex?.vi ?? '')]);
    onPick({ phrase: it.phrase, meaning }, ex ? { en: ex.en, vi } : null);
    setItems(cur => cur && cur.map((x, j) => j === i ? { ...x, picking: false } : x));
  };

  const pickedSet = new Set(picked.map(p => p.trim().toLowerCase()));

  if (!key) return null;
  return (
    <div className="suggest">
      <div className="row spread">
        <b className="small">Gợi ý collocation cho “{term.trim()}”</b>
        <button className="btn small-btn" onClick={load} disabled={status === 'loading'}>{items ? 'Tải lại' : 'Gợi ý'}</button>
      </div>
      {status === 'loading' && <div className="muted small">Đang tìm các cụm từ hay đi cùng…</div>}
      {status === 'error' && <div className="warn small">Không tải được gợi ý (cần kết nối mạng). Bạn vẫn có thể tự nhập bên dưới.</div>}
      {items && !items.length && <div className="muted small">Không tìm thấy gợi ý cho từ này. Hãy tự nhập collocation.</div>}
      {items && items.length > 0 && (
        <ul className="suggest-list">
          {items.map((it, i) => {
            const done = pickedSet.has(it.phrase.toLowerCase());
            return (
              <li key={it.phrase} className={done ? 'done' : ''}>
                <div className="suggest-main">
                  <div><b>{it.phrase}</b> <Speak text={it.phrase} /></div>
                  {it.example === undefined && <div className="muted small">đang tìm câu ví dụ…</div>}
                  {it.example === null && <div className="muted small">chưa có câu ví dụ</div>}
                  {it.example && <div className="small">{it.example.en}{it.example.vi && <span className="muted"> · {it.example.vi}</span>}</div>}
                </div>
                <button className={`btn ${done ? '' : 'primary'}`} disabled={done || it.picking} onClick={() => pick(i)}>
                  {done ? '✓ Đã chọn' : it.picking ? 'Đang dịch…' : '+ Chọn'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="muted tiny">Nguồn: Datamuse (cụm từ hay gặp), Tatoeba (câu ví dụ), Google Dịch hoặc MyMemory (dịch máy, nên xem lại nghĩa).</div>
    </div>
  );
}
