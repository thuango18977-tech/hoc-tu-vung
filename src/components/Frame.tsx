import { useEffect, useMemo, useState } from 'react';
import { loadCorpus, type CorpusPair } from '../lib/corpus';
import { loadCefr, type CefrTable } from '../lib/cefr';
import { candidates, frameOf, type Frame } from '../lib/frames';

let corpus: CorpusPair[] | null = null;
let table: CefrTable | null = null;
let ready: Promise<void> | null = null;
const cache = new Map<string, Frame | null>();

function load(): Promise<void> {
  return (ready ??= Promise.all([
    loadCorpus().then(c => { corpus = c; }),
    loadCefr().then(t => { table = t; }).catch(() => { table = null; }),
  ]).then(() => { cache.clear(); }));
}

/** Frame for the phrase from the hand-made lists + the word's own sentences + the bundled corpus (sync once loaded). */
export function frameNow(phrase: string, own: string[] = []): Frame | null {
  const key = phrase.trim().toLowerCase() + '\u0000' + own.join('\u0001');
  if (cache.has(key)) return cache.get(key)!;
  if (!corpus) return frameOf(phrase, own, table);
  const f = frameOf(phrase, [...own, ...candidates(corpus, phrase)], table);
  cache.set(key, f);
  return f;
}

/** The usual preposition frame of a collocation; recomputed once the corpus has loaded. */
export function useFrame(phrase: string, own: string[] = []): Frame | null {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (corpus) return;
    let live = true;
    load().then(() => { if (live) setTick(t => t + 1); });
    return () => { live = false; };
  }, []);
  const ownKey = own.join('\u0001');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => frameNow(phrase, own), [phrase, ownKey, corpus]);
}

/** "to a certain degree": the phrase in bold with its usual prepositions around it in another colour. */
export function FramedPhrase({ phrase, own, className }: { phrase: string; own?: string[]; className?: string }) {
  const f = useFrame(phrase, own);
  const title = !f ? undefined
    : f.slot ? `Cụm này cần thêm ${f.slot} phía sau${f.next?.length ? `, hay gặp nhất: ${f.next.join(', ')}` : ''}`
    : f.source === 'list' ? 'Cụm thường đi với giới từ này' : `Thường dùng như vậy: ${f.hits}/${f.total} câu ví dụ`;
  return (
    <span className="framed" title={title}>
      {f?.before.length ? <><span className="frame-prep">{f.before.join(' ')}</span> </> : null}
      <b className={className}>{phrase.trim()}</b>
      {f?.slot && (f.next?.length
        ? <> <span className="frame-next">{f.next[0]}</span>{f.next.length > 1 && <span className="frame-alt"> / {f.next.slice(1).join(' / ')}</span>}</>
        : <> <span className="frame-slot">+ {f.slot}</span></>)}
      {f?.after ? <> <span className="frame-prep">{f.after}</span></> : null}
    </span>
  );
}

/** One line under a collocation: "Thường dùng: to a certain degree" (nothing when no frame is clear). */
export function FrameHint({ phrase, own }: { phrase: string; own?: string[] }) {
  const f = useFrame(phrase, own);
  if (!phrase.trim() || !f || (!f.before.length && !f.after && !f.slot)) return null;
  return (
    <div className="tiny frame-hint">
      {f.slot ? <>Cụm chưa trọn, cần thêm {f.slot}: </> : 'Thường dùng: '}<FramedPhrase phrase={phrase} own={own} />
    </div>
  );
}
