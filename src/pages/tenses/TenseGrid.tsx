import { Link } from 'react-router-dom';
import { TENSES } from '../../data/tenses';
import { loadProgress, tenseDone } from '../../lib/tenses';

/** The 8 tenses as cards, each with its formula and how much of its exercises is done. */
export default function TenseGrid() {
  const p = loadProgress();
  return (
    <div className="tn-grid">
      {TENSES.map((t, i) => {
        const done = Math.round(tenseDone(t, p) * 100);
        return (
          <Link key={t.id} to={`/grammar/tenses/${t.id}`} className="tn-card">
            <div className="tn-card-top"><span className="tn-num">{i + 1}</span>{done === 100 && <span className="tn-done">✓ Xong</span>}</div>
            <div className="tn-card-name">{t.name}</div>
            <div className="small muted">{t.en}</div>
            <code className="tn-card-formula">{t.formula}</code>
            <div className="tn-bar" aria-label={`Đã làm đúng ${done}%`}><span style={{ width: `${done}%` }} /></div>
            <div className="tiny muted">{done}% bài tập đúng</div>
          </Link>
        );
      })}
    </div>
  );
}
