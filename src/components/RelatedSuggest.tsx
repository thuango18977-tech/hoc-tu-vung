import { useEffect, useRef, useState } from 'react';
import { fetchForms, fetchSynAnt } from '../lib/related';
import { translateVi } from '../lib/suggest';
import type { WordForm } from '../lib/types';
import { Speak } from './ui';

type Form = Omit<WordForm, 'meaning'> & { picking?: boolean };

interface Props {
  term: string;
  forms: WordForm[];
  synonyms: string[];
  antonyms: string[];
  onAddForm: (f: WordForm) => void;
  onAddSynonym: (w: string) => void;
  onAddAntonym: (w: string) => void;
  autoLoad?: boolean;
}

const has = (list: string[], w: string) => list.some(x => x.toLowerCase() === w.toLowerCase());

/** Suggests word formation (related forms), synonyms and antonyms for `term`. */
export default function RelatedSuggest(p: Props) {
  const [forms, setForms] = useState<Form[] | null>(null);
  const [syn, setSyn] = useState<string[] | null>(null);
  const [ant, setAnt] = useState<string[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const run = useRef(0);
  const key = p.term.trim().toLowerCase();
  const auto = useRef(p.autoLoad);
  auto.current = p.autoLoad;

  const load = async () => {
    if (!key) return;
    const id = ++run.current;
    setStatus('loading'); setForms(null); setSyn(null); setAnt(null);
    const [fr, sa] = await Promise.allSettled([fetchForms(p.term), fetchSynAnt(p.term)]);
    if (id !== run.current) return;
    if (fr.status === 'rejected' && sa.status === 'rejected') { setStatus('error'); return; }
    setForms(fr.status === 'fulfilled' ? fr.value : []);
    setSyn(sa.status === 'fulfilled' ? sa.value.synonyms : []);
    setAnt(sa.status === 'fulfilled' ? sa.value.antonyms : []);
    setStatus('idle');
  };

  useEffect(() => {
    run.current++; setForms(null); setSyn(null); setAnt(null); setStatus('idle');
    if (!auto.current || !key) return;
    const t = setTimeout(load, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pickForm = async (i: number) => {
    const f = forms![i];
    setForms(cur => cur && cur.map((x, j) => j === i ? { ...x, picking: true } : x));
    p.onAddForm({ word: f.word, pos: f.pos, meaning: await translateVi(f.word) });
    setForms(cur => cur && cur.map((x, j) => j === i ? { ...x, picking: false } : x));
  };

  if (!key) return null;
  const pickedForms = p.forms.map(f => f.word);
  const loaded = forms !== null;
  return (
    <div className="suggest">
      <div className="row spread">
        <b className="small">Gợi ý dạng từ, đồng nghĩa, trái nghĩa cho “{p.term.trim()}”</b>
        <button className="btn small-btn" onClick={load} disabled={status === 'loading'}>{loaded ? 'Tải lại' : 'Gợi ý'}</button>
      </div>
      {status === 'loading' && <div className="muted small">Đang tìm…</div>}
      {status === 'error' && <div className="warn small">Không tải được gợi ý (cần kết nối mạng). Bạn vẫn có thể tự nhập bên dưới.</div>}
      {loaded && (
        <>
          <div className="small"><b>Word formation</b></div>
          {forms!.length ? (
            <ul className="suggest-list">
              {forms!.map((f, i) => {
                const done = has(pickedForms, f.word);
                return (
                  <li key={f.word} className={done ? 'done' : ''}>
                    <div className="suggest-main"><b>{f.word}</b> <span className="muted small">({f.pos})</span> <Speak text={f.word} /></div>
                    <button className={`btn ${done ? '' : 'primary'}`} disabled={done || f.picking} onClick={() => pickForm(i)}>
                      {done ? '✓ Đã chọn' : f.picking ? 'Đang dịch…' : '+ Chọn'}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <div className="muted small">Không tìm thấy dạng từ khác.</div>}
          <ChipPicker label="Đồng nghĩa" words={syn!} picked={p.synonyms} onPick={p.onAddSynonym} />
          <ChipPicker label="Trái nghĩa" words={ant!} picked={p.antonyms} onPick={p.onAddAntonym} />
        </>
      )}
      <div className="muted tiny">Nguồn: Datamuse (WordNet), Free Dictionary API (Wiktionary), MyMemory (dịch máy). Bấm vào từ để chọn.</div>
    </div>
  );
}

function ChipPicker({ label, words, picked, onPick }: { label: string; words: string[]; picked: string[]; onPick: (w: string) => void }) {
  return (
    <div>
      <div className="small"><b>{label}</b></div>
      {words.length ? (
        <div className="chips">
          {words.map(w => {
            const done = has(picked, w);
            return <button key={w} className={`chip ${done ? 'on' : ''}`} disabled={done} onClick={() => onPick(w)}>{done ? '✓ ' : '+ '}{w}</button>;
          })}
        </div>
      ) : <div className="muted small">Không tìm thấy.</div>}
    </div>
  );
}
