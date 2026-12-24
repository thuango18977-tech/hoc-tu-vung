import Confetti from '../../components/Confetti';
import { useEffect, useRef, useState } from 'react';
import { buildPassage, buildQuestions, readable, type Passage, type ReadingQuestion } from '../../lib/reading';
import { markMissed } from '../../lib/actions';
import { speak } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { useActiveTimer } from '../../hooks/useActiveTimer';
import { Kbd, Speak } from '../../components/ui';
import { NEXT_MS } from '../../lib/motion';
import { Ipa } from '../../components/Ipa';
import PageFlip from '../../components/PageFlip';
import type { Word } from '../../lib/types';

type Phase = 'read' | 'quiz' | 'done';
interface Run { passage: Passage; questions: ReadingQuestion[]; idx: number; picks: number[]; phase: Phase }

function makeRun(words: Word[], pool: Word[]): Run {
  const passage = buildPassage(words);
  return { passage, questions: buildQuestions(passage, pool.length >= 4 ? pool : words), idx: 0, picks: [], phase: 'read' };
}

/**
 * Đọc hiểu: read a short passage made of the folder words' example sentences,
 * then answer questions on it (word meaning from context, which sentence says what).
 * A word whose meaning question is missed is marked as missed (see markMissed).
 */
export default function ReadingPractice({ words, pool, title, onExit, exitLabel = 'Về thư mục' }: {
  words: Word[]; pool: Word[]; title: string; onExit: () => void; exitLabel?: string;
}) {
  const [run, setRun] = useState<Run>(() => makeRun(words, pool));
  const [showVi, setShowVi] = useState(false);
  useActiveTimer(run.phase !== 'done');
  const n = readable(words).length;
  if (!run.passage.sentences.length) {
    return <div className="panel muted">Chưa có từ nào có câu ví dụ để tạo đoạn văn. Thêm câu ví dụ trong trang sửa từ nhé.</div>;
  }
  const { passage, questions, phase } = run;
  const fullText = passage.sentences.map(s => s.en).join(' ');
  const answer = (pick: number) => {
    const q = questions[run.idx];
    if (pick !== q.correct && q.kind === 'meaning') markMissed(q.word.id!).catch(() => {});
    setRun(next(pick));
  };
  const next = (pick: number) => (r: Run): Run => {
    const picks = [...r.picks, pick];
    return { ...r, picks, idx: r.idx + 1, phase: r.idx + 1 >= r.questions.length ? 'done' : 'quiz' };
  };
  const right = run.picks.filter((p, i) => p === questions[i].correct).length;
  const missed = questions.filter((q, i) => run.picks[i] !== undefined && run.picks[i] !== q.correct);

  return (
    <div className="stack">
      <div className="row spread small muted">
        <span><b>{title}</b> · {passage.sentences.length} câu, {questions.length} câu hỏi</span>
        <span>{phase === 'quiz' && <>{run.idx + 1}/{questions.length} · </>}<a href="#" onClick={e => { e.preventDefault(); onExit(); }}>Dừng</a></span>
      </div>
      <div className={`stack ${phase === 'read' ? '' : 'cols-2'}`}>
      <div className="panel stack">
        <div className="row spread">
          <b>Đoạn văn</b>
          <span className="row" style={{ gap: 6 }}>
            <button className="btn small-btn" onClick={() => speak(fullText, 0.9)}>🔊 Nghe cả đoạn</button>
            {phase === 'done' && <button className="btn small-btn" onClick={() => setShowVi(v => !v)}>{showVi ? 'Ẩn bản dịch' : 'Xem bản dịch'}</button>}
          </span>
        </div>
        <p className="rd-passage">
          {passage.sentences.map((s, i) => (
            <span key={i} className="rd-sentence" title="Bấm để nghe câu này" onClick={() => speak(s.en, 0.9)}>
              {s.start >= 0 ? <>{s.en.slice(0, s.start)}<b className="rd-word">{s.en.slice(s.start, s.end)}</b>{s.en.slice(s.end)}</> : s.en}{' '}
            </span>
          ))}
        </p>
        {phase === 'done' && showVi && <p className="rd-passage muted" style={{ fontSize: 16 }}>{passage.sentences.map(s => s.vi || '…').join(' ')}</p>}
      </div>

      {phase === 'read' && (
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn primary big" disabled={!questions.length} onClick={() => setRun(r => ({ ...r, phase: 'quiz' }))}>Trả lời câu hỏi ({questions.length}) <Kbd>Enter</Kbd></button>
          <ReadKeys onGo={() => questions.length && setRun(r => r.phase === 'read' ? { ...r, phase: 'quiz' } : r)} />
        </div>
      )}
      {phase === 'quiz' && <PageFlip id={run.idx}><QuestionCard q={questions[run.idx]} onDone={answer} /></PageFlip>}
      {phase === 'done' && (
        <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <Confetti /><div className="term">Xong! 🎉</div>
          <p className="muted" style={{ margin: 0 }}>Đúng <b>{right}/{questions.length}</b> câu hỏi</p>
          {missed.length > 0 && (
            <div className="small">Cần ôn: {[...new Set(missed.map(q => `${q.word.term} (${q.word.meaning})`))].join(', ')}</div>
          )}
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => { setShowVi(false); setRun(makeRun(words, pool)); }}>Đoạn văn mới</button>
            <button className="btn" onClick={onExit}>{exitLabel}</button>
          </div>
          {n <= passage.sentences.length && <div className="small muted">Thư mục có {n} từ có câu ví dụ, nên đoạn mới sẽ dùng lại các câu này theo thứ tự khác.</div>}
        </div>
      )}
      </div>
    </div>
  );
}

function ReadKeys({ onGo }: { onGo: () => void }) {
  useKeys(e => { if (e.key === 'Enter') { e.preventDefault(); onGo(); } });
  return null;
}

/** A multiple-choice question; a right answer moves on quickly, a wrong one stays a bit longer to show the answer. */
export function QuestionCard({ q, onDone }: { q: ReadingQuestion; onDone: (pick: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const sent = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const finish = (p: number) => { if (!sent.current) { sent.current = true; clearTimeout(timer.current); onDone(p); } };
  const pick = (i: number) => {
    if (picked !== null || i >= q.choices.length) return;
    setPicked(i);
    timer.current = setTimeout(() => finish(i), i === q.correct ? NEXT_MS.right : NEXT_MS.wrong);
  };
  useKeys(e => {
    if (picked === null && /^[1-4]$/.test(e.key)) pick(Number(e.key) - 1);
    else if (picked !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); finish(picked); }
  });
  const ok = picked === q.correct;
  return (
    <div className="panel card stack">
      <div className="prompt" style={{ fontSize: 20 }}>{q.prompt}</div>
      {q.kind === 'meaning' && <div className="small muted">{q.word.term}<Ipa word={q.word} inline /></div>}
      {q.context && <div className="small muted">Ở câu: “{q.context}”</div>}
      <div className={`choices ${q.kind === 'sentence' ? 'rd-one-col' : ''}`}>
        {q.choices.map((c, i) => {
          const cls = picked === null ? '' : i === q.correct ? 'right' : i === picked ? 'wrong' : '';
          return <button key={i} className={`choice ${cls}`} disabled={picked !== null} onClick={() => pick(i)}><Kbd>{i + 1}</Kbd>{c}</button>;
        })}
      </div>
      {picked !== null && (
        <>
          <div className="row spread">
            <span>{ok ? '✅ Chính xác!' : <>❌ Đáp án: <b>{q.choices[q.correct]}</b></>} <span className="muted small">({q.word.term}<Ipa word={q.word} inline /> · {q.word.meaning}) <Speak text={q.word.term} /></span></span>
            <span className="small muted">Tự sang câu sau…</span>
          </div>
          <div className={`auto-next ${ok ? 'right' : 'wrong'}`} style={{ animationDuration: `${ok ? NEXT_MS.right : NEXT_MS.wrong}ms` }} />
        </>
      )}
    </div>
  );
}
