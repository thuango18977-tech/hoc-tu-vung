import { useEffect, useRef, useState } from 'react';
import { speak } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';
import { Result } from '../grammar/GrammarCards';
import { FramedPhrase, useFrame } from '../../components/Frame';
import { diffWords, gradeSentence, loadGrader, type GradeResult } from '../../lib/grade';
import { usesPhrase, splitAround, type ChoiceQ, type WriteQ } from '../../lib/wordpractice';

type Done = (ok: boolean) => void;

/** An example sentence with the collocation (or word form) in bold. */
export function Marked({ text, phrase }: { text: string; phrase: string }) {
  const f = useFrame(phrase);
  const parts = splitAround(text, phrase);
  if (!parts) return <>{text}</>;
  let [pre, mid, post] = parts;
  // The usual preposition around the phrase ("to a certain degree") in its own colour, when this sentence has it.
  let preMark = '', postMark = '';
  const b = f?.before[0];
  if (b) {
    const m = new RegExp(`(^|\\s)(${b}(?:\\s+(?:a|an|the|some|this|that|my|your|his|her|its|our|their))?)(\\s+)$`, 'i').exec(pre);
    if (m) { preMark = m[2]; pre = pre.slice(0, m.index + m[1].length); }
  }
  // The word that completes an incomplete phrase ("under certain circumstances").
  let nextMark = '', nextGap = '';
  if (f?.next?.length) {
    const m = new RegExp(`^(\\s+)(${f.next.join('|')})\\b`, 'i').exec(post);
    if (m) { nextGap = m[1]; nextMark = m[2]; post = post.slice(m[0].length); }
  }
  const a = f?.after;
  let gap = '';
  if (a) {
    const m = new RegExp(`^(\\s+)(${a})\\b`, 'i').exec(post);
    if (m) { gap = m[1]; postMark = m[2]; post = post.slice(m[0].length); }
  }
  return <>{pre}{preMark && <><b className="wp-mark-prep">{preMark}</b> </>}<b className="wp-mark">{mid}</b>{nextMark && <>{nextGap}<b className="wp-mark-next">{nextMark}</b></>}{postMark && <>{gap}<b className="wp-mark-prep">{postMark}</b></>}{post}</>;
}

/** 4-choice question (meaning of a collocation, or part of speech of a word form). Keys 1–4 pick. */
export function ChoiceCard({ q, onDone }: { q: ChoiceQ; onDone: Done }) {
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { speak(q.speakText); }, [q]);
  const pick = (i: number) => {
    if (picked !== null || i >= q.choices.length) return;
    setPicked(i);
  };
  useKeys(e => { if (picked === null && ['1', '2', '3', '4'].includes(e.key)) pick(Number(e.key) - 1); });
  const ok = picked === q.correct;
  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>{q.kind === 'meaning' ? 'Collocation này nghĩa là gì?' : 'Từ này thuộc từ loại gì?'}</div>
      <div className="prompt" style={{ textAlign: 'center' }}>{q.kind === 'meaning' ? <FramedPhrase phrase={q.prompt} /> : q.prompt} <Speak text={q.speakText} /></div>
      {q.kind === 'pos' && <Ipa word={{ term: q.prompt }} />}
      {q.example && (picked !== null || q.kind === 'pos') && (
        <div className="small muted" style={{ textAlign: 'center' }}><Marked text={q.example.en} phrase={q.prompt} /></div>
      )}
      <div className="choices">
        {q.choices.map((c, i) => {
          const cls = picked === null ? '' : i === q.correct ? 'right' : i === picked ? 'wrong' : '';
          return <button key={i} className={`choice ${cls}`} disabled={picked !== null} onClick={() => pick(i)}><Kbd>{i + 1}</Kbd>{c}</button>;
        })}
      </div>
      {picked !== null && (
        <Result ok={ok} onNext={() => onDone(ok)}>
          <div className={`verdict ${ok ? 'correct' : 'wrong'}`}>
            {ok ? '✅ Chính xác!' : <>❌ Đáp án: <b>{q.choices[q.correct]}</b></>}
            {q.sub && <span className="small"> · {q.prompt}: {q.sub}</span>}
          </div>
        </Result>
      )}
    </div>
  );
}

const verdictOf = (s: number) => (s >= 8 ? 'correct' : s >= 5 ? 'close' : 'wrong');

/** Write one sentence with the collocation; graded by LanguageTool (free) or Claude (own API key). */
export function WriteCard({ q, model, onDone, onAttempt }: { q: WriteQ; model?: string; onDone: Done; onAttempt?: (text: string, ok: boolean) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<GradeResult | null>(null);
  const [err, setErr] = useState('');
  const [selfOk, setSelfOk] = useState<boolean | null>(null);
  const [showModel, setShowModel] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const grader = loadGrader().grader;
  useEffect(() => { input.current?.focus(); }, []);

  const check = async () => {
    if (busy || res || !text.trim()) return;
    setBusy(true); setErr('');
    try {
      const examples = [...(model ? [model] : []), ...(q.word.examples ?? []).map(e => e.en ?? '')].filter(Boolean);
      const r = await gradeSentence(text.trim(), q.coll.phrase, q.coll.meaning, loadGrader(), examples);
      setRes(r);
      onAttempt?.(text.trim(), r.score >= 7);
    } catch (e) {
      // fetch() fails with a TypeError ("Failed to fetch") when offline or the grader is unreachable.
      setErr(e instanceof TypeError ? 'Không kết nối được máy chấm. Kiểm tra mạng rồi bấm Thử lại.' : (e as Error).message || 'Không chấm được.');
    } finally { setBusy(false); }
  };
  const ok = res ? res.score >= 7 : !!selfOk;
  const finished = !!res || selfOk !== null;
  const phraseUsed = usesPhrase(text, q.coll.phrase);

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Viết 1 câu tiếng Anh có dùng collocation:</div>
      <div className="prompt" style={{ textAlign: 'center' }}><FramedPhrase phrase={q.coll.phrase} /> <Speak text={q.coll.phrase} /></div>
      <div className="small muted" style={{ textAlign: 'center' }}>{q.coll.meaning}</div>
      <textarea ref={input} rows={3} value={text} readOnly={finished || busy} lang="en" placeholder="Câu của bạn, rồi nhấn Enter để chấm"
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(); } }} />
      {!finished && text.trim() && (
        <div className={`tiny ${phraseUsed ? 'wp-ok' : 'muted'}`}>{phraseUsed ? '✓ Câu đã có collocation' : 'Câu chưa có collocation (có thể chia động từ, số nhiều…)'}</div>
      )}
      {err && (
        <div className="verdict close">
          {err}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn" onClick={check}>Thử lại</button>
            <span className="small">hoặc tự đánh giá:</span>
            <button className="btn" onClick={() => { setSelfOk(true); onAttempt?.(text.trim(), true); }}>Câu đúng</button>
            <button className="btn" onClick={() => { setSelfOk(false); onAttempt?.(text.trim(), false); }}>Câu sai</button>
          </div>
        </div>
      )}
      {!finished ? (
        <div className="row spread">
          <span className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={() => { setSelfOk(false); }}>Bỏ qua</button>
            {model && <button className="link-btn small" onClick={() => setShowModel(s => !s)}>{showModel ? 'Ẩn câu mẫu' : 'Xem câu mẫu'}</button>}
          </span>
          <button className="btn primary" disabled={busy || !text.trim()} onClick={check}>
            {busy ? 'Đang chấm…' : <>Chấm điểm <Kbd>Enter</Kbd></>}
          </button>
        </div>
      ) : (
        <Result ok={ok} auto={false} onNext={() => onDone(ok)}>
          {res && <GradeView res={res} text={text.trim()} />}
          {!res && selfOk === false && <div className="verdict wrong">Đã bỏ qua câu này.</div>}
          {!res && selfOk === true && <div className="verdict correct">Bạn tự chấm: đúng.</div>}
        </Result>
      )}
      {(showModel || finished) && model && <div className="small muted">Câu mẫu: <Marked text={model} phrase={q.coll.phrase} /> <Speak text={model} /></div>}
      {!finished && <div className="tiny muted" style={{ textAlign: 'center' }}>
        Chấm bởi {grader === 'claude' ? 'Claude (API key của bạn)' : <a href="https://languagetool.org" target="_blank" rel="noopener">LanguageTool</a>} · đổi trong Cài đặt
      </div>}
    </div>
  );
}

export function GradeView({ res, text }: { res: GradeResult; text?: string }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className={`verdict ${verdictOf(res.score)} wp-score`}>
        <span className="wp-score-num">{res.score}<span className="small">/10</span></span>
        <span>
          {res.score >= 8 ? (res.issues.length ? 'Gần đúng rồi, sửa thêm chút nữa.' : 'Tốt lắm!') : res.score >= 5 ? 'Khá, còn vài lỗi.' : 'Cần sửa thêm.'}
          {!res.usesPhrase && <> Câu <b>chưa dùng đúng collocation</b>.</>}
        </span>
      </div>
      {res.issues.length > 0 && (
        <ul className="wp-issues">
          {res.issues.map((i, k) => (
            <li key={k}>
              <span className="wp-bad">{i.excerpt || '…'}</span>{i.fix !== undefined && i.fix !== '' && <> → <span className="wp-fix">{i.fix}</span></>}
              <div className="small muted">{i.message}</div>
            </li>
          ))}
        </ul>
      )}
      {res.issues.length === 0 && <div className="small">Không thấy lỗi ngữ pháp nào.</div>}
      {res.corrected && (
        <div className="wp-corrected">
          <div className="tiny muted">Câu đã sửa{text ? <> · <span className="wp-add">chữ đỏ</span> là phần thêm hoặc sửa{diffWords(text, res.corrected).some(p => p.kind === 'removed') && <>, <span className="wp-del">gạch ngang</span> là phần bỏ đi</>}</> : null}</div>
          <div className="wp-corrected-text">
            {text
              ? diffWords(text, res.corrected).map((p, k) => (
                <span key={k}>{k > 0 && ' '}{p.kind === 'same' ? p.text : p.kind === 'added' ? <ins className="wp-add">{p.text}</ins> : <del className="wp-del">{p.text}</del>}</span>
              ))
              : <b>{res.corrected}</b>}
            {' '}<Speak text={res.corrected} />
          </div>
        </div>
      )}
      {res.feedback && <div className="small">{res.feedback}</div>}
      <div className="tiny muted">
        Chấm bởi {res.source === 'claude' ? 'Claude' : <a href="https://languagetool.org" target="_blank" rel="noopener">LanguageTool</a>}
        {res.source === 'languagetool' && ' (kiểm tra ngữ pháp và chính tả; muốn nhận xét kỹ hơn, thêm API key Claude trong Cài đặt)'}
      </div>
    </div>
  );
}
