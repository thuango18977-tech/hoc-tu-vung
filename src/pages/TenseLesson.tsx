import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { essaysOf, tenseDone } from '../lib/tenses';
import { useLessons } from './tenses/useLessons';
import { useActiveTimer } from '../hooks/useActiveTimer';
import Theory from './tenses/Theory';
import Worksheet from './tenses/Worksheet';
import EssayBox from './tenses/EssayBox';

const TABS = [['theory', 'Lý thuyết'], ['exercises', 'Bài tập'], ['reading', 'Đọc hiểu'], ['writing', 'Viết']] as const;
type Tab = typeof TABS[number][0];

/** /grammar/lessons/:id (also /grammar/tenses/:id) — one lesson: theory, grammar exercises, reading and writing, like a unit of the book. */
export default function TenseLesson() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [, refresh] = useState(0);
  useActiveTimer(true);
  const all = useLessons();
  if (!all) return null;
  const TENSES = all.lessons;
  const t = TENSES.find(l => l.id === id);
  if (!t) return <div className="panel">Không tìm thấy thì này. <Link to="/grammar">Quay lại Ngữ pháp</Link></div>;
  const tab: Tab = (TABS.find(([k]) => k === params.get('tab'))?.[0]) ?? 'theory';
  const i = TENSES.indexOf(t);
  const prev = TENSES[i - 1], next = TENSES[i + 1];
  const done = Math.round(tenseDone(t) * 100);
  const scored = () => refresh(x => x + 1);

  return (
    <div className="stack page-wide">
      <Link to="/grammar" className="small">← Ngữ pháp · Bài học</Link>
      <div className="row spread">
        <div>
          <h1 style={{ margin: 0 }}>{t.name} <span className="muted" style={{ fontWeight: 500 }}>· {t.en}</span></h1>
          {t.formula && <code className="tn-card-formula">{t.formula}</code>}
          {t.source && <div className="tiny muted">📖 {t.source}</div>}
        </div>
        <span className="small muted">{done}% bài tập đúng</span>
      </div>
      <div className="seg" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k }, { replace: true })}>{label}</button>
        ))}
      </div>

      {tab === 'theory' && <Theory lines={t.theory} />}
      {tab === 'exercises' && t.exercises.map(s => <Worksheet key={`${t.id}/${s.id}`} tense={t.id} sheetKey={s.id} sheet={s} onScored={scored} />)}
      {tab === 'reading' && t.reading.map(r => (
        <div key={`${t.id}/${r.id}`} className="tn-reading">
          <section className="panel tn-passage">
            <h3 style={{ marginTop: 0 }}>{r.title}</h3>
            {r.passage.split('\n').map((p, k) => <p key={k} lang="en">{p}</p>)}
          </section>
          <div className="stack">
            {r.tasks.map(s => <Worksheet key={`${t.id}/${r.id}/${s.id}`} tense={t.id} sheetKey={`${r.id}/${s.id}`} sheet={s} onScored={scored} />)}
          </div>
        </div>
      ))}
      {tab === 'writing' && (
        <>
          {t.writing.map(s => <Worksheet key={`${t.id}/${s.id}`} tense={t.id} sheetKey={s.id} sheet={s} onScored={scored} />)}
          {essaysOf(t).map(e => <EssayBox key={`${t.id}/${e.id}`} tense={t.id} tenseName={t.name.toLowerCase()} essay={e} />)}
        </>
      )}

      <div className="row spread">
        {prev ? <Link className="btn" to={`/grammar/lessons/${prev.id}`}>← {prev.name}</Link> : <span />}
        {next ? <Link className="btn" to={`/grammar/lessons/${next.id}`}>{next.name} →</Link> : <span />}
      </div>
    </div>
  );
}
