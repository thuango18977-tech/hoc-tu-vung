import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { TENSES, tenseById } from '../data/tenses';
import { tenseDone } from '../lib/tenses';
import { useActiveTimer } from '../hooks/useActiveTimer';
import Theory from './tenses/Theory';
import Worksheet from './tenses/Worksheet';
import EssayBox from './tenses/EssayBox';

const TABS = [['theory', 'Lý thuyết'], ['exercises', 'Bài tập'], ['reading', 'Đọc hiểu'], ['writing', 'Viết']] as const;
type Tab = typeof TABS[number][0];

/** /grammar/tenses/:id — one tense: theory, grammar exercises, reading and writing, like a unit of the book. */
export default function TenseLesson() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [, refresh] = useState(0);
  useActiveTimer(true);
  const t = tenseById(id);
  if (!t) return <div className="panel">Không tìm thấy thì này. <Link to="/grammar">Quay lại Ngữ pháp</Link></div>;
  const tab: Tab = (TABS.find(([k]) => k === params.get('tab'))?.[0]) ?? 'theory';
  const i = TENSES.indexOf(t);
  const prev = TENSES[i - 1], next = TENSES[i + 1];
  const done = Math.round(tenseDone(t) * 100);
  const scored = () => refresh(x => x + 1);

  return (
    <div className="stack">
      <Link to="/grammar" className="small">← Ngữ pháp · Các thì</Link>
      <div className="row spread">
        <div>
          <h1 style={{ margin: 0 }}>{t.name} <span className="muted" style={{ fontWeight: 500 }}>· {t.en}</span></h1>
          <code className="tn-card-formula">{t.formula}</code>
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
        <div key={`${t.id}/${r.id}`} className="stack">
          <section className="panel tn-passage">
            <h3 style={{ marginTop: 0 }}>{r.title}</h3>
            {r.passage.split('\n').map((p, k) => <p key={k} lang="en">{p}</p>)}
          </section>
          {r.tasks.map(s => <Worksheet key={`${t.id}/${r.id}/${s.id}`} tense={t.id} sheetKey={`${r.id}/${s.id}`} sheet={s} onScored={scored} />)}
        </div>
      ))}
      {tab === 'writing' && (
        <>
          {t.writing.map(s => <Worksheet key={`${t.id}/${s.id}`} tense={t.id} sheetKey={s.id} sheet={s} onScored={scored} />)}
          <EssayBox key={t.id} tense={t.id} tenseName={t.name.toLowerCase()} essay={t.essay} />
        </>
      )}

      <div className="row spread">
        {prev ? <Link className="btn" to={`/grammar/tenses/${prev.id}`}>← {prev.name}</Link> : <span />}
        {next ? <Link className="btn" to={`/grammar/tenses/${next.id}`}>{next.name} →</Link> : <span />}
      </div>
    </div>
  );
}
