import Confetti from '../../components/Confetti';
import { useState, type ReactNode } from 'react';
import PageFlip from '../../components/PageFlip';
import { nextStreak, type Streak } from '../../lib/drill';
import { buildSentenceSet, type SentenceItem } from '../../lib/listen';
import { markMissed } from '../../lib/actions';
import { useActiveTimer } from '../../hooks/useActiveTimer';
import type { Word } from '../../lib/types';

type Run = { queue: SentenceItem[]; total: number; done: number; wrong: Map<number, SentenceItem>; streak: Streak; seq: number };

/**
 * Runs a round of sentence cards (one per word) and its result screen.
 * A missed sentence comes back once at the end of the round; the word is marked as missed (see markMissed).
 */
export default function SentenceRunner({ words, count, title, intro, card, onExit, exitLabel = 'Về thư mục' }: {
  words: Word[]; count: number; title: string; intro?: ReactNode;
  card: (item: SentenceItem, onDone: (ok: boolean) => void) => ReactNode;
  onExit: () => void; exitLabel?: string;
}) {
  const make = (ws: Word[], n: number): Run | null => {
    const queue = buildSentenceSet(ws, n);
    return queue.length ? { queue, total: queue.length, done: 0, wrong: new Map(), streak: { current: 0, best: 0 }, seq: 0 } : null;
  };
  const [run, setRun] = useState<Run | null>(() => make(words, count));
  useActiveTimer(!!run && run.queue.length > 0);
  if (!run) return <div className="panel muted">Chưa có từ nào để luyện.</div>;

  const cur = run.queue[0];
  const answer = (ok: boolean) => {
    const head = run.queue[0];
    const again = head.key.endsWith('-again');
    if (!ok && !run.wrong.has(head.word.id!)) markMissed(head.word.id!).catch(() => {});
    setRun(r => {
      if (!r) return r;
      const [h, ...rest] = r.queue;
      const wrong = new Map(r.wrong);
      if (!ok) wrong.set(h.word.id!, h);
      const queue = ok || again ? rest : [...rest, { ...h, key: h.key + '-again' }];
      return { ...r, queue, done: r.done + (ok || again ? 1 : 0), wrong, streak: nextStreak(r.streak, ok), seq: r.seq + 1 };
    });
  };

  if (!cur) {
    const wrong = [...run.wrong.values()];
    return (
      <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
        <Confetti /><div className="term">Xong! 🎉</div>
        <p className="muted" style={{ margin: 0 }}>{title} · đúng ngay lần đầu <b>{run.total - wrong.length}/{run.total}</b> câu</p>
        <p style={{ margin: 0 }}>🔥 Chuỗi đúng dài nhất: <b>{run.streak.best}</b></p>
        {wrong.length > 0 && (
          <div className="small">
            Từ cần ôn: {wrong.map(q => q.word.term).join(', ')}
            <div className="muted">Các từ này đã được đưa vào phần ôn SRS hôm nay (nếu bạn đã học chúng).</div>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'center' }}>
          {wrong.length > 0 && <button className="btn primary" onClick={() => setRun(make(wrong.map(q => q.word), 0))}>Luyện lại {wrong.length} câu sai</button>}
          <button className={`btn ${wrong.length ? '' : 'primary'}`} onClick={() => setRun(make(words, count))}>Lượt mới</button>
          <button className="btn" onClick={onExit}>{exitLabel}</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {intro}
      <div className="row spread small muted" style={{ marginBottom: 8 }}>
        <span><b>{title}</b>{cur.key.endsWith('-again') && ' · làm lại câu sai'}</span>
        <span className="row" style={{ gap: 10 }}>
          <span className={`streak ${run.streak.current >= 3 ? 'hot' : ''}`}>🔥 {run.streak.current}</span>
          <span>{run.done}/{run.total} · <a href="#" onClick={e => { e.preventDefault(); onExit(); }}>Dừng</a></span>
        </span>
      </div>
      <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
      <PageFlip id={cur.key + run.seq}>{card(cur, answer)}</PageFlip>
    </div>
  );
}
