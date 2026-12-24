import PageFlip from '../../components/PageFlip';
import { useEffect, useState } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { speak } from '../../lib/speech';
import { sides } from '../../lib/drill';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Kbd, Speak } from '../../components/ui';
import type { Word } from '../../lib/types';
import { warmExamples } from '../../lib/tone';

export default function FlashCard({ word, dir, onDone }: { word: Word; dir: 'en' | 'vi'; onDone: (ok: boolean) => void }) {
  const [flipped, setFlipped] = useState(false);
  const { prompt, answer } = sides(word, dir);
  useEffect(() => { if (dir === 'en') speak(word.term); }, [word, dir]);
  const flip = () => { setFlipped(true); if (dir === 'vi') speak(word.term); };
  const c = word.collocations[0];
  const ex = warmExamples(word)[0];

  useKeys(e => {
    if (!flipped && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); }
    else if (flipped && (e.key === '1')) onDone(false);
    else if (flipped && (e.key === '2' || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); onDone(true); }
  });

  return (
    <PageFlip id={flipped ? 'back' : 'front'} turn="card">
    <div className="panel card stack" style={{ textAlign: 'center' }}>
      <div className="flip" onClick={() => !flipped && flip()}>
        <div className="muted small">{dir === 'en' ? 'Tiếng Anh' : 'Tiếng Việt'}</div>
        <div className={dir === 'en' ? 'term' : 'prompt'}>{prompt} {dir === 'en' && <Speak text={word.term} />}</div>
        {dir === 'en' && <Ipa word={word} pos />}
      </div>
      {!flipped ? (
        <div><button className="btn primary" onClick={flip}>Lật thẻ <Kbd>Space</Kbd></button></div>
      ) : (
        <>
          <div className="answer">{answer} {dir === 'vi' && <Speak text={word.term} />}</div>
          {dir === 'vi' && <Ipa word={word} pos />}
          {c && <div><FramedPhrase phrase={c.phrase} /> <Speak text={c.phrase} /> <span className="muted">— {c.meaning}</span></div>}
          {ex && <div className="ex"><div>{ex.en} <Speak text={ex.en} /></div><div className="vi">{ex.vi}</div></div>}
          <div className="grades" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button className="btn bad" onClick={() => onDone(false)}><Kbd>1</Kbd>Chưa nhớ</button>
            <button className="btn good" onClick={() => onDone(true)}><Kbd>2</Kbd>Đã nhớ</button>
          </div>
        </>
      )}
    </div>
    </PageFlip>
  );
}
