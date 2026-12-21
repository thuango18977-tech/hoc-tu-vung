import { Link } from 'react-router-dom';
import { GROUP_LABEL, groupOf, loadProgress, tenseDone, type Lesson, type LessonGroup } from '../../lib/tenses';

/** The grammar lessons as cards, in groups (Từ loại, Các thì), each with its formula and how much is done. */
export default function TenseGrid({ lessons }: { lessons: Lesson[] }) {
  const p = loadProgress();
  const groups = (Object.keys(GROUP_LABEL) as LessonGroup[]).map(g => [g, lessons.filter(l => groupOf(l) === g)] as const).filter(([, ls]) => ls.length);
  return (
    <div className="stack">
      {groups.map(([g, ls]) => (
        <section key={g} className="stack-sm">
          {groups.length > 1 && <h2 className="tn-group-title">{GROUP_LABEL[g]}</h2>}
          <div className="tn-grid">
            {ls.map((t, i) => {
              const done = Math.round(tenseDone(t, p) * 100);
              return (
                <Link key={t.id} to={`/grammar/lessons/${t.id}`} className="tn-card">
                  <div className="tn-card-top"><span className="tn-num">{i + 1}</span>{t.source && <span className="tn-src" title={t.source}>📖 Sách</span>}{done === 100 && <span className="tn-done">✓ Xong</span>}</div>
                  <div className="tn-card-name">{t.name}</div>
                  <div className="small muted">{t.en}</div>
                  {t.formula && <code className="tn-card-formula">{t.formula}</code>}
                  <div className="tn-bar" aria-label={`Đã làm đúng ${done}%`}><span style={{ width: `${done}%` }} /></div>
                  <div className="tiny muted">{done}% bài tập đúng</div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
