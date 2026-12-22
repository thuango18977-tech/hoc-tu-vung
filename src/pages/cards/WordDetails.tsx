import { Speak } from '../../components/ui';
import { FramedPhrase, SuspectBadge } from '../../components/Frame';
import type { Word } from '../../lib/types';
import { warmExamples } from '../../lib/tone';

export default function WordDetails({ word, hideTerm }: { word: Word; hideTerm?: boolean }) {
  return (
    <div className="stack word-details">
      {!hideTerm && (
        <div className="full">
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
              <li key={i}><FramedPhrase phrase={c.phrase} own={word.examples.map(e => e.en)} /><SuspectBadge phrase={c.phrase} /> <Speak text={c.phrase} /> <span className="muted">— {c.meaning}</span>{c.pattern && <span className="pattern-tag">{c.pattern}</span>}</li>
            ))}
          </ul>
        </div>
      ) : <div className="muted small full">Từ này chưa có collocation. Bạn có thể thêm trong mục Bộ từ.</div>}
      {(word.forms?.length || word.synonyms?.length || word.antonyms?.length) ? (
        <div>
          <h2>Word formation</h2>
          {word.forms?.length ? (
            <ul className="colls">
              {word.forms.map((f, i) => (
                <li key={i}><b>{f.word}</b> <span className="muted small">({f.pos})</span> <Speak text={f.word} />{f.meaning && <span className="muted"> — {f.meaning}</span>}</li>
              ))}
            </ul>
          ) : null}
          {word.synonyms?.length ? <div><b className="small">Đồng nghĩa:</b> {word.synonyms.join(', ')}</div> : null}
          {word.antonyms?.length ? <div><b className="small">Trái nghĩa:</b> {word.antonyms.join(', ')}</div> : null}
        </div>
      ) : null}
      {warmExamples(word).length > 0 && (
        <div>
          <h2>Ví dụ</h2>
          {warmExamples(word).map((e, i) => (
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
