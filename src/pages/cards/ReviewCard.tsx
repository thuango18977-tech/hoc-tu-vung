import PageFlip from '../../components/PageFlip';
import { useState } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { reviewWord } from '../../lib/actions';
import { pickCollocation } from '../../lib/srs';
import { speak } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';
import type { Grade, Word } from '../../lib/types';
import { warmExamples } from '../../lib/tone';

const GRADES: { g: Grade; label: string }[] = [
  { g: 1, label: 'Quên' }, { g: 2, label: 'Khó' }, { g: 3, label: 'Được' }, { g: 4, label: 'Dễ' },
];

export default function ReviewCard({ word, onDone }: { word: Word; onDone: (w: Word, again: boolean) => void }) {
  const c = pickCollocation(word);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const warm = warmExamples(word);
  const example = warm.find(e => e.en.toLowerCase().includes(word.term.toLowerCase())) ?? warm[0];

  const grade = async (g: Grade) => {
    if (busy) return;
    setBusy(true);
    const w = await reviewWord(word, g);
    onDone(w, g === 1);
  };
  const flip = () => { setFlipped(true); speak(c.phrase); };

  useKeys(e => {
    if (!flipped && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); }
    else if (flipped && ['1', '2', '3', '4'].includes(e.key)) grade(Number(e.key) as Grade);
    else if (flipped && e.key === ' ') { e.preventDefault(); grade(3); }
    else if (flipped && e.key.toLowerCase() === 'r') speak(c.phrase);
  });

  return (
    <PageFlip id={flipped ? 'back' : 'front'} turn="card">
    <div className="panel card stack" style={{ textAlign: 'center' }}>
      <div className="muted">Cụm tiếng Anh nào có nghĩa:</div>
      <div className="prompt">{c.meaning || word.meaning}</div>
      {!flipped ? (
        <div><button className="btn primary" onClick={flip}>Lật thẻ <Kbd>Space</Kbd></button></div>
      ) : (
        <>
          <div className="answer"><FramedPhrase phrase={c.phrase} /> <Speak text={c.phrase} /></div>
          <div className="muted">{word.term}<Ipa word={word} inline /> · {word.meaning}</div>
          {example && <div className="ex"><div>{example.en} <Speak text={example.en} /></div><div className="vi">{example.vi}</div></div>}
          <div className="grades">
            {GRADES.map(x => (
              <button key={x.g} className={`btn ${x.g === 1 ? 'bad' : x.g === 3 ? 'good' : ''}`} disabled={busy} onClick={() => grade(x.g)}>
                <Kbd>{x.g}</Kbd>{x.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
    </PageFlip>
  );
}
