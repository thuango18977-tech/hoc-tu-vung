import type { ReactNode } from 'react';
import { parseTheory, type TheoryLine } from '../../lib/tenses';
import { Speak } from '../../components/ui';

/** A part of the theory under one "# heading": its sub-headed boxes (a, b, c...) and the lines outside them. */
interface Section { title: string; intro: TheoryLine[]; groups: { title: string; lines: TheoryLine[] }[] }

export function sectionsOf(lines: string[]): Section[] {
  const out: Section[] = [];
  for (const raw of lines) {
    const l = parseTheory(raw);
    if (l.kind === 'h1' || !out.length) out.push({ title: l.kind === 'h1' ? l.text : '', intro: [], groups: [] });
    const s = out[out.length - 1];
    if (l.kind === 'h1') continue;
    if (l.kind === 'h2') s.groups.push({ title: l.text, lines: [] });
    else if (s.groups.length) s.groups[s.groups.length - 1].lines.push(l);
    else s.intro.push(l);
  }
  return out;
}

/** Lines in order, with consecutive formula lines framed together and consecutive bullets in one list. */
function Lines({ lines }: { lines: TheoryLine[] }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.kind === 'formula' || l.kind === 'li') {
      const run: string[] = [];
      while (i < lines.length && lines[i].kind === l.kind) { run.push((lines[i] as { text: string }).text); i++; }
      i--;
      out.push(l.kind === 'formula'
        ? <div key={i} className="tn-formula-box">{run.map((t, k) => <div key={k} className="tn-formula">{t}</div>)}</div>
        : <ul key={i} className={`tn-list ${run.length > 3 ? 'wide' : ''}`}>{run.map((t, k) => <li key={k}>{t}</li>)}</ul>);
      continue;
    }
    if (l.kind === 'row') {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].kind === 'row') { rows.push((lines[i] as { cells: string[] }).cells); i++; }
      i--;
      const [head, ...body] = rows;
      out.push(
        <div key={i} className="tn-table-wrap">
          <table className="tn-table">
            <thead><tr>{head.map((c, k) => <th key={k}>{c}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, m) => <td key={m}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (l.kind === 'ex') {
      out.push(
        <div key={i} className="tn-ex">
          <div lang="en"><b>{l.en}</b> <Speak text={l.en} /></div>
          {l.vi && <div className="muted small">{l.vi}</div>}
        </div>,
      );
    } else if (l.kind === 'note') out.push(<div key={i} className="tn-note">⚠️ {l.text}</div>);
    else out.push(<p key={i}>{l.text}</p>);
  }
  return <>{out}</>;
}

/**
 * The theory of a tense. Each "# section" is a block; its sub-headings (a, b, c...) become boxes laid out
 * up to three to a row on wide screens, so the panel is used edge to edge. Formulas are framed.
 */
export default function Theory({ lines }: { lines: string[] }) {
  return (
    <div className="panel tn-theory">
      {sectionsOf(lines).map((s, i) => (
        <section key={i} className="tn-section">
          {s.title && <h2>{s.title}</h2>}
          <Lines lines={s.intro} />
          {s.groups.length > 0 && (
            <div className="tn-groups">
              {s.groups.map((g, k) => (
                <div key={k} className={`tn-group ${g.lines.some(l => l.kind === 'formula' || l.kind === 'row') ? 'full' : ''}`}>
                  <h3>{g.title}</h3>
                  <Lines lines={g.lines} />
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
