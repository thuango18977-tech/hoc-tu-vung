import { useEffect, useRef, useState } from 'react';
import { dictLinks, hasMeaning, lookup, type DictResult } from '../lib/dictionary';
import { translateVi } from '../lib/suggest';
import { refreshFetch } from '../lib/httpcache';
import { rankBySense, senseOptions, senseScore, type SenseOption } from '../lib/sense';
import type { ChosenSense, Example } from '../lib/types';
import { Speak } from './ui';

interface Props {
  term: string;
  ipa: string;
  pos: string;
  meaning: string;
  examples: Example[];
  onIpa: (ipa: string) => void;
  onPos: (pos: string) => void;
  onToggleMeaning: (m: string) => void;
  onAddExample: (ex: Example) => void;
  /** The sense the user picked; picking replaces the meaning and part of speech. */
  sense?: ChosenSense;
  onPickSense: (s: SenseOption) => void;
  autoLoad?: boolean;
}

const play = (src: string) => { new Audio(src).play().catch(() => {}); };

/** Looks the term up in the dictionaries: IPA, Vietnamese meanings by part of speech, and context sentences. */
export default function DictionarySuggest(p: Props) {
  const [res, setRes] = useState<DictResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'more' | 'error'>('idle');
  const [picking, setPicking] = useState<string>('');
  const [allEn, setAllEn] = useState(false);
  const [allSenses, setAllSenses] = useState(false);
  const [otherEx, setOtherEx] = useState(false);
  const run = useRef(0);
  const key = p.term.trim().toLowerCase();
  const auto = useRef(p.autoLoad);
  auto.current = p.autoLoad;

  const load = async (fresh = false) => {
    if (!key) return;
    const id = ++run.current;
    setStatus('loading'); setRes(null);
    try {
      // Meanings show as soon as the dictionaries answer; online sentences are added when they arrive.
      const r = await lookup(p.term, fresh ? refreshFetch : undefined, part => { if (id === run.current) { setRes(part); setStatus('more'); } });
      if (id === run.current) { setRes(r); setStatus('idle'); }
    } catch {
      if (id === run.current) { setRes(null); setStatus('error'); }
    }
  };

  useEffect(() => {
    run.current++; setRes(null); setStatus('idle');
    if (!auto.current || !key) return;
    const t = setTimeout(load, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pickExample = async (ex: Example) => {
    setPicking(ex.en);
    p.onAddExample({ en: ex.en, vi: ex.vi || await translateVi(ex.en) });
    setPicking('');
  };

  if (!key) return null;
  const empty = res && !res.prons.length && !res.senses.length && !res.examples.length;
  const hasEx = (en: string) => p.examples.some(x => x.en.trim().toLowerCase() === en.toLowerCase());
  return (
    <div className="suggest">
      <div className="row spread">
        <b className="small">Từ điển: “{p.term.trim()}”</b>
        <button className="btn small-btn" onClick={() => load(!!res)} disabled={status === 'loading'}>{res ? 'Tra lại' : 'Tra từ'}</button>
      </div>
      {status === 'loading' && <div className="muted small">Đang tra từ điển…</div>}
      {status === 'more' && <div className="muted tiny">Đang tìm thêm câu ví dụ trên Tatoeba…</div>}
      {status === 'error' && <div className="warn small">Không tra được (cần kết nối mạng). Bạn vẫn có thể tự nhập.</div>}
      {empty && <div className="muted small">Không tìm thấy từ này trong từ điển. Kiểm tra chính tả, hoặc thử dạng gốc của từ.</div>}
      {res && !empty && (
        <>
          {res.prons.length > 0 && (
            <div>
              <div className="small"><b>IPA</b> <span className="muted tiny">bấm để điền</span></div>
              <div className="chips">
                {res.prons.map(x => (
                  <span key={x.ipa} className="row" style={{ gap: 2 }}>
                    <button className={`chip ${p.ipa === x.ipa ? 'on' : ''}`} onClick={() => p.onIpa(x.ipa)}>
                      {p.ipa === x.ipa ? '✓ ' : ''}{x.accent && <span className="tiny" style={{ opacity: .75 }}>{x.accent} </span>}{x.ipa}
                    </button>
                    {x.audio
                      ? <button className="icon-btn" title={`Nghe giọng ${x.accent || 'gốc'}`} aria-label="Nghe" onClick={() => play(x.audio!)}>🔊</button>
                      : null}
                  </span>
                ))}
                {!res.prons.some(x => x.audio) && <Speak text={p.term.trim()} />}
              </div>
            </div>
          )}
          {(() => {
            const opts = senseOptions(res.senses);
            if (!opts.length) return null;
            const chosen = (o: SenseOption) => (p.sense ? p.sense.vi === o.vi && p.sense.pos === o.pos : p.meaning.trim().toLowerCase() === o.vi.toLowerCase());
            return (
              <div className="stack" style={{ gap: 6 }}>
                <div className="small"><b>Bạn học nghĩa nào?</b> <span className="muted tiny">chọn 1 nghĩa: collocation và câu ví dụ sẽ đi theo nghĩa này</span></div>
                <div className="sense-cards">
                  {opts.map(o => (
                    <button key={o.pos + o.vi} className={`sense-card ${chosen(o) ? 'on' : ''}`} onClick={() => p.onPickSense(o)}>
                      <span className="tiny muted">{o.pos}{o.agreed ? ' · ★ 2 từ điển cùng cho' : ''}</span>
                      <b>{chosen(o) ? '✓ ' : ''}{o.vi}</b>
                      {o.en && <span className="tiny muted">{o.en.length > 70 ? o.en.slice(0, 68) + '…' : o.en}</span>}
                    </button>
                  ))}
                </div>
                <button className="link-btn small" onClick={() => setAllSenses(!allSenses)}>{allSenses ? 'Ẩn các nghĩa khác' : 'Xem tất cả nghĩa (thêm nghĩa phụ)'}</button>
              </div>
            );
          })()}
          {(allSenses || !senseOptions(res.senses).length) && res.senses.map(s => (
            <div key={s.pos} className="dict-sense">
              <div className="small">
                <button className={`chip ${p.pos === s.pos ? 'on' : ''}`} title="Điền từ loại" onClick={() => p.onPos(s.pos)}>
                  {p.pos === s.pos ? '✓ ' : ''}{s.pos}
                </button>
              </div>
              {s.vi.length > 0
                ? <div className="chips">
                    {s.vi.slice(0, 12).map(m => {
                      const on = hasMeaning(p.meaning, m);
                      const hint = s.hints?.[m];
                      const agreed = s.agreed?.includes(m);
                      const title = [agreed && 'Cả Wiktionary tiếng Việt và tiếng Anh đều cho nghĩa này', hint && `Nghĩa ứng với: ${hint}`].filter(Boolean).join('. ');
                      return (
                        <button key={m} className={`chip ${on ? 'on' : ''}`} title={title || undefined} onClick={() => p.onToggleMeaning(m)}>
                          {on ? '✓ ' : agreed ? '★ ' : '+ '}{m}
                          {hint && <span className="tiny" style={{ opacity: .65 }}> · {hint.length > 40 ? hint.slice(0, 38) + '…' : hint}</span>}
                        </button>
                      );
                    })}
                  </div>
                : <div className="muted small">Chưa có nghĩa tiếng Việt cho từ loại này; xem nghĩa tiếng Anh bên dưới.</div>}
              {s.en.length > 0 && (
                <ol className="dict-en small muted">
                  {s.en.slice(0, allEn ? 20 : 2).map(d => <li key={d}>{d}</li>)}
                </ol>
              )}
            </div>
          ))}
          {(allSenses || !senseOptions(res.senses).length) && res.senses.some(s => s.en.length > 2) && (
            <button className="link-btn small" onClick={() => setAllEn(!allEn)}>{allEn ? 'Thu gọn định nghĩa tiếng Anh' : 'Xem thêm định nghĩa tiếng Anh'}</button>
          )}
          {res.examples.length > 0 && (() => {
            // Only sentences whose translation shows the chosen meaning are offered; the rest wait behind a button.
            const ranked = rankBySense(res.examples, [p.meaning]);
            const fits = ranked.filter(e => (senseScore(e.vi, [p.meaning]) ?? 0) > 0);
            const rest = ranked.filter(e => !fits.includes(e));
            const shown = otherEx ? ranked : fits;
            return (
            <div>
              <div className="small"><b>Câu ngữ cảnh</b>{p.meaning.trim() ? <span className="muted tiny"> theo nghĩa “{p.meaning.trim()}”</span> : null}</div>
              {!p.meaning.trim() && !otherEx && <div className="muted small">Chọn nghĩa ở trên để xem câu ví dụ đúng nghĩa.</div>}
              {p.meaning.trim() && !fits.length && !otherEx && <div className="muted small">Chưa có câu nào chắc chắn đúng nghĩa này.</div>}
              <ul className="suggest-list">
                {shown.map(ex => {
                  const done = hasEx(ex.en);
                  // Whether the translation carries the meaning in the "Nghĩa" field: the free sense check.
                  const fit = senseScore(ex.vi, [p.meaning]);
                  return (
                    <li key={ex.en} className={done ? 'done' : ''}>
                      <div className="suggest-main">
                        <div>{ex.en} <Speak text={ex.en} /></div>
                        {ex.vi && <div className="muted small">{ex.vi}
                          {fit !== null && (fit > 0
                            ? <span className="sense-ok" title="Bản dịch có nghĩa bạn đã chọn"> ✓ đúng nghĩa</span>
                            : <span className="sense-off" title="Bản dịch không có nghĩa bạn đã chọn: câu có thể dùng từ theo nghĩa khác"> · nghĩa khác?</span>)}
                        </div>}
                      </div>
                      <button className={`btn ${done ? '' : 'primary'}`} disabled={done || picking === ex.en} onClick={() => pickExample(ex)}>
                        {done ? '✓ Đã chọn' : picking === ex.en ? 'Đang dịch…' : '+ Chọn'}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {rest.length > 0 && (
                <button className="link-btn small" onClick={() => setOtherEx(!otherEx)}>
                  {otherEx ? 'Chỉ hiện câu đúng nghĩa' : `Hiện thêm ${rest.length} câu chưa chắc đúng nghĩa`}
                </button>
              )}
            </div>
            );
          })()}
        </>
      )}
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="muted">Đối chiếu:</span>
        {dictLinks(p.term).map(l => (
          <a key={l.url} className="chip" href={l.url} target="_blank" rel="noopener noreferrer" title={l.title}>{l.label} ↗</a>
        ))}
      </div>
      <div className="muted tiny">Nguồn: Free Dictionary API, Wiktionary tiếng Việt và tiếng Anh, Tatoeba; câu chưa có bản dịch được dịch máy (MyMemory) khi chọn. ★ là nghĩa cả hai từ điển cùng cho (đáng tin nhất, xếp đầu). Chữ xám sau nghĩa cho biết nghĩa đó ứng với nét nghĩa tiếng Anh nào. Bấm nghĩa để thêm vào ô Nghĩa, bấm lại để bỏ. Nên đối chiếu Cambridge/Oxford với từ quan trọng.</div>
    </div>
  );
}
