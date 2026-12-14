import { useEffect, useRef, useState } from 'react';
import { countMissing, fillWordExamples, missingItems, negativeExamples, removeNegativeExamples, untranslated } from '../lib/examples';
import type { Word } from '../lib/types';

/**
 * Banner on Bộ từ: how many collocations / phrasal verbs / word forms still have no example sentence, how many
 * sentences have no Vietnamese and how many are negative or pessimistic; one button removes the negative ones and
 * fills everything in with warm sentences (one word at a time, can be stopped and resumed).
 */
export function ExampleBackfill({ words }: { words: Word[] }) {
  const [run, setRun] = useState<{ done: number; total: number; added: number; translated: number; removed: number } | null>(null);
  const [msg, setMsg] = useState('');
  const stop = useRef({ stopped: false });
  useEffect(() => () => { stop.current.stopped = true; }, []);
  const missing = countMissing(words);
  if (!run && !missing.words && !msg) return null;

  const start = async () => {
    const todo = words.filter(w => missingItems(w).length || untranslated(w).length || negativeExamples(w).length);
    stop.current = { stopped: false };
    let added = 0, translated = 0, removed = 0;
    setMsg('');
    setRun({ done: 0, total: todo.length, added, translated, removed });
    for (const [i, w] of todo.entries()) {
      if (stop.current.stopped) break;
      removed += await removeNegativeExamples(w.id!).catch(() => 0);
      const r = await fillWordExamples(w.id!, fetch, stop.current).catch(() => ({ added: 0, translated: 0 }));
      added += r.added; translated += r.translated;
      setRun({ done: i + 1, total: todo.length, added, translated, removed });
    }
    const left = stop.current.stopped ? ' Đã dừng, bấm lại để làm tiếp.' : '';
    const gone = removed ? `Đã bỏ ${removed} câu tiêu cực. ` : '';
    setMsg(`${gone}Đã thêm ${added} câu ví dụ và dịch ${translated} câu.${left}`);
    setRun(null);
  };

  return (
    <div className="warn stack" style={{ gap: 8 }}>
      {run ? (
        <>
          <div className="row spread">
            <span>Đang bổ sung câu ví dụ… {run.done}/{run.total} từ · thêm {run.added} câu, dịch {run.translated} câu{run.removed > 0 && <>, bỏ {run.removed} câu tiêu cực</>}</span>
            <button className="btn" onClick={() => { stop.current.stopped = true; }}>Dừng</button>
          </div>
          <div className="progress" style={{ margin: 0 }}><div style={{ width: `${(run.done / Math.max(1, run.total)) * 100}%` }} /></div>
        </>
      ) : (
        <div className="row spread">
          <span>
            {missing.words > 0
              ? <>{missing.items > 0 && <>{missing.items} collocation / phrasal verb / dạng từ chưa có câu ví dụ</>}{missing.items > 0 && missing.translations > 0 && ', '}
                {missing.translations > 0 && <>{missing.translations} câu ví dụ chưa có tiếng Việt</>}
                {(missing.items > 0 || missing.translations > 0) && missing.negative > 0 && ', '}
                {missing.negative > 0 && <>{missing.negative} câu ví dụ mang ý tiêu cực sẽ được thay bằng câu tích cực</>} ({missing.words} từ).</>
              : msg}
            {missing.words > 0 && msg && <span className="small"> {msg}</span>}
          </span>
          {missing.words > 0 && <button className="btn primary" onClick={start}>Tự bổ sung câu ví dụ</button>}
        </div>
      )}
    </div>
  );
}
