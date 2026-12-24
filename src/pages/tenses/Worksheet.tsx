import Confetti from '../../components/Confetti';
import { useMemo, useState } from 'react';
import { blanks, checkGap, checkSentence, parseQuestion, saveScore, type Question, type SentenceCheck, type Worksheet as Sheet } from '../../lib/tenses';
import { Speak } from '../../components/ui';

/** A table printed above the questions (rows "| a | b |", first row = header). */
function SheetTable({ rows }: { rows: string[] }) {
  const cells = rows.map(r => r.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim()));
  const [head, ...body] = cells;
  return (
    <div className="tn-table-wrap">
      <table className="tn-table" lang="en">
        <thead><tr>{head.map((c, k) => <th key={k}>{c}</th>)}</tr></thead>
        <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, m) => <td key={m}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

type Answer = string[] | number | string | undefined;
interface Graded { ok: boolean; gap?: boolean[]; sentence?: SentenceCheck }

function grade(q: Question, a: Answer): Graded {
  if (q.type === 'mc') return { ok: a === q.answer };
  if (q.type === 'gap') { const gap = checkGap(q, Array.isArray(a) ? a : []); return { ok: gap.every(Boolean), gap }; }
  const sentence = checkSentence(typeof a === 'string' ? a : '', q.answers);
  return { ok: sentence.ok, sentence };
}

const storeKey = (tense: string, key: string) => `tense-answers:${tense}:${key}`;

/**
 * One exercise of a lesson, laid out like a page of the book: all questions at once, "Chấm bài" grades them all,
 * each wrong answer shows the right one. Answers are kept in this browser until "Làm lại".
 */
export default function Worksheet({ tense, sheetKey, sheet, onScored }: { tense: string; sheetKey: string; sheet: Sheet; onScored?: () => void }) {
  const qs = useMemo(() => sheet.questions.map(parseQuestion), [sheet]);
  const saved = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(storeKey(tense, sheetKey)) ?? 'null') as { answers: Answer[]; done: boolean } | null; } catch { return null; }
  }, [tense, sheetKey]);
  const [answers, setAnswers] = useState<Answer[]>(saved?.answers ?? []);
  const [done, setDone] = useState(saved?.done ?? false);
  const [party, setParty] = useState(false); // all right just now, not when opening a finished sheet again
  const results = useMemo(() => done ? qs.map((q, i) => grade(q, answers[i])) : null, [done, qs, answers]);
  const score = results?.filter(r => r.ok).length ?? 0;

  const persist = (a: Answer[], d: boolean) => localStorage.setItem(storeKey(tense, sheetKey), JSON.stringify({ answers: a, done: d }));
  const set = (i: number, v: Answer) => { const next = [...answers]; next[i] = v; setAnswers(next); persist(next, false); };
  const check = () => {
    const rs = qs.map((q, i) => grade(q, answers[i]));
    saveScore(tense, sheetKey, rs.filter(r => r.ok).length, qs.length);
    setDone(true); setParty(rs.every(r => r.ok)); persist(answers, true); onScored?.();
  };
  const reset = () => { setAnswers([]); setDone(false); setParty(false); localStorage.removeItem(storeKey(tense, sheetKey)); };
  const ex = sheet.example?.split(' => ');

  return (
    <section className="panel tn-sheet">
      {party && <Confetti />}
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{sheet.title}</h3>
        {results && <span className={`tn-score ${score === qs.length ? 'all' : ''}`}>{score}/{qs.length} câu đúng</span>}
      </div>
      {sheet.hint && <div className="small muted">{sheet.hint}</div>}
      {sheet.table && sheet.table.length > 1 && <SheetTable rows={sheet.table} />}
      {ex && <div className="tn-example small"><span className="muted">Ví dụ:</span> {ex[0]}{ex[1] && <> → <b>{ex[1]}</b></>}</div>}
      <ol className="tn-questions">
        {qs.map((q, i) => (
          <li key={i} className={results ? (results[i].ok ? 'ok' : 'bad') : ''}>
            <QuestionView q={q} a={answers[i]} set={v => set(i, v)} res={results?.[i]} />
          </li>
        ))}
      </ol>
      <div className="row spread">
        <span className="small muted">{done ? (score === qs.length ? 'Tuyệt vời, đúng hết! 🎉' : 'Xem lại các câu đánh dấu đỏ và đáp án đúng bên dưới.') : 'Làm hết các câu rồi bấm Chấm bài.'}</span>
        {done ? <button className="btn" onClick={reset}>Làm lại</button> : <button className="btn primary" onClick={check}>Chấm bài</button>}
      </div>
    </section>
  );
}

function QuestionView({ q, a, set, res }: { q: Question; a: Answer; set: (v: Answer) => void; res?: Graded }) {
  const locked = !!res;
  if (q.type === 'mc') {
    return (
      <div className="stack-sm">
        <div lang="en">{q.q}</div>
        <div className="tn-options">
          {q.options.map((o, k) => {
            const cls = res ? (k === q.answer ? 'right' : k === a ? 'wrong' : '') : k === a ? 'on' : '';
            return <button key={k} type="button" className={`tn-opt ${cls}`} disabled={locked} onClick={() => set(k)} lang="en">
              <span className="tn-letter">{String.fromCharCode(65 + k)}</span>{o}
            </button>;
          })}
        </div>
      </div>
    );
  }
  if (q.type === 'gap') {
    const typed = Array.isArray(a) ? a : [];
    const bs = blanks(q);
    let n = -1;
    return (
      <div className="tn-gap" lang="en">
        {q.parts.map((p, k) => {
          if (typeof p === 'string') return <span key={k}>{p}</span>;
          const idx = ++n;
          const width = Math.max(6, ...p.map(x => x.length)) + 2;
          const ok = res?.gap?.[idx];
          return (
            <span key={k} className="tn-blank">
              <input type="text" value={typed[idx] ?? ''} readOnly={locked} autoComplete="off" autoCapitalize="off" spellCheck={false}
                aria-label={`Chỗ trống ${idx + 1}`} style={{ width: `${width}ch` }} className={res ? (ok ? 'ok' : 'bad') : ''}
                onChange={e => { const next = [...typed]; next[idx] = e.target.value; while (next.length < bs.length) next.push(''); set(next); }} />
              {res && !ok && <span className="tn-fix">{p[0]}</span>}
            </span>
          );
        })}
      </div>
    );
  }
  const s = res?.sentence;
  return (
    <div className="stack-sm">
      <div className="tn-cue" lang={/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(q.q) ? 'vi' : 'en'}>{q.q}</div>
      <input type="text" value={typeof a === 'string' ? a : ''} readOnly={locked} placeholder="Viết câu hoàn chỉnh…" lang="en" autoComplete="off" spellCheck={false}
        className={`tn-full ${res ? (res.ok ? 'ok' : 'bad') : ''}`} onChange={e => set(e.target.value)} />
      {s && !s.ok && (
        <div className="small">
          <span className="muted">Đáp án: </span>
          <span lang="en">{s.detail.model.map((m, k) => <span key={k}>{k > 0 && ' '}{m.hit ? m.text : <ins className="wp-add">{m.text}</ins>}</span>)}</span>{' '}
          <Speak text={s.best} />
          {q.answers.length > 1 && <div className="tiny muted">Cách khác cũng đúng: {q.answers.filter(x => x !== s.best).join(' · ')}</div>}
        </div>
      )}
    </div>
  );
}
