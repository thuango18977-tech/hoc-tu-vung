import { useEffect, useRef, useState } from 'react';
import { FramedPhrase, frameNow } from './Frame';
import { framedText } from '../lib/frames';
import { fetchExample, fetchSuggestions, mapLimit, translateVi } from '../lib/suggest';
import { groupPatterns, handPatterns, type PatternGroup, type PatternItem } from '../lib/patterns';
import { loadCefr, posCode } from '../lib/cefr';
import type { Collocation, Example } from '../lib/types';
import { senseScore } from '../lib/sense';
import { Speak } from './ui';

/** `vi`: translation of the phrase (hand-made or machine); `fixed`: the translation is hand-made. */
interface Item extends PatternItem { example?: Example | null; picking?: boolean; fixed?: boolean }
interface Group extends Omit<PatternGroup, 'items'> { items: Item[] }

/** Whether the phrase's translation or its sentence's translation shows the meaning; null when neither can tell. */
export function phraseFit(it: { vi?: string; example?: Example | null }, meaning: string): 0 | 1 | 2 | null {
  const scores = [senseScore(it.vi ?? '', [meaning]), senseScore(it.example?.vi ?? '', [meaning])];
  return scores.includes(2) ? 2 : scores.includes(1) ? 1 : scores.every(v => v === null) ? null : 0;
}

interface Props {
  term: string;
  picked: string[];
  onPick: (c: Collocation, ex: Example | null) => void;
  autoLoad?: boolean;
  /** The word's chosen meaning: suggestions that show another sense are put aside. */
  meaning?: string;
  /** The word's part of speech as typed ("n", "verb", "danh từ"): picks how patterns are explained. */
  pos?: string;
}

/** The word's part of speech as a CEFR table letter: the typed one, else the first one the CEFR lists give. */
async function posOf(term: string, pos?: string): Promise<string> {
  const typed = posCode(pos);
  if (typed) return typed;
  try {
    const t = await loadCefr();
    const e = t[term.trim().toLowerCase()];
    return e?.match(/[a-z]/)?.[0] ?? '';
  } catch { return ''; }
}

/** Shows common collocations for `term` (with real example sentences) for the user to pick from. */
export default function CollocationSuggest({ term, picked, onPick, autoLoad, meaning = '', pos }: Props) {
  const [others, setOthers] = useState(false);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const run = useRef(0);
  const key = term.trim().toLowerCase();
  const auto = useRef(autoLoad);
  auto.current = autoLoad;

  const setItem = (phrase: string, patch: Partial<Item>) =>
    setGroups(cur => cur && cur.map(g => ({ ...g, items: g.items.map(it => it.phrase === phrase ? { ...it, ...patch } : it) })));

  const load = async () => {
    if (!key) return;
    const id = ++run.current;
    setStatus('loading'); setGroups(null);
    const p = await posOf(term, pos);
    const verb = p === 'v' || handPatterns(term).length > 0;
    let failed = false;
    const found = await fetchSuggestions(term, undefined, verb, 24).catch(() => { failed = true; return []; });
    if (id !== run.current) return;
    const gs: Group[] = groupPatterns(term, found, p, meaning).map(g => ({ ...g, items: g.items.map(i => ({ ...i, fixed: !!i.vi })) }));
    // Offline, the hand-made patterns still show.
    if (failed && !gs.length) { setStatus('error'); return; }
    setGroups(gs); setStatus(failed ? 'error' : 'idle');
    // For each phrase: a sentence and (when not hand-made) a translation, then whether either carries the word's meaning
    // ("bank account" → "tài khoản ngân hàng" fits bank = ngân hàng; "river bank" → "bờ sông" does not).
    const all = gs.flatMap(g => g.items);
    await mapLimit(all, 4, async x => {
      const [example, vi] = await Promise.all([fetchExample(x.phrase), x.fixed ? Promise.resolve(x.vi) : translateVi(framedText(x.phrase, frameNow(x.phrase)))]);
      return { phrase: x.phrase, example, vi };
    }, r => { if (id === run.current) setItem(r.phrase, { example: r.example, vi: r.vi }); });
  };

  useEffect(() => {
    run.current++; setGroups(null); setStatus('idle');
    if (!auto.current || !key) return;
    const t = setTimeout(load, 700);
    return () => clearTimeout(t);
    // Only the term triggers a reload: picking a suggestion must not hide the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pick = async (g: Group, it: Item) => {
    setItem(it.phrase, { picking: true });
    const ex = it.example ?? null;
    const [meaning, vi] = await Promise.all([it.vi ? Promise.resolve(it.vi) : translateVi(framedText(it.phrase, frameNow(it.phrase))), ex && !ex.vi ? translateVi(ex.en) : Promise.resolve(ex?.vi ?? '')]);
    onPick({ phrase: it.phrase, meaning, pattern: `${g.label.toLowerCase()}: ${g.meaning}` }, ex ? { en: ex.en, vi } : null);
    setItem(it.phrase, { picking: false });
  };

  const pickedSet = new Set(picked.map(p => p.trim().toLowerCase()));

  if (!key) return null;
  return (
    <div className="suggest">
      <div className="row spread">
        <b className="small">Gợi ý collocation cho “{term.trim()}”</b>
        <button className="btn small-btn" onClick={load} disabled={status === 'loading'}>{groups ? 'Tải lại' : 'Gợi ý'}</button>
      </div>
      {status === 'loading' && <div className="muted small">Đang tìm các cụm từ hay đi cùng…</div>}
      {status === 'error' && <div className="warn small">{groups?.length ? 'Không tải thêm được gợi ý trên mạng: dưới đây chỉ có các mẫu có sẵn.' : 'Không tải được gợi ý (cần kết nối mạng). Bạn vẫn có thể tự nhập bên dưới.'}</div>}
      {groups && !groups.length && <div className="muted small">Không tìm thấy gợi ý cho từ này. Hãy tự nhập collocation.</div>}
      {!meaning.trim() && <div className="muted small">Chọn nghĩa của từ ở phần Từ điển trước: gợi ý sẽ đi theo nghĩa đó.</div>}
      {groups && groups.length > 0 && (() => {
        const off = (it: Item) => !it.fixed && !!meaning.trim() && it.vi !== undefined && phraseFit(it, meaning) === 0;
        const hidden = groups.flatMap(g => g.items).filter(off).length;
        return (<>
        <div className="pattern-list">
          {groups.map(g => {
            const shown = g.items.filter(it => others || !off(it));
            if (!shown.length) return null;
            return (
              <section key={g.label} className="pattern">
                <div className="pattern-head">
                  <span className="pattern-label">{g.label}</span>
                  <span className="pattern-meaning">{g.meaning}</span>
                  {g.source === 'auto' && <span className="muted tiny" title="Nghĩa của mẫu được suy ra từ loại từ, không phải từ điển">tự suy ra</span>}
                </div>
                <ul className="suggest-list">
                  {shown.map(it => {
                    const done = pickedSet.has(it.phrase.toLowerCase());
                    return (
                      <li key={it.phrase} className={done ? 'done' : ''}>
                        <div className="suggest-main">
                          <div><FramedPhrase phrase={it.phrase} /> <Speak text={it.phrase} />{it.vi && <span className="small"> · {it.vi}</span>}{off(it) && <span className="sense-off small"> · có thể là nghĩa khác của “{term.trim()}”</span>}</div>
                          {it.example === undefined && <div className="muted tiny">đang tìm câu ví dụ…</div>}
                          {it.example && <div className="small muted">{it.example.en}{it.example.vi && <> · {it.example.vi}</>}</div>}
                        </div>
                        <button className={`btn ${done ? '' : 'primary'}`} disabled={done || it.picking} onClick={() => pick(g, it)}>
                          {done ? '✓ Đã chọn' : it.picking ? 'Đang dịch…' : '+ Chọn'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        {hidden > 0 && <button className="link-btn small" onClick={() => setOthers(!others)}>{others ? 'Ẩn cụm thuộc nghĩa khác' : `Hiện thêm ${hidden} cụm có thể thuộc nghĩa khác`}</button>}
        </>);
      })()}
      <div className="muted tiny">Nguồn: mẫu soạn sẵn cho các động từ hay gặp, Datamuse (cụm từ hay gặp), Tatoeba (câu ví dụ), Google Dịch hoặc MyMemory (dịch máy, nên xem lại nghĩa).</div>
    </div>
  );
}
