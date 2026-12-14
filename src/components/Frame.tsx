import { useEffect, useMemo, useState } from 'react';
import { loadCorpus, type CorpusPair } from '../lib/corpus';
import { loadCefr, type CefrTable } from '../lib/cefr';
import { candidates, frameOf, headWord, suspectPair, type Frame } from '../lib/frames';
import { fetchFollowers, type Follower } from '../lib/followers';

let corpus: CorpusPair[] | null = null;
let table: CefrTable | null = null;
let ready: Promise<void> | null = null;
const cache = new Map<string, Frame | null>();
/** Datamuse followers per head word: undefined = not asked yet, null = asking. */
const followers = new Map<string, Follower[] | null>();
const waiting = new Map<string, Promise<void>>();

function load(): Promise<void> {
  return (ready ??= Promise.all([
    loadCorpus().then(c => { corpus = c; }),
    loadCefr().then(t => { table = t; }).catch(() => { table = null; }),
  ]).then(() => { cache.clear(); }));
}

function loadFollowers(head: string): Promise<void> {
  if (!head || followers.get(head)) return Promise.resolve();
  if (!waiting.has(head)) {
    followers.set(head, null);
    waiting.set(head, fetchFollowers(head).then(l => { followers.set(head, l); cache.clear(); }));
  }
  return waiting.get(head)!;
}

/** Frame for the phrase from the hand-made lists, the word's own sentences, the bundled corpus and Datamuse (sync once loaded). */
export function frameNow(phrase: string, own: string[] = []): Frame | null {
  const key = phrase.trim().toLowerCase() + '\u0000' + own.join('\u0001');
  if (cache.has(key)) return cache.get(key)!;
  const fl = followers.get(headWord(phrase)) ?? null;
  if (!corpus) return frameOf(phrase, own, table, fl);
  const f = frameOf(phrase, [...own, ...candidates(corpus, phrase)], table, fl);
  cache.set(key, f);
  return f;
}

/** Re-renders when the corpus or the head word's followers arrive. */
function useFrameData(phrase: string): number {
  const [tick, setTick] = useState(0);
  const head = headWord(phrase);
  useEffect(() => {
    let live = true;
    const bump = () => { if (live) setTick(t => t + 1); };
    if (!corpus) load().then(bump);
    if (head && !followers.get(head)) loadFollowers(head).then(bump);
    return () => { live = false; };
  }, [head]);
  return tick;
}

/** The usual preposition frame of a collocation; recomputed once the corpus and Datamuse answers have loaded. */
export function useFrame(phrase: string, own: string[] = []): Frame | null {
  const tick = useFrameData(phrase);
  const ownKey = own.join('\u0001');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => frameNow(phrase, own), [phrase, ownKey, tick]);
}

/** For "word + preposition" collocations with a rare preposition ("claim in"): the usual one, else null. */
export function useSuspect(phrase: string): string | null {
  const tick = useFrameData(phrase);
  const first = phrase.trim().toLowerCase().split(/\s+/)[0] ?? '';
  const [, setT] = useState(0);
  useEffect(() => {
    let live = true;
    if (first && !followers.get(first)) loadFollowers(first).then(() => { if (live) setT(t => t + 1); });
    return () => { live = false; };
  }, [first]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => suspectPair(phrase, followers.get(first) ?? null), [phrase, tick, followers.get(first), setT]);
}

/** A small warning beside a collocation that is probably not a real one. */
export function SuspectBadge({ phrase }: { phrase: string }) {
  const s = useSuspect(phrase);
  if (s === null) return null;
  const w = phrase.trim().split(/\s+/)[0];
  return <span className="suspect" title="Giới từ này hiếm khi đi sau từ này trong tiếng Anh (Google Books). Nên kiểm tra hoặc xóa cụm.">
    ⚠ ít gặp{s ? <>, thường dùng: <b>{w} {s}</b></> : ''}
  </span>;
}

/** "to a certain degree": the phrase in bold with its usual prepositions around it in another colour. */
export function FramedPhrase({ phrase, own, className }: { phrase: string; own?: string[]; className?: string }) {
  const f = useFrame(phrase, own);
  const title = !f ? undefined
    : f.slot ? `Cụm này cần thêm ${f.slot} phía sau${f.next?.length ? `, hay gặp nhất: ${f.next.join(', ')}` : ''}`
    : f.source === 'list' ? 'Cụm thường đi với giới từ này' : f.source === 'ngrams' ? 'Giới từ hay đi sau từ này nhất (Google Books, qua Datamuse)' : `Thường dùng như vậy: ${f.hits}/${f.total} câu ví dụ`;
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
  const sus = useSuspect(phrase);
  if (!phrase.trim()) return null;
  if (!f || (!f.before.length && !f.after && !f.slot)) return sus === null ? null : <div className="tiny frame-hint"><SuspectBadge phrase={phrase} /></div>;
  return (
    <div className="tiny frame-hint">
      {f.slot ? <>Cụm chưa trọn, cần thêm {f.slot}: </> : 'Thường dùng: '}<FramedPhrase phrase={phrase} own={own} /><SuspectBadge phrase={phrase} />
    </div>
  );
}
