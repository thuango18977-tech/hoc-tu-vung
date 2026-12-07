import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadSession } from '../lib/actions';
import { useActiveTimer } from '../hooks/useActiveTimer';
import type { Word } from '../lib/types';
import LearnCard from './cards/LearnCard';
import ReviewCard from './cards/ReviewCard';
import PracticeCard from './cards/PracticeCard';

type Item = { kind: 'review' | 'practice' | 'learn'; word: Word; key: string };

export default function SessionPage() {
  useActiveTimer(true);
  const nav = useNavigate();
  const [queue, setQueue] = useState<Item[] | null>(null);
  const [done, setDone] = useState(0);

  useEffect(() => {
    loadSession().then(s => setQueue([
      ...s.reviews.map(w => ({ kind: 'review' as const, word: w, key: 'r' + w.id })),
      ...s.practice.map(w => ({ kind: 'practice' as const, word: w, key: 'p' + w.id })),
      ...s.fresh.map(w => ({ kind: 'learn' as const, word: w, key: 'l' + w.id })),
    ]));
  }, []);

  if (!queue) return null;
  const total = done + queue.length;
  const cur = queue[0];

  const next = (requeue?: Item) => {
    setDone(d => d + (requeue ? 0 : 1));
    setQueue(q => (q ? [...q.slice(1), ...(requeue ? [requeue] : [])] : q));
  };

  if (!cur) {
    return (
      <div className="panel card" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div className="term">Hoàn thành! 🎉</div>
        <p className="muted">Bạn đã xong {done} mục trong buổi học này.</p>
        <button className="btn primary" onClick={() => nav('/')}>Về trang Hôm nay</button>
      </div>
    );
  }

  const label = cur.kind === 'review' ? 'Ôn tập' : cur.kind === 'practice' ? 'Luyện dùng' : 'Từ mới';
  return (
    <div>
      <div className="row spread small muted" style={{ marginBottom: 8 }}>
        <span>{label}</span>
        <span>{done}/{total} · <a href="#/" onClick={e => { e.preventDefault(); nav('/'); }}>Dừng</a></span>
      </div>
      <div className="progress"><div style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
      {cur.kind === 'review' && <ReviewCard key={cur.key + done} word={cur.word} onDone={(w, again) => next(again ? { ...cur, word: w, key: cur.key + 'x' } : undefined)} />}
      {cur.kind === 'practice' && <PracticeCard key={cur.key} word={cur.word} onDone={() => next()} />}
      {cur.kind === 'learn' && <LearnCard key={cur.key} word={cur.word} onDone={() => next()} />}
    </div>
  );
}
