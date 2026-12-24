import { useEffect, useRef, useState } from 'react';
import { speak } from '../../lib/speech';
import { NEXT_MS } from '../../lib/motion';
import { checkTyped, sides, type Verdict } from '../../lib/drill';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';
import type { Word } from '../../lib/types';

export default function TypeCard({ word, dir, onDone }: { word: Word; dir: 'en' | 'vi'; onDone: (ok: boolean) => void }) {
  const { prompt, answer } = sides(word, dir);
  const [text, setText] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [override, setOverride] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const done = useRef(false);
  useEffect(() => { input.current?.focus(); if (dir === 'en') speak(word.term); }, [word, dir]);
  const finish = (ok: boolean) => { if (!done.current) { done.current = true; onDone(ok); } };
  // A right (or nearly right) answer moves on by itself; a wrong one waits so the user can read it or mark it right.
  useEffect(() => {
    if (verdict !== 'correct' && verdict !== 'close') return;
    const t = setTimeout(() => finish(true), verdict === 'correct' ? NEXT_MS.typed : NEXT_MS.close);
    return () => clearTimeout(t);
  }, [verdict]);

  const check = () => {
    if (verdict) return;
    const v = checkTyped(text, answer, dir);
    setVerdict(v);
    if (dir === 'vi') speak(word.term);
    setTimeout(() => next.current?.focus());
  };
  const ok = verdict === 'correct' || verdict === 'close' || override;

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>{dir === 'en' ? 'Gõ nghĩa tiếng Việt của:' : 'Gõ từ tiếng Anh có nghĩa:'}</div>
      <div className={dir === 'en' ? 'term' : 'prompt'} style={{ textAlign: 'center' }}>{prompt} {dir === 'en' && <Speak text={word.term} />}</div>
      {dir === 'en' && <Ipa word={word} pos />}
      <input ref={input} type="text" value={text} readOnly={!!verdict} lang={dir === 'en' ? 'vi' : 'en'}
        placeholder={dir === 'en' ? 'Nghĩa tiếng Việt, rồi nhấn Enter' : 'Từ tiếng Anh, rồi nhấn Enter'}
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !verdict) { e.preventDefault(); check(); } }} />
      {!verdict ? (
        <div className="row spread">
          <button className="btn" onClick={() => { setVerdict('wrong'); setTimeout(() => next.current?.focus()); }}>Không biết</button>
          <button className="btn primary" onClick={check}>Kiểm tra <Kbd>Enter</Kbd></button>
        </div>
      ) : (
        <>
          <div className={`verdict ${override ? 'correct' : verdict}`}>
            {override || verdict === 'correct' ? '✅ Chính xác!' : verdict === 'close' ? '🟡 Gần đúng (thiếu dấu hoặc sai chính tả nhẹ).' : '❌ Chưa đúng.'}
            {' '}Đáp án: <b>{answer}</b>{dir === 'vi' && <><Ipa word={word} inline /> <Speak text={word.term} /></>}
          </div>
          <div className="row spread">
            {verdict === 'wrong' && !override
              ? <button className="btn" onClick={() => { setOverride(true); setTimeout(() => next.current?.focus()); }}>Tôi trả lời đúng</button>
              : <span />}
            <button ref={next} className="btn primary" onClick={() => finish(ok)}>Tiếp <Kbd>Enter</Kbd></button>
          </div>
        </>
      )}
    </div>
  );
}
