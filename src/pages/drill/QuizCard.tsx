import { useEffect, useRef, useState } from 'react';
import { speak } from '../../lib/speech';
import { NEXT_MS } from '../../lib/motion';
import type { QuizQuestion } from '../../lib/drill';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';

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
    timer.current = setTimeout(() => finish(ok), ok ? NEXT_MS.right : NEXT_MS.wrong);
  };
  useKeys(e => {
    if (picked === null && ['1', '2', '3', '4'].includes(e.key)) pick(Number(e.key) - 1);
    else if (picked !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); finish(picked === q.correct); }
  });

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>{dir === 'en' ? 'Chọn nghĩa tiếng Việt đúng:' : 'Chọn từ tiếng Anh đúng:'}</div>
      <div className={dir === 'en' ? 'term' : 'prompt'} style={{ textAlign: 'center' }}>{q.prompt} {dir === 'en' && <Speak text={word.term} />}</div>
      {dir === 'en' && <Ipa word={word} pos />}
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
            <span className="muted small">({word.term}{dir === 'vi' && <Ipa word={word} inline />} · {word.meaning})</span></span>
          <span className="small muted">Tự sang câu sau…</span>
        </div>
      )}
      {picked !== null && <div className={`auto-next ${picked === q.correct ? 'right' : 'wrong'}`}
        style={{ animationDuration: `${picked === q.correct ? NEXT_MS.right : NEXT_MS.wrong}ms` }} />}
    </div>
  );
}
