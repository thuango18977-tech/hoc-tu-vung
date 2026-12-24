import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { checkFill, checkOrder, gradeTranslation, type FillQ, type GrammarQuestion, type OrderQ, type TranslateQ, type TranslateResult } from '../../lib/grammar';
import { NEXT_MS } from '../../lib/motion';
import { speak } from '../../lib/speech';
import { annotate, type Found, type MarkKind } from '../../lib/wordpractice';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';

type Done = (ok: boolean) => void;

/** Shows the result; a right answer moves on by itself, a wrong one waits for Enter so the answer can be read. */
export function Result({ ok, auto = ok, children, onNext, onOverride }: { ok: boolean; auto?: boolean; children: ReactNode; onNext: () => void; onOverride?: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const sent = useRef(false);
  const next = () => { if (!sent.current) { sent.current = true; onNext(); } };
  useEffect(() => {
    btn.current?.focus();
    if (!auto) return;
    const t = setTimeout(next, NEXT_MS.sentence);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <>
      {children}
      <div className="row spread">
        {onOverride && !ok ? <button className="btn" onClick={onOverride}>Tôi trả lời đúng</button> : <span />}
        <button ref={btn} className="btn primary" onClick={next}>Tiếp <Kbd>Enter</Kbd></button>
      </div>
    </>
  );
}

function Source({ q }: { q: GrammarQuestion }) {
  return <div className="small muted" style={{ textAlign: 'center' }}>Từ: <b>{q.word.term}</b><Ipa word={q.word} inline /> · {q.word.meaning}</div>;
}

export function TranslateCard({ q, onDone }: { q: TranslateQ; onDone: Done }) {
  const [text, setText] = useState('');
  const [res, setRes] = useState<TranslateResult | null>(null);
  const [override, setOverride] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const check = () => { if (!res) { setRes(gradeTranslation(text, q.example.en)); speak(q.example.en); } };
  const ok = !!res && (res.verdict !== 'wrong' || override);

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Dịch sang tiếng Anh:</div>
      <div className="prompt" style={{ textAlign: 'center', fontSize: 24 }}>{q.example.vi}</div>
      <Source q={q} />
      <textarea ref={input} rows={2} value={text} readOnly={!!res} lang="en" placeholder="Câu tiếng Anh, rồi nhấn Enter"
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !res) { e.preventDefault(); check(); } }} />
      {!res ? (
        <div className="row spread">
          <button className="btn" onClick={() => setRes(gradeTranslation('', q.example.en))}>Không biết</button>
          <button className="btn primary" onClick={check}>Kiểm tra <Kbd>Enter</Kbd></button>
        </div>
      ) : (
        <Result ok={ok} auto={res.verdict === 'correct'} onNext={() => onDone(ok)} onOverride={() => setOverride(true)}>
          <div className={`verdict ${override ? 'correct' : res.verdict}`}>
            {override || res.verdict === 'correct' ? '✅ Chính xác!' : res.verdict === 'close' ? `🟡 Gần đúng (${Math.round(res.score * 100)}%).` : `❌ Chưa đúng (${Math.round(res.score * 100)}%).`}
          </div>
          <div className="gr-model">
            Câu mẫu: {res.model.map((m, i) => <span key={i} className={m.hit ? '' : 'gr-miss'}>{m.text} </span>)}
            <Speak text={q.example.en} />
          </div>
          {res.verdict !== 'correct' && <div className="small muted">Chữ gạch chân đỏ là phần bạn còn thiếu hoặc viết khác.</div>}
        </Result>
      )}
    </div>
  );
}

export function FillCard({ q, onDone }: { q: FillQ; onDone: Done }) {
  const [text, setText] = useState('');
  const [ok, setOk] = useState<boolean | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const check = () => { if (ok === null) { setOk(checkFill(text, q.answer)); speak(q.example.en); } };
  const width = `${Math.max(q.answer.length, 6) + 2}ch`;

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Điền từ còn thiếu (chia đúng dạng):</div>
      <div className="gr-sentence">
        {q.before}
        <input ref={input} className={`gr-blank ${ok === null ? '' : ok ? 'right' : 'wrong'}`} style={{ width }} value={text} readOnly={ok !== null}
          lang="en" autoCapitalize="off" autoComplete="off" spellCheck={false} aria-label="Từ còn thiếu"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ok === null) { e.preventDefault(); check(); } }} />
        {q.after}
      </div>
      <div className="small muted" style={{ textAlign: 'center' }}>Gợi ý: <b>{q.hint}</b></div>
      {q.example.vi && <div className="small muted" style={{ textAlign: 'center' }}>{q.example.vi}</div>}
      {ok === null ? (
        <div className="row spread">
          <button className="btn" onClick={() => setOk(false)}>Không biết</button>
          <button className="btn primary" onClick={check}>Kiểm tra <Kbd>Enter</Kbd></button>
        </div>
      ) : (
        <Result ok={ok} onNext={() => onDone(ok)}>
          <div className={`verdict ${ok ? 'correct' : 'wrong'}`}>
            {ok ? '✅ Chính xác!' : <>❌ Đáp án: <b>{q.answer}</b></>} <Speak text={q.example.en} />
          </div>
          <Source q={q} />
        </Result>
      )}
    </div>
  );
}

export function OrderCard({ q, onDone }: { q: OrderQ; onDone: Done }) {
  // Indexes into q.shuffled, so two copies of the same word stay separate chips.
  const [picked, setPicked] = useState<number[]>([]);
  const [ok, setOk] = useState<boolean | null>(null);
  const words = picked.map(i => q.shuffled[i]);
  const marks = useMemo(() => annotate(q.example.en, q.word), [q]);

  const add = (i: number) => {
    if (ok !== null || picked.includes(i)) return;
    const next = [...picked, i];
    setPicked(next);
    if (next.length === q.shuffled.length) {
      const right = checkOrder(next.map(j => q.shuffled[j]), q.tokens);
      setOk(right);
      speak(q.example.en);
    }
  };
  const removeAt = (pos: number) => { if (ok === null) setPicked(p => p.filter((_, k) => k !== pos)); };
  useKeys(e => { if (ok === null && e.key === 'Backspace') { e.preventDefault(); setPicked(p => p.slice(0, -1)); } });

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Sắp xếp thành câu đúng:</div>
      {q.example.vi && <div className="prompt" style={{ textAlign: 'center', fontSize: 22 }}>{q.example.vi}</div>}
      <div className={`gr-answer ${ok === null ? '' : ok ? 'right' : 'wrong'}`}>
        {words.length ? <>{words.map((t, k) => <button key={k} className="gr-chip" onClick={() => removeAt(k)}>{t}</button>)}{q.end && <span className="gr-end">{q.end}</span>}</>
          : <span className="muted small">Bấm các từ bên dưới theo thứ tự</span>}
      </div>
      <div className="gr-bank">
        {q.shuffled.map((t, i) => <button key={i} className="gr-chip" disabled={picked.includes(i) || ok !== null} onClick={() => add(i)}>{t}</button>)}
      </div>
      {ok === null ? (
        <div className="row spread">
          <button className="btn" onClick={() => { setOk(false); speak(q.example.en); }}>Không biết</button>
          <span className="small muted">Bấm từ đã chọn để bỏ ra · <Kbd>Backspace</Kbd> bỏ từ cuối</span>
        </div>
      ) : (
        <Result ok={ok} auto={ok && !marks.found.length} onNext={() => onDone(ok)}>
          <div className={`verdict ${ok ? 'correct' : 'wrong'}`}>
            {ok ? '✅ Chính xác!' : <>❌ Câu đúng: <b>{q.example.en}</b></>} <Speak text={q.example.en} />
          </div>
          <Source q={q} />
          {marks.found.length > 0 && <MarkedSentence {...marks} />}
        </Result>
      )}
    </div>
  );
}

/** The sentence with collocations and phrasal verbs highlighted, and a legend with their meanings. */
export function MarkedSentence({ tokens: toks, found }: { tokens: string[]; found: Found[] }) {
  const kindAt = new Map<number, MarkKind>();
  for (const f of found) for (const t of f.tokens) if (!kindAt.has(t) || f.kind === 'pv') kindAt.set(t, f.kind);
  // Consecutive words of the same kind form one marked run ("tight tolerance", not "tight" + "tolerance").
  const groups: { kind?: MarkKind; toks: string[] }[] = [];
  toks.forEach((t, i) => {
    const k = kindAt.get(i), last = groups[groups.length - 1];
    if (last && last.kind === k) last.toks.push(t); else groups.push({ kind: k, toks: [t] });
  });
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="gr-model">
        {groups.map((g, n) => {
          if (!g.kind) return <span key={n}>{n > 0 && ' '}{g.toks.join(' ')}</span>;
          // Punctuation stuck to the first/last word of a marked run stays outside the mark.
          const text = g.toks.join(' ');
          const lead = text.match(/^[^A-Za-z0-9]*/)![0], trail = text.match(/[^A-Za-z0-9]*$/)![0];
          return <span key={n}>{n > 0 && ' '}{lead}<mark className={`mk-${g.kind}`}>{text.slice(lead.length, text.length - trail.length)}</mark>{trail}</span>;
        })}
      </div>
      <ul className="mk-list">
        {found.map(f => (
          <li key={f.kind + f.phrase}>
            <span className={`mk-tag mk-${f.kind}`}>{f.kind === 'pv' ? 'Phrasal verb' : 'Collocation'}</span>
            {f.kind === 'pv' ? <b>{f.phrase}</b> : <FramedPhrase phrase={f.phrase} />}{f.meaning && <span className="muted"> · {f.meaning}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
