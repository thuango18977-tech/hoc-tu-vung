import { Speak } from '../../components/ui';
import type { Word } from '../../lib/types';

export default function WordDetails({ word, hideTerm }: { word: Word; hideTerm?: boolean }) {
  return (
    <div className="stack">
      {!hideTerm && (
        <div>
          <div className="row"><span className="term">{word.term}</span><Speak text={word.term} /></div>
          <div className="muted">{[word.ipa, word.pos].filter(Boolean).join(' · ')}</div>
          <div style={{ fontSize: 20 }}>{word.meaning}</div>
        </div>
      )}
      {word.collocations.length > 0 ? (
        <div>
          <h2>Collocation</h2>
          <ul className="colls">
            {word.collocations.map((c, i) => (
              <li key={i}><b>{c.phrase}</b> <Speak text={c.phrase} /> <span className="muted">— {c.meaning}</span></li>
            ))}
          </ul>
        </div>
      ) : <div className="muted small">Từ này chưa có collocation. Bạn có thể thêm trong mục Bộ từ.</div>}
      {word.examples.length > 0 && (
        <div>
          <h2>Ví dụ</h2>
          {word.examples.map((e, i) => (
            <div className="ex" key={i}>
              <div>{e.en} <Speak text={e.en} /></div>
              <div className="vi">{e.vi}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
