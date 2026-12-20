import { parseTheory } from '../../lib/tenses';
import { Speak } from '../../components/ui';

/** The theory of a tense: headings, bullets, formulas, notes and examples (English + Vietnamese, with a speaker button). */
export default function Theory({ lines }: { lines: string[] }) {
  return (
    <div className="panel tn-theory">
      {lines.map((raw, i) => {
        const l = parseTheory(raw);
        switch (l.kind) {
          case 'h1': return <h2 key={i}>{l.text}</h2>;
          case 'h2': return <h3 key={i}>{l.text}</h3>;
          case 'li': return <div key={i} className="tn-li">{l.text}</div>;
          case 'formula': return <div key={i} className="tn-formula">{l.text}</div>;
          case 'note': return <div key={i} className="tn-note">⚠️ {l.text}</div>;
          case 'ex': return (
            <div key={i} className="tn-ex">
              <div lang="en"><b>{l.en}</b> <Speak text={l.en} /></div>
              {l.vi && <div className="muted small">{l.vi}</div>}
            </div>
          );
          default: return <p key={i}>{l.text}</p>;
        }
      })}
    </div>
  );
}
