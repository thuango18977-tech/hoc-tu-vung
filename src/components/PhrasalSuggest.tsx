import { useEffect, useRef, useState } from 'react';
import { fetchExample, mapLimit, translateVi } from '../lib/suggest';
import { fetchPhrasal, verbsOf, type PhrasalSuggestion } from '../lib/phrasal';
import type { Collocation, Example, WordForm } from '../lib/types';
import { Speak } from './ui';

interface Item extends PhrasalSuggestion { example?: Example | null; picking?: boolean }

/** Phrasal verbs of the word (and of its verb forms); a picked one is added to the word's collocations. */
export default function PhrasalSuggest({ term, forms, picked, onPick }: {
  term: string; forms?: WordForm[]; picked: string[]; onPick: (c: Collocation, ex: Example | null) => void;
}) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const run = useRef(0);
  const verbs = verbsOf(term, forms).join(',');

  useEffect(() => {
    const id = ++run.current;
    setItems(null); setStatus('idle');
    if (!verbs) return;
    const t = setTimeout(async () => {
      setStatus('loading');
      try {
        const s: Item[] = await fetchPhrasal(term, forms);
        if (id !== run.current) return;
        setItems(s); setStatus('idle');
        await mapLimit(s, 3, x => fetchExample(x.phrase), (ex, i) => {
          if (id === run.current) setItems(cur => cur && cur.map((it, j) => (j === i ? { ...it, example: ex } : it)));
        });
      } catch { if (id === run.current) setStatus('error'); }
    }, 800);
    return () => clearTimeout(t);
    // Reload only when the word's verbs change, so picking one does not hide the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verbs]);

  if (!verbs || (items && !items.length && status === 'idle')) return null;
  const pickedSet = new Set(picked.map(p => p.trim().toLowerCase()));
  const pick = async (i: number) => {
    const it = items![i];
    setItems(cur => cur && cur.map((x, j) => (j === i ? { ...x, picking: true } : x)));
    const ex = it.example ?? null;
    const [meaning, vi] = await Promise.all([
      it.meaning ? Promise.resolve(it.meaning) : translateVi(it.phrase),
      ex && !ex.vi ? translateVi(ex.en) : Promise.resolve(ex?.vi ?? ''),
    ]);
    onPick({ phrase: it.phrase, meaning }, ex ? { en: ex.en, vi } : null);
    setItems(cur => cur && cur.map((x, j) => (j === i ? { ...x, picking: false } : x)));
  };

  return (
    <div className="suggest">
      <b className="small">Gợi ý phrasal verb cho “{verbs.split(',').join('”, “')}”</b>
      {status === 'loading' && <div className="muted small">Đang tìm phrasal verb…</div>}
      {status === 'error' && <div className="warn small">Không tải được gợi ý (cần kết nối mạng).</div>}
      {items && items.length > 0 && (
        <ul className="suggest-list">
          {items.map((it, i) => {
            const done = pickedSet.has(it.phrase);
            return (
              <li key={it.phrase} className={done ? 'done' : ''}>
                <div className="suggest-main">
                  <div><b>{it.phrase}</b> <Speak text={it.phrase} />{it.meaning && <span className="muted small"> · {it.meaning}</span>}</div>
                  {it.example === undefined && <div className="muted small">đang tìm câu ví dụ…</div>}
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
      <div className="muted tiny">Phrasal verb được thêm vào danh sách collocation của từ. Nguồn: danh sách phrasal verb thông dụng, Datamuse, Tatoeba.</div>
    </div>
  );
}
