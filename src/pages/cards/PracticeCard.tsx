import { useEffect, useState } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { db } from '../../lib/db';
import { saveAttempt } from '../../lib/actions';
import { containsPhrase } from '../../lib/match';
import { pickCollocation } from '../../lib/srs';
import { isRecognitionSupported, listenOnce, SpeechError } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Highlight, Kbd, Speak } from '../../components/ui';
import type { Attempt, Word } from '../../lib/types';
import { warmExamples } from '../../lib/tone';

export type Mode = 'write' | 'speak';

/** Write first, then speak, then alternate; each mode needs at least one correct use. */
export function chooseMode(attempts: Attempt[]): Mode {
  const ok = attempts.filter(a => a.correct);
  if (!ok.some(a => a.mode === 'write')) return 'write';
  if (!ok.some(a => a.mode === 'speak')) return 'speak';
  return attempts.length % 2 === 0 ? 'write' : 'speak';
}

export default function PracticeCard({ word, onDone }: { word: Word; onDone: () => void }) {
  const target = pickCollocation(word);
  const [mode, setMode] = useState<Mode | null>(null);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    db.attempts.where('wordId').equals(word.id!).toArray().then(a => {
      const m = chooseMode(a);
      if (m === 'speak' && !isRecognitionSupported()) {
        setNotice('Trình duyệt này không hỗ trợ nhận giọng nói (hãy dùng Chrome hoặc Edge). Lần này chuyển sang viết.');
        setMode('write');
      } else setMode(m);
    });
  }, [word.id]);

  const listen = async () => {
    if (listening) return;
    setListening(true); setNotice('');
    try {
      const t = await listenOnce();
      setText(t);
      setSubmitted(true);
    } catch (err) {
      const e = err as SpeechError;
      if (e.code === 'denied' || e.code === 'unsupported') {
        setNotice(e.message + ' Lần này chuyển sang viết.');
        setMode('write');
      } else setNotice(e.message);
    } finally { setListening(false); }
  };

  const grade = async (correct: boolean) => {
    if (busy || !mode) return;
    setBusy(true);
    await saveAttempt(word, { phrase: target.phrase, mode, text, correct });
    onDone();
  };

  useKeys(e => {
    if (!submitted && mode === 'speak' && e.key.toLowerCase() === 'm') listen();
    else if (submitted && (e.key === '1' || e.key === '2')) grade(e.key === '2');
  });

  if (!mode) return null;
  const match = containsPhrase(text, target.phrase);

  return (
    <div className="panel stack">
      <div className="muted">{mode === 'write' ? 'Viết một câu của bạn có dùng:' : 'Nói một câu của bạn có dùng:'}</div>
      <div className="row"><span className="prompt"><FramedPhrase phrase={target.phrase} own={word.examples.map(e => e.en)} /></span><Speak text={target.phrase} /><span className="muted">({target.meaning || word.meaning})</span></div>
      <div className="small muted">Từ: <b>{word.term}</b><Ipa word={word} inline /></div>
      {notice && <div className="warn small">{notice}</div>}

      {!submitted && mode === 'write' && (
        <>
          <textarea autoFocus value={text} placeholder="Viết câu của bạn… (Enter để nộp, Shift+Enter xuống dòng)" onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) setSubmitted(true); } }} />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn primary" disabled={!text.trim()} onClick={() => setSubmitted(true)}>So với câu mẫu <Kbd>Enter</Kbd></button>
          </div>
        </>
      )}
      {!submitted && mode === 'speak' && (
        <div className="row" style={{ justifyContent: 'center', padding: 16, flexDirection: 'column' }}>
          <button className={`btn mic ${listening ? 'on' : ''}`} onClick={listen} aria-label="Bật micro">🎤</button>
          <div className="muted small">{listening ? 'Đang nghe… nói câu của bạn' : <>Bấm micro hoặc phím <Kbd>M</Kbd> rồi nói</>}</div>
        </div>
      )}

      {submitted && (
        <>
          <div className="panel" style={{ background: 'var(--bg)' }}>
            <div className="small muted">{mode === 'write' ? 'Câu của bạn' : 'Máy nghe được'}</div>
            <div style={{ fontSize: 19 }}><Highlight text={text} start={match.start} end={match.end} /></div>
            <div className="small" style={{ color: match.found ? 'var(--good)' : 'var(--bad)' }}>
              {match.found ? 'Có cụm cần dùng.' : mode === 'speak'
                ? 'Máy không nghe ra cụm cần dùng, có thể do phát âm chưa rõ. Hãy nghe lại câu mẫu.'
                : 'Không thấy cụm cần dùng (hoặc bạn dùng dạng bất quy tắc). Tự kiểm tra lại nhé.'}
            </div>
          </div>
          {warmExamples(word).length > 0 && (
            <div>
              <div className="small muted">Câu mẫu</div>
              {warmExamples(word).map((e, i) => <div className="ex" key={i}><div>{e.en} <Speak text={e.en} /></div><div className="vi">{e.vi}</div></div>)}
            </div>
          )}
          {word.collocations.length > 1 && (
            <div className="small muted">Collocation khác: {word.collocations.filter(c => c.phrase !== target.phrase).map(c => c.phrase).join(' · ')}</div>
          )}
          <div className="row spread">
            <button className="btn" onClick={() => { setSubmitted(false); setText(''); }}>Làm lại</button>
            <div className="row">
              <button className="btn bad" disabled={busy} onClick={() => grade(false)}><Kbd>1</Kbd>Chưa đúng</button>
              <button className="btn good" disabled={busy} onClick={() => grade(true)}><Kbd>2</Kbd>Dùng đúng</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
