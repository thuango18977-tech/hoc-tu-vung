import { useRef, useState } from 'react';
import { learnWord } from '../../lib/actions';
import { containsPhrase } from '../../lib/match';
import { pickCollocation } from '../../lib/srs';
import { Kbd } from '../../components/ui';
import type { Word } from '../../lib/types';
import WordDetails from './WordDetails';

export default function LearnCard({ word, onDone }: { word: Word; onDone: () => void }) {
  const target = pickCollocation(word);
  const [step, setStep] = useState<'read' | 'type'>('read');
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const submit = async () => {
    if (containsPhrase(text, target.phrase).found) { await learnWord(word); onDone(); }
    else setWrong(n => n + 1);
  };

  if (step === 'read') {
    return (
      <div className="panel stack">
        <WordDetails word={word} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn primary" autoFocus onClick={() => { setStep('type'); setTimeout(() => input.current?.focus()); }}>Đã hiểu, kiểm tra <Kbd>Enter</Kbd></button>
        </div>
      </div>
    );
  }
  return (
    <div className="panel card stack">
      <div className="muted">Gõ cụm tiếng Anh có nghĩa:</div>
      <div className="prompt">{target.meaning || word.meaning}</div>
      <input ref={input} type="text" value={text} placeholder="Gõ cụm từ rồi nhấn Enter" onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
      {wrong > 0 && <div className="small" style={{ color: 'var(--bad)' }}>Chưa đúng. Gợi ý: <b>{wrong > 1 ? target.phrase : target.phrase.replace(/\B\w/g, '_')}</b></div>}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="btn" onClick={() => setStep('read')}>Xem lại thẻ</button>
        <button className="btn primary" onClick={submit}>Kiểm tra <Kbd>Enter</Kbd></button>
      </div>
    </div>
  );
}
