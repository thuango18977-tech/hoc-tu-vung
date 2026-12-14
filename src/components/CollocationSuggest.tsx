import { useEffect, useRef, useState } from 'react';
import { FramedPhrase, frameNow } from './Frame';
import { framedText } from '../lib/frames';
import { fetchExample, fetchSuggestions, mapLimit, translateVi, type Suggestion } from '../lib/suggest';
import type { Collocation, Example } from '../lib/types';
import { senseScore } from '../lib/sense';
import { Speak } from './ui';

/** `vi`: machine translation of the phrase; `fit`: whether the phrase (or its sentence) shows the word's meaning. */
interface Item extends Suggestion { example?: Example | null; picking?: boolean; vi?: string }

/** Whether the phrase's translation or its sentence's translation shows the meaning; null when neither can tell. */
export function phraseFit(it: { vi?: string; example?: Example | null }, meaning: string): 0 | 1 | 2 | null {
  const scores = [senseScore(it.vi ?? '', [meaning]), senseScore(it.example?.vi ?? '', [meaning])];
  return scores.includes(2) ? 2 : scores.includes(1) ? 1 : scores.every(v => v === null) ? null : 0;
}

interface Props {
  term: string;
  picked: string[];
  onPick: (c: Collocation, ex: Example | null) => void;
  autoLoad?: boolean;
  /** The word's chosen meaning: suggestions that show another sense are put aside. */
  meaning?: string;
}

/** Shows common collocations for `term` (with real example sentences) for the user to pick from. */
export default function CollocationSuggest({ term, picked, onPick, autoLoad, meaning = '' }: Props) {
  const [others, setOthers] = useState(false);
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
      // For each phrase: a sentence and a translation, then whether either carries the word's meaning
      // ("bank account" → "tài khoản ngân hàng" fits bank = ngân hàng; "river bank" → "bờ sông" does not).
      await mapLimit(s, 4, async x => {
        const [example, vi] = await Promise.all([fetchExample(x.phrase), translateVi(framedText(x.phrase, frameNow(x.phrase)))]);
        return { example, vi } as const;
      }, (r, i) => {
        if (id === run.current) setItems(cur => cur && cur.map((it, j) => j === i ? { ...it, ...r } : it));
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
    const [meaning, vi] = await Promise.all([it.vi ? Promise.resolve(it.vi) : translateVi(framedText(it.phrase, frameNow(it.phrase))), ex && !ex.vi ? translateVi(ex.en) : Promise.resolve(ex?.vi ?? '')]);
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
      {!meaning.trim() && <div className="muted small">Chọn nghĩa của từ ở phần Từ điển trước: gợi ý sẽ đi theo nghĩa đó.</div>}
      {items && items.length > 0 && (() => {
        const off = (it: Item) => !!meaning.trim() && it.vi !== undefined && phraseFit(it, meaning) === 0;
        const hidden = items.filter(off).length;
        return (<>
        <ul className="suggest-list">
          {items.map((it, i) => {
            if (off(it) && !others) return null;
            const done = pickedSet.has(it.phrase.toLowerCase());
            return (
              <li key={it.phrase} className={done ? 'done' : ''}>
                <div className="suggest-main">
                  <div><FramedPhrase phrase={it.phrase} /> <Speak text={it.phrase} /></div>
                  {it.example === undefined && <div className="muted small">đang tìm câu ví dụ…</div>}
                  {it.example === null && <div className="muted small">chưa có câu ví dụ</div>}
                  {it.vi && <div className="small">{it.vi}{off(it) && <span className="sense-off"> · có thể là nghĩa khác của “{term.trim()}”</span>}</div>}
                  {it.example && <div className="small">{it.example.en}{it.example.vi && <span className="muted"> · {it.example.vi}</span>}</div>}
                </div>
                <button className={`btn ${done ? '' : 'primary'}`} disabled={done || it.picking} onClick={() => pick(i)}>
                  {done ? '✓ Đã chọn' : it.picking ? 'Đang dịch…' : '+ Chọn'}
                </button>
              </li>
            );
          })}
        </ul>
        {hidden > 0 && <button className="link-btn small" onClick={() => setOthers(!others)}>{others ? 'Ẩn cụm thuộc nghĩa khác' : `Hiện thêm ${hidden} cụm có thể thuộc nghĩa khác`}</button>}
        </>);
      })()}
      <div className="muted tiny">Nguồn: Datamuse (cụm từ hay gặp), Tatoeba (câu ví dụ), Google Dịch hoặc MyMemory (dịch máy, nên xem lại nghĩa).</div>
    </div>
  );
}
