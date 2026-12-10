import { useEffect, useRef, useState } from 'react';
import { speak } from '../../lib/speech';
import type { QuizQuestion } from '../../lib/drill';
import { useKeys } from '../../hooks/useKeys';
import { Kbd, Speak } from '../../components/ui';

/** How long the right/wrong result stays on screen before the next question. A wrong answer stays longer so the right one can be read. */
export const AUTO_NEXT_MS = { right: 900, wrong: 1800 };

export default function QuizCard({ q, onDone }: { q: QuizQuestion; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { word, dir } = q;
  const done = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { if (dir === 'en') speak(word.term); }, [word, dir]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const finish = (ok: boolean) => {
    if (done.current) return;
    done.current = true;
    clearTimeout(timer.current);
    onDone(ok);
  };
  const pick = (i: number) => {
    if (picked !== null || i >= q.choices.length) return;
    setPicked(i);
    if (dir === 'vi') speak(word.term);
    const ok = i === q.correct;
    timer.current = setTimeout(() => finish(ok), ok ? AUTO_NEXT_MS.right : AUTO_NEXT_MS.wrong);
  };
  useKeys(e => {
    if (picked === null && ['1', '2', '3', '4'].includes(e.key)) pick(Number(e.key) - 1);
    else if (picked !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); finish(picked === q.correct); }
  });

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>{dir === 'en' ? 'Chọn nghĩa tiếng Việt đúng:' : 'Chọn từ tiếng Anh đúng:'}</div>
      <div className={dir === 'en' ? 'term' : 'prompt'} style={{ textAlign: 'center' }}>{q.prompt} {dir === 'en' && <Speak text={word.term} />}</div>
      <div className="choices">
        {q.choices.map((c, i) => {
          const cls = picked === null ? '' : i === q.correct ? 'right' : i === picked ? 'wrong' : '';
          return (
            <button key={i} className={`choice ${cls}`} disabled={picked !== null} onClick={() => pick(i)}>
              <Kbd>{i + 1}</Kbd>{c}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="row spread">
          <span className={picked === q.correct ? '' : 'muted'}>{picked === q.correct ? '✅ Chính xác!' : `❌ Đáp án: ${q.choices[q.correct]}`}{' '}
            <span className="muted small">({word.term} · {word.meaning})</span></span>
          <span className="small muted">Tự sang câu sau…</span>
        </div>
      )}
      {picked !== null && <div className={`auto-next ${picked === q.correct ? 'right' : 'wrong'}`}
        style={{ animationDuration: `${picked === q.correct ? AUTO_NEXT_MS.right : AUTO_NEXT_MS.wrong}ms` }} />}
    </div>
  );
}
