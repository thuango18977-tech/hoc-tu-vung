import Confetti from '../components/Confetti';
import { Ipa } from '../components/Ipa';
import PageFlip from '../components/PageFlip';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FramedPhrase, SuspectBadge, frameNow } from '../components/Frame';
import { doubtfulMeanings, framedText } from '../lib/frames';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { Speak } from '../components/ui';
import { LevelBadge } from './Decks';
import { markMissed, saveAttempt } from '../lib/actions';
import { fetchSentences, looksVietnamese, mapLimit, translateVi } from '../lib/suggest';
import { nextStreak, type Streak } from '../lib/drill';
import { keepSense } from '../lib/sense';
import { useActiveTimer } from '../hooks/useActiveTimer';
import {
  buildCollSet, buildFormSet, COLL_HINT, COLL_LABEL, examplesForForm, examplesForPhrase, FORM_HINT, FORM_LABEL, normPos, POS_LABEL,
  sentenceKey, wordFamily, type ChoiceQ, type CollKind, type CollQuestion, type FormKind, type FormQuestion, type SentenceMap,
} from '../lib/wordpractice';
import type { Example, Word } from '../lib/types';
import { FillCard, OrderCard } from './grammar/GrammarCards';
import { ChoiceCard, Marked, WriteCard } from './wordpractice/WordCards';

type Tab = 'coll' | 'form';
type AnyQ = CollQuestion | FormQuestion;
type Run = { tab: Tab; kind: CollKind | FormKind; queue: AnyQ[]; total: number; done: number; wrong: Set<string>; streak: Streak; seq: number };

// ---------- sentences from Tatoeba for collocations / forms the word has no example of ----------

// v2: entries saved before 2026-12-13 could hold an empty list from a failed request, which read as "not found".
const CACHE_PREFIX = 'wp-sent3:'; // v3: sentences filtered by the word's meaning
const CACHE_DAYS = 14;
function cached(k: string): Example[] | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_PREFIX + k) ?? 'null');
    return c && Date.now() - c.at < CACHE_DAYS * 864e5 ? c.list : null;
  } catch { return null; }
}
function store(k: string, list: Example[]) {
  try { localStorage.setItem(CACHE_PREFIX + k, JSON.stringify({ at: Date.now(), list })); } catch { /* storage full: skip cache */ }
}

/** Looks up example sentences (Tatoeba) for each collocation and word form that has none among the word's own examples. */
function useExtraSentences(word: Word | undefined) {
  const [extra, setExtra] = useState<SentenceMap>({});
  const [loading, setLoading] = useState(0);
  const sig = word ? JSON.stringify([word.collocations.map(c => c.phrase), (word.forms ?? []).map(f => f.word), word.examples.map(e => e.en)]) : '';
  useEffect(() => {
    if (!word) return;
    let live = true;
    const jobs: { k: string; run: () => Promise<Example[]> }[] = [];
    const now: SentenceMap = {};
    for (const c of word.collocations) {
      if (!c.phrase.trim() || examplesForPhrase(word, c.phrase).length) continue;
      const k = sentenceKey(c.phrase);
      const hit = cached(k);
      if (hit) now[k] = hit;
      else jobs.push({ k, run: () => fetchSentences(c.phrase, undefined, 5).then(l => keepSense(l, [c.meaning, word.meaning], 1)) });
    }
    for (const f of wordFamily(word)) {
      if (/\s/.test(f.word.trim()) || examplesForForm(word, f.word).length) continue;
      const k = sentenceKey(f.word);
      const hit = cached(k);
      if (hit) now[k] = hit;
      else jobs.push({ k, run: () => fetchSentences(f.word, undefined, 6).then(l => keepSense(l, [f.meaning ?? '', word.meaning], 3)) });
    }
    setExtra(now);
    if (!jobs.length) return;
    setLoading(jobs.length);
    mapLimit(jobs, 3, async j => {
      // A failed request (offline, Tatoeba too slow) is not "no sentence": it is not saved, and tried again next time.
      const list = await j.run().catch(() => null);
      if (list) store(j.k, list);
      return { k: j.k, list };
    }, r => { if (live) { if (r.list) setExtra(e => ({ ...e, [r.k]: r.list! })); setLoading(n => n - 1); } });
    return () => { live = false; };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return { extra, loading };
}

// ---------- Vietnamese for whatever lacks it (machine translation, cached) ----------

const MT_PREFIX = 'mt-vi:';
function mtCached(text: string): string | null {
  try {
    const c = JSON.parse(localStorage.getItem(MT_PREFIX + text) ?? 'null');
    // A failed lookup is retried after a day; a good translation is kept.
    return c && (c.vi || Date.now() - c.at < 864e5) ? c.vi : null;
  } catch { return null; }
}

/** Vietnamese machine translations of the given English texts (Google, then MyMemory), cached in localStorage. */
function useViTranslations(texts: string[]): Record<string, string> {
  const [mt, setMt] = useState<Record<string, string>>({});
  const sig = [...new Set(texts)].sort().join('\n');
  useEffect(() => {
    let live = true;
    const todo: string[] = [];
    const now: Record<string, string> = {};
    for (const t of sig ? sig.split('\n') : []) {
      const c = mtCached(t);
      if (c !== null) now[t] = c; else todo.push(t);
    }
    setMt(m => ({ ...m, ...now }));
    mapLimit(todo, 4, async t => {
      const vi = await translateVi(t);
      try { localStorage.setItem(MT_PREFIX + t, JSON.stringify({ at: Date.now(), vi })); } catch { /* storage full */ }
      return { t, vi };
    }, r => { if (live) setMt(m => ({ ...m, [r.t]: r.vi })); });
    return () => { live = false; };
  }, [sig]);
  return mt;
}

/** A stored meaning that is missing or not Vietnamese (e.g. "Description") is replaced by its machine translation. */
const badMeaning = (m?: string) => !m?.trim() || !looksVietnamese(m);

async function setCollMeaning(id: number, phrase: string, meaning: string) {
  const w = await db.words.get(id);
  if (w) await db.words.update(id, { collocations: w.collocations.map(c => (c.phrase === phrase ? { ...c, meaning } : c)) });
}
async function setFormMeaning(w: Word, word: string, meaning: string) {
  const cur = await db.words.get(w.id!);
  if (!cur) return;
  if (cur.term === word) await db.words.update(cur.id!, { meaning });
  else await db.words.update(cur.id!, { forms: (cur.forms ?? []).map(f => (f.word === word ? { ...f, meaning } : f)) });
}
async function setExampleVi(id: number, en: string, vi: string) {
  const w = await db.words.get(id);
  if (w) await db.words.update(id, { examples: w.examples.map(e => (e.en === en ? { ...e, vi } : e)) });
}

async function saveExample(id: number, ex: Example) {
  const w = await db.words.get(id);
  if (!w || w.examples.some(e => e.en.trim().toLowerCase() === ex.en.trim().toLowerCase())) return;
  await db.words.update(id, { examples: [...w.examples, ex] });
}

// ---------- page ----------

/**
 * Practice for one word, opened by clicking it on Bộ từ: its collocations and word forms with examples,
 * then 3 exercises for each. Free practice: the SRS schedule is left alone (misses are counted, sentences written are saved as attempts).
 */
export default function WordPractice() {
  const id = Number(useParams().id);
  const nav = useNavigate();
  const [search, setSearch] = useSearchParams();
  const tab: Tab = search.get('tab') === 'form' ? 'form' : 'coll';
  const setTab = (t: Tab) => setSearch(t === 'coll' ? {} : { tab: t }, { replace: true });
  const word = useLiveQuery(() => db.words.get(id).then(w => w ?? null), [id]);
  const pool = useLiveQuery(() => db.words.toArray(), []);
  const { extra, loading } = useExtraSentences(word ?? undefined);
  const doubt = word ? doubtfulMeanings(word) : new Set<string>();
  // A doubtful meaning is translated again with its preposition ("lay claim to"), which gives the machine more to go on.
  const reTr = (phrase: string) => framedText(phrase, frameNow(phrase));
  const needMt = !word ? [] : [
    ...word.collocations.filter(c => c.phrase.trim() && badMeaning(c.meaning)).map(c => c.phrase.trim()),
    ...[...doubt].map(reTr),
    ...wordFamily(word).slice(1).filter(f => badMeaning(f.meaning)).map(f => f.word.trim()),
    ...word.examples.filter(e => e.en.trim() && !e.vi?.trim()).map(e => e.en.trim()),
    ...Object.values(extra).flat().filter(e => !e.vi?.trim()).map(e => e.en.trim()),
  ];
  const mt = useViTranslations(needMt);
  const [run, setRun] = useState<Run | null>(null);
  useActiveTimer(true);

  const fixed = useMemo(() => word && withVietnamese(word, mt), [word, mt]);
  const extraVi = useMemo(() => Object.fromEntries(Object.entries(extra).map(([k, l]) => [k, l.map(e => (e.vi?.trim() ? e : { ...e, vi: mt[e.en.trim()] ?? '' }))])), [extra, mt]);
  const collSets = useMemo(() => {
    if (!fixed || !pool) return null;
    return Object.fromEntries((['meaning', 'order', 'write'] as CollKind[]).map(k => [k, buildCollSet(fixed, k, pool, extraVi).length])) as Record<CollKind, number>;
  }, [fixed, pool, extraVi]);
  const formSets = useMemo(() => {
    if (!fixed) return null;
    return Object.fromEntries((['pos', 'order', 'fill'] as FormKind[]).map(k => [k, buildFormSet(fixed, k, extraVi).length])) as Record<FormKind, number>;
  }, [fixed, extraVi]);

  if (word === undefined || !pool) return null;
  if (!word) return <div className="panel">Không tìm thấy từ này. <Link to="/decks">Về Bộ từ</Link></div>;

  const start = (t: Tab, kind: CollKind | FormKind) => {
    const w = fixed ?? word;
    const qs: AnyQ[] = t === 'coll' ? buildCollSet(w, kind as CollKind, pool, extraVi) : buildFormSet(w, kind as FormKind, extraVi);
    if (qs.length) setRun({ tab: t, kind, queue: qs, total: qs.length, done: 0, wrong: new Set(), streak: { current: 0, best: 0 }, seq: 0 });
  };

  const header = (
    <div className="panel wp-head">
      <div className="wp-head-main">
        <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
          <span className="wp-term">{word.term}</span><Speak text={word.term} />
          {word.level && <LevelBadge level={word.level} manual={!!word.levelManual} />}
        </div>
        <Ipa word={word} pos />
        <div className="wp-meaning">{word.meaning}</div>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" onClick={() => nav(-1)}>← Quay lại</button>
        <Link className="btn" to={`/word/${word.id}`}>✏️ Sửa từ</Link>
      </div>
    </div>
  );

  if (run) {
    const cur = run.queue[0];
    const label = run.tab === 'coll' ? COLL_LABEL[run.kind as CollKind] : FORM_LABEL[run.kind as FormKind];
    const answer = (ok: boolean) => {
      if (!ok && !run.wrong.size) markMissed(word.id!, Date.now(), { pullDue: false }).catch(() => {});
      setRun(r => {
        if (!r) return r;
        const [head, ...rest] = r.queue;
        const again = head.key.endsWith('-again');
        const wrong = new Set(r.wrong);
        if (!ok) wrong.add(head.key.replace(/-again$/, ''));
        // A wrong question comes back once at the end (not for writing: a new sentence is a new question).
        const queue = ok || again || head.kind === 'write' ? rest : [...rest, { ...head, key: head.key + '-again' } as AnyQ];
        return { ...r, queue, done: r.done + (queue.length < r.queue.length ? 1 : 0), wrong, streak: nextStreak(r.streak, ok), seq: r.seq + 1 };
      });
    };
    if (!cur) {
      return (
        <div className="stack">
          {header}
          <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
            <Confetti /><div className="term">Xong! 🎉</div>
            <p className="muted" style={{ margin: 0 }}>{run.tab === 'coll' ? 'Collocation' : 'Word formation'} · {label} · đúng ngay lần đầu <b>{run.total - run.wrong.size}/{run.total}</b></p>
            <p style={{ margin: 0 }}>🔥 Chuỗi đúng dài nhất: <b>{run.streak.best}</b></p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn primary" onClick={() => start(run.tab, run.kind)}>Làm lại</button>
              <button className="btn" onClick={() => setRun(null)}>Chọn bài khác</button>
            </div>
          </div>
        </div>
      );
    }
    const k = cur.key + run.seq;
    const modelFor = (q: CollQuestion & { kind: 'write' }) => [...examplesForPhrase(word, q.coll.phrase), ...(extra[sentenceKey(q.coll.phrase)] ?? [])][0]?.en;
    return (
      <div className="stack">
        {header}
        <div>
          <div className="row spread small muted" style={{ marginBottom: 8 }}>
            <span><b>{run.tab === 'coll' ? 'Collocation' : 'Word formation'} · {label}</b>{cur.key.endsWith('-again') && ' · hỏi lại câu sai'}</span>
            <span className="row" style={{ gap: 10 }}>
              <span className={`streak ${run.streak.current >= 3 ? 'hot' : ''}`}>🔥 {run.streak.current}</span>
              <span>{run.done}/{run.total} · <a href="#" onClick={e => { e.preventDefault(); setRun(null); }}>Dừng</a></span>
            </span>
          </div>
          <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
          <PageFlip id={k}>
          {(cur.kind === 'meaning' || cur.kind === 'pos') && <ChoiceCard key={k} q={cur as ChoiceQ} onDone={answer} />}
          {cur.kind === 'order' && <OrderCard key={k} q={cur} onDone={answer} />}
          {cur.kind === 'fill' && <FillCard key={k} q={cur} onDone={answer} />}
          {cur.kind === 'write' && <WriteCard key={k} q={cur} model={modelFor(cur)} onDone={answer}
            onAttempt={(text, ok) => { saveAttempt(word, { phrase: cur.coll.phrase, mode: 'write', text, correct: ok }).catch(() => {}); }} />}
          </PageFlip>
        </div>
      </div>
    );
  }

  const fam = wordFamily(word);
  const colls = word.collocations.filter(c => c.phrase.trim());
  return (
    <div className="stack">
      {header}
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === 'coll'} className={tab === 'coll' ? 'on' : ''} onClick={() => setTab('coll')}>Collocations ({colls.length})</button>
        <button role="tab" aria-selected={tab === 'form'} className={tab === 'form' ? 'on' : ''} onClick={() => setTab('form')}>Word formation ({fam.length})</button>
      </div>

      {tab === 'coll' && (
        <>
          <ExerciseTiles labels={COLL_LABEL} hints={COLL_HINT} counts={collSets} icons={{ meaning: '🔤', order: '🧩', write: '✍️' }}
            onPick={k => start('coll', k)} empty="Từ này chưa có collocation." />
          {colls.length === 0 ? (
            <div className="panel muted">Chưa có collocation. <Link to={`/word/${word.id}`}>Thêm trong trang sửa từ</Link> (có gợi ý tự động).</div>
          ) : (
            <div className="wp-list">
              {colls.map(c => {
                const own = examplesForPhrase(word, c.phrase);
                const fetched = own.length ? [] : extra[sentenceKey(c.phrase)];
                return (
                  <div key={c.phrase} className="wp-item">
                    <div className="wp-item-head"><FramedPhrase className="wp-phrase" phrase={c.phrase} own={own.map(e => e.en)} /><Speak text={c.phrase} /><SuspectBadge phrase={c.phrase} /><Meaning stored={c.meaning} mt={mt[c.phrase.trim()]} onUse={m => setCollMeaning(word.id!, c.phrase, m)}
                      doubt={doubt.has(c.phrase.trim()) ? mt[reTr(c.phrase)] ?? null : undefined} /></div>
                    <Examples own={own} fetched={fetched} phrase={c.phrase} loading={loading > 0} mt={mt}
                      onSave={ex => saveExample(word.id!, ex)} onSaveVi={(en, vi) => setExampleVi(word.id!, en, vi)} />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'form' && (
        <>
          <ExerciseTiles labels={FORM_LABEL} hints={FORM_HINT} counts={formSets} icons={{ pos: '🏷️', order: '🧩', fill: '🔁' }}
            onPick={k => start('form', k)} empty="Cần thêm dạng từ." />
          <div className="wp-list">
            {fam.map((f, i) => {
              const own = examplesForForm(word, f.word);
              const fetched = own.length ? [] : extra[sentenceKey(f.word)];
              const p = normPos(f.pos);
              return (
                <div key={f.word} className="wp-item">
                  <div className="wp-item-head">
                    <b className="wp-phrase">{f.word}</b><Speak text={f.word} />
                    {p ? <span className="wp-pos">{POS_LABEL[p]}</span> : f.pos ? <span className="wp-pos">{f.pos}</span> : null}
                    {i === 0 && <span className="tiny muted">từ gốc</span>}
                    {i === 0 ? <span className="wp-item-meaning">{f.meaning}</span>
                      : <Meaning stored={f.meaning} mt={mt[f.word.trim()]} onUse={m => setFormMeaning(word, f.word, m)} />}
                  </div>
                  <Examples own={own.slice(0, 2)} fetched={fetched?.slice(0, 2)} phrase={f.word} loading={loading > 0} mt={mt}
                    onSave={ex => saveExample(word.id!, ex)} onSaveVi={(en, vi) => setExampleVi(word.id!, en, vi)} />
                </div>
              );
            })}
          </div>
          {fam.length < 2 && <div className="panel muted small">Từ này chưa có dạng từ (word formation). <Link to={`/word/${word.id}`}>Thêm trong trang sửa từ</Link>: có nút gợi ý dạng từ tự động.</div>}
          {fam.some(f => !normPos(f.pos)) && <div className="small muted">Dạng từ chưa ghi từ loại sẽ không có trong bài "Chọn từ loại".</div>}
        </>
      )}
    </div>
  );
}

function ExerciseTiles<K extends string>({ labels, hints, counts, icons, onPick, empty }:
  { labels: Record<K, string>; hints: Record<K, string>; counts: Record<K, number> | null; icons: Record<K, string>; onPick: (k: K) => void; empty: string }) {
  return (
    <div className="wp-tiles">
      {(Object.keys(labels) as K[]).map(k => {
        const n = counts?.[k] ?? 0;
        return (
          <button key={k} className="wp-tile" disabled={!n} onClick={() => onPick(k)} title={hints[k]}>
            <span className="wp-tile-icon" aria-hidden="true">{icons[k]}</span>
            <span className="wp-tile-text">
              <span className="wp-tile-name">{labels[k]}</span>
              <span className="tiny muted">{n ? `${hints[k]} · ${n} câu` : `${hints[k]} · ${k === 'order' || k === 'fill' ? 'chưa có câu ví dụ phù hợp' : empty}`}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The stored meaning, or (when it is missing or not Vietnamese) a machine translation with a button to keep it. */
function Meaning({ stored, mt, onUse, doubt }: { stored: string; mt?: string; onUse: (m: string) => void; doubt?: string | null }) {
  if (!badMeaning(stored) && doubt !== undefined) {
    const better = doubt && doubt.trim().toLowerCase() !== stored.trim().toLowerCase() ? doubt : '';
    return (
      <span className="wp-item-meaning">
        {stored} <span className="suspect" title="Nghĩa này giống hệt nghĩa của cụm khác hoặc của chính từ, có thể bị chép nhầm">⚠ nghĩa trùng</span>
        {better && <span className="tiny"> · gợi ý: {better} <span className="wp-mt">dịch máy</span> <button className="link-btn tiny" onClick={() => onUse(better)}>Dùng nghĩa này</button></span>}
      </span>
    );
  }
  if (!badMeaning(stored)) return <span className="wp-item-meaning">{stored}</span>;
  return (
    <span className="wp-item-meaning">
      {stored?.trim() && <s className="muted" title="Nghĩa đã lưu không phải tiếng Việt">{stored}</s>}{' '}
      {mt ? <>{mt} <span className="wp-mt">dịch máy</span> <button className="link-btn tiny" onClick={() => onUse(mt)}>Lưu nghĩa này</button></>
        : mt === '' ? <span className="tiny">chưa có nghĩa tiếng Việt</span> : <span className="tiny">đang dịch…</span>}
    </span>
  );
}

function Examples({ own, fetched, phrase, loading, mt, onSave, onSaveVi }: {
  own: Example[]; fetched?: Example[]; phrase: string; loading: boolean; mt: Record<string, string>;
  onSave: (ex: Example) => void; onSaveVi: (en: string, vi: string) => void;
}) {
  const vi = (e: Example) => mt[e.en.trim()];
  if (own.length) return <ul className="wp-ex">{own.map((e, i) => <ExLine key={i} e={e} phrase={phrase} mtVi={vi(e)} onSaveVi={v => onSaveVi(e.en, v)} />)}</ul>;
  if (fetched === undefined) return <div className="tiny muted">{loading ? 'Đang tìm câu ví dụ…' : 'Chưa tải được câu ví dụ (mạng chậm hoặc mất mạng). Mở lại trang để thử lại.'}</div>;
  if (!fetched.length) return <div className="tiny muted">Chưa có câu ví dụ (không tìm thấy trên Tatoeba).</div>;
  return (
    <ul className="wp-ex">
      {fetched.map((e, i) => <ExLine key={i} e={e} phrase={phrase} mtVi={vi(e)} extra={<>
        <span className="tiny muted"> · Tatoeba </span><button className="link-btn tiny" onClick={() => onSave(e.vi?.trim() ? e : { ...e, vi: vi(e) ?? '' })}>Lưu vào từ</button>
      </>} />)}
    </ul>
  );
}

/** One example: English with the phrase marked, then its Vietnamese (stored, or machine-translated and marked so). */
function ExLine({ e, phrase, extra, mtVi, onSaveVi }: { e: Example; phrase: string; extra?: ReactNode; mtVi?: string; onSaveVi?: (vi: string) => void }) {
  const stored = e.vi?.trim();
  return (
    <li>
      <span><Marked text={e.en} phrase={phrase} /></span> <Speak text={e.en} />{extra}
      {stored ? <div className="small muted">{stored}</div>
        : mtVi ? <div className="small muted">{mtVi} <span className="wp-mt">dịch máy</span>
            {onSaveVi && <> <button className="link-btn tiny" onClick={() => onSaveVi(mtVi)}>Lưu bản dịch</button></>}</div>
        : mtVi === undefined ? <div className="tiny muted">Đang dịch…</div> : null}
    </li>
  );
}

/** The word with missing / non-Vietnamese collocation and form meanings, and missing example translations, filled from machine translation. */
function withVietnamese(w: Word, mt: Record<string, string>): Word {
  return {
    ...w,
    collocations: w.collocations.map(c => (badMeaning(c.meaning) && mt[c.phrase.trim()] ? { ...c, meaning: mt[c.phrase.trim()] } : c)),
    forms: w.forms?.map(f => (badMeaning(f.meaning) && mt[f.word.trim()] ? { ...f, meaning: mt[f.word.trim()] } : f)),
    examples: w.examples.map(e => (!e.vi?.trim() && mt[e.en.trim()] ? { ...e, vi: mt[e.en.trim()] } : e)),
  };
}
