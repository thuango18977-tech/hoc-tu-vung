import { useEffect, useState } from 'react';
import { FrameHint } from '../components/Frame';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { listFolders } from '../lib/folders';
import { StatePill } from '../components/ui';
import CollocationSuggest from '../components/CollocationSuggest';
import RelatedSuggest from '../components/RelatedSuggest';
import PhrasalSuggest from '../components/PhrasalSuggest';
import DictionarySuggest from '../components/DictionarySuggest';
import { toggleMeaning } from '../lib/dictionary';
import { addPicked } from '../lib/suggest';
import { addForm, addWord } from '../lib/related';
import { LEVELS, levelFor } from '../lib/cefr';
import type { CefrLevel, Word } from '../lib/types';
import { recordWordDeletion } from '../lib/sync';
import { fillWordExamples, isPhrasalVerb, mergeExamples } from '../lib/examples';
import { ExampleFor } from '../components/ExampleFor';
import { isNegativeExample, negativeWords } from '../lib/tone';

/** Whether the folder picker is open; remembered on this device. Closed by default since the list can be long. */
const FOLDERS_OPEN_KEY = 'wordedit-folders-open';

const blankWord = (deckId: number): Word => ({
  deckId, term: '', termKey: '', meaning: '', collocations: [], examples: [],
  state: 'new', srs: null, nextCollocation: 0, createdAt: Date.now(),
});


export default function WordEdit() {
  const param = useParams().id;
  const isNew = param === 'new';
  const id = Number(param);
  const nav = useNavigate();
  const [search] = useSearchParams();
  const [w, setW] = useState<Word | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');
  const [newDeck, setNewDeck] = useState('');
  const [autoLv, setAutoLv] = useState<CefrLevel | null | undefined>(undefined);
  const [filling, setFilling] = useState(false);
  /** Finds example sentences (with Vietnamese) for collocations / phrasal verbs / forms that have none, in the background. */
  const autoFill = async (wid: number) => {
    setFilling(true);
    try {
      const r = await fillWordExamples(wid);
      if (r.word && (r.added || r.translated)) setW(cur => cur && cur.id === wid ? { ...cur, examples: mergeExamples(cur.examples, r.word!.examples) } : cur);
    } finally { setFilling(false); }
  };
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const folders = useLiveQuery(() => listFolders(), []);
  const [foldersOpen, setFoldersOpen] = useState(() => { try { return localStorage.getItem(FOLDERS_OPEN_KEY) === '1'; } catch { return false; } });
  const attempts = useLiveQuery(() => isNew ? [] : db.attempts.where('wordId').equals(id).reverse().sortBy('at'), [id, isNew]);
  useEffect(() => {
    if (isNew) setW(blankWord(Number(search.get('deck')) || 0));
    else db.words.get(id).then(x => setW(x ?? null));
  }, [id, isNew, search]);
  useEffect(() => {
    if (isNew && w && !w.deckId && decks?.length) setW({ ...w, deckId: decks[0].id! });
  }, [isNew, w, decks]);
  const lookTerm = w?.term ?? '', lookPos = w?.pos ?? '';
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => levelFor(lookTerm, lookPos).then(l => { if (live) setAutoLv(l); }).catch(() => {}), 250);
    return () => { live = false; clearTimeout(t); };
  }, [lookTerm, lookPos]);
  if (!w || !decks) return null;

  const set = (patch: Partial<Word>) => { setW({ ...w, ...patch }); setSaved(false); setErr(''); };
  /** Applies a picked suggestion to the form, and saves it at once for an existing word. */
  const pickInto = async (fn: (x: Word) => Partial<Word>) => {
    setW(cur => cur && { ...cur, ...fn(cur) });
    if (isNew) { setSaved(false); return; }
    await db.transaction('rw', db.words, async () => {
      const stored = await db.words.get(id);
      if (stored) await db.words.update(id, fn(stored));
    });
    setSaved(true);
    autoFill(id);
  };
  const forms = w.forms ?? [], synonyms = w.synonyms ?? [], antonyms = w.antonyms ?? [];
  const save = async () => {
    const term = w.term.trim(), meaning = w.meaning.trim(), termKey = term.toLowerCase();
    if (!term || !meaning) { setErr('Cần nhập từ và nghĩa.'); return; }
    let deckId = w.deckId;
    if (isNew && (deckId === -1 || !deckId)) {
      const name = newDeck.trim() || 'Bộ từ của tôi';
      deckId = (await db.decks.where('name').equals(name).first())?.id ?? await db.decks.add({ name, createdAt: Date.now() });
    }
    const dup = await db.words.where('[deckId+termKey]').equals([deckId, termKey]).first();
    if (dup && dup.id !== w.id) { setErr(`Bộ này đã có từ "${dup.term}".`); return; }
    const rec: Word = {
      ...w, deckId, term, termKey, meaning,
      collocations: w.collocations.filter(c => c.phrase.trim()),
      examples: w.examples.filter(e => e.en.trim()),
      forms: forms.filter(f => f.word.trim()),
      ...(w.levelManual ? {} : { level: await levelFor(term, w.pos), levelManual: false }),
    };
    if (isNew) {
      const newId = await db.words.add({ ...rec, createdAt: Date.now() });
      nav(`/word/${newId}`, { replace: true });
      autoFill(newId);
    } else {
      await db.words.put(rec);
      autoFill(id);
    }
    setSaved(true);
  };
  const remove = async () => {
    if (!confirm(`Xóa từ "${w.term}" và toàn bộ lịch sử học của nó?`)) return;
    await db.transaction('rw', db.words, db.attempts, db.reviews, db.decks, db.meta, async () => {
      await recordWordDeletion(w);
      await db.words.delete(id);
      await db.attempts.where('wordId').equals(id).delete();
      await db.reviews.where('wordId').equals(id).delete();
    });
    nav('/decks');
  };

  return (
    <div className="stack">
      <div className="row spread"><h1 style={{ margin: 0 }}>{isNew ? 'Thêm từ mới' : 'Sửa từ'}</h1>{!isNew && <div className="row" style={{ gap: 8 }}><StatePill state={w.state} /><button className="btn primary" onClick={() => nav(`/word/${id}/learn`)}>🎯 Luyện từ này</button></div>}</div>
      <div className="panel stack">
        <div className="stack edit-cols">
        <div className="stack">
        {isNew && (
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <label style={{ flex: 1 }}>Vào bộ
              <select value={w.deckId || -1} onChange={e => set({ deckId: Number(e.target.value) })}>
                {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                <option value={-1}>+ Bộ mới…</option>
              </select>
            </label>
            {(w.deckId === -1 || !w.deckId) && <label style={{ flex: 1 }}>Tên bộ mới<input type="text" value={newDeck} placeholder="Bộ từ của tôi" onChange={e => setNewDeck(e.target.value)} /></label>}
          </div>
        )}
        <div className="row word-meta" style={{ flexWrap: 'nowrap' }}>
          <label style={{ flex: 2 }}>Từ<input type="text" autoFocus={isNew} value={w.term} onChange={e => set({ term: e.target.value })} /></label>
          <label style={{ flex: 1 }}>IPA<input type="text" value={w.ipa ?? ''} onChange={e => set({ ipa: e.target.value })} /></label>
          <label style={{ flex: 1 }}>Từ loại<input type="text" value={w.pos ?? ''} onChange={e => set({ pos: e.target.value })} /></label>
          <label style={{ flex: 1.3 }}>Cấp độ CEFR
            <select value={w.levelManual ? (w.level ?? 'none') : 'auto'}
              onChange={e => { const v = e.target.value; set(v === 'auto' ? { levelManual: false, level: autoLv ?? null } : { levelManual: true, level: v === 'none' ? null : v as CefrLevel }); }}>
              <option value="auto">Tự động{autoLv === undefined ? '' : `: ${autoLv ?? 'không rõ'}`}</option>
              {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              <option value="none">Không rõ</option>
            </select>
          </label>
        </div>
        <label>Nghĩa<input type="text" value={w.meaning} onChange={e => set({ meaning: e.target.value })} /></label>
        <DictionarySuggest term={w.term} ipa={w.ipa ?? ''} pos={w.pos ?? ''} meaning={w.meaning} examples={w.examples}
          autoLoad={!w.meaning.trim() || !w.ipa}
          onIpa={ipa => pickInto(() => ({ ipa }))}
          onPos={pos => pickInto(() => ({ pos }))}
          onToggleMeaning={m => pickInto(x => ({ meaning: toggleMeaning(x.meaning, m) }))}
          sense={w.sense}
          onPickSense={o => pickInto(() => ({ meaning: o.vi, pos: o.pos, sense: { pos: o.pos, vi: o.vi, ...(o.en ? { en: o.en } : {}) } }))}
          onAddExample={ex => pickInto(x => ({ examples: x.examples.some(e => e.en.trim().toLowerCase() === ex.en.toLowerCase()) ? x.examples : [...x.examples.filter(e => e.en.trim()), ex] }))} />
        {folders && folders.length > 0 && (() => {
          const inFolders = folders.filter(f => (w.folderIds ?? []).includes(f.id!));
          return (
            <div className="folder-picker">
              <button type="button" className="folder-picker-head small" aria-expanded={foldersOpen}
                onClick={() => { const v = !foldersOpen; setFoldersOpen(v); try { localStorage.setItem(FOLDERS_OPEN_KEY, v ? '1' : '0'); } catch { /* no storage */ } }}>
                <span className="folder-picker-caret" aria-hidden="true">{foldersOpen ? '▾' : '▸'}</span>
                <b>Thư mục</b>
                <span className="muted">
                  {inFolders.length ? `· ${inFolders.map(f => f.name).join(', ')}` : '· chưa ở thư mục nào'}
                  {foldersOpen ? ' (bấm để thêm/bỏ)' : ' (bấm để mở)'}
                </span>
              </button>
              {foldersOpen && (
                <div className="chips">
                  {folders.map(f => {
                    const on = (w.folderIds ?? []).includes(f.id!);
                    return (
                      <button key={f.id} className={`chip ${on ? 'on' : ''}`} style={{ opacity: 1 }} aria-pressed={on}
                        onClick={() => pickInto(x => ({ folderIds: on ? (x.folderIds ?? []).filter(i => i !== f.id) : [...(x.folderIds ?? []), f.id!] }))}>
                        📁 {f.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        <h2>Collocation</h2>
        <CollocationSuggest term={w.term} meaning={w.meaning} pos={w.pos} picked={w.collocations.map(c => c.phrase)} autoLoad={!!w.meaning.trim() && w.collocations.every(c => !c.phrase.trim())}
          onPick={(c, ex) => pickInto(x => addPicked(x, c, ex))} />
        <PhrasalSuggest term={w.term} forms={forms} picked={w.collocations.map(c => c.phrase)}
          onPick={(c, ex) => pickInto(x => addPicked(x, c, ex))} />
        {w.collocations.map((c, i) => (<div key={i}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="text" placeholder="cụm tiếng Anh" value={c.phrase} onChange={e => set({ collocations: w.collocations.map((x, j) => j === i ? { ...x, phrase: e.target.value } : x) })} />
            <input type="text" placeholder="nghĩa" value={c.meaning} onChange={e => set({ collocations: w.collocations.map((x, j) => j === i ? { ...x, meaning: e.target.value } : x) })} />
            <button className="icon-btn" aria-label="Xóa" onClick={() => set({ collocations: w.collocations.filter((_, j) => j !== i) })}>✕</button>
          </div>
          {c.pattern && <div className="tiny muted">Mẫu: <span className="pattern-tag">{c.pattern}</span></div>}
          <FrameHint phrase={c.phrase} own={w.examples.map(e => e.en)} />
          <ExampleFor word={w} phrase={c.phrase} kind={isPhrasalVerb(c.phrase) ? 'pv' : 'coll'} busy={filling} />
        </div>))}
        <div><button className="btn" onClick={() => set({ collocations: [...w.collocations, { phrase: '', meaning: '' }] })}>+ Thêm collocation</button></div>

        </div>
        <div className="stack">
        <h2>Ví dụ</h2>
        {w.examples.map((x, i) => (
          <div className="row ex-edit" style={{ flexWrap: 'nowrap' }} key={i}>
            <input type="text" placeholder="câu tiếng Anh" value={x.en} onChange={e => set({ examples: w.examples.map((y, j) => j === i ? { ...y, en: e.target.value } : y) })} />
            <input type="text" placeholder="dịch" value={x.vi} onChange={e => set({ examples: w.examples.map((y, j) => j === i ? { ...y, vi: e.target.value } : y) })} />
            {x.en.trim() && isNegativeExample(x, w.term) && (
              <span className="pill" style={{ color: '#b7791f', whiteSpace: 'nowrap' }}
                title={`Câu mang ý tiêu cực (${negativeWords(x.en, x.vi ?? '', w.term).join(', ')}): không dùng khi luyện tập. Nên xoá hoặc thay câu khác.`}>Tiêu cực</span>
            )}
            <button className="icon-btn" aria-label="Xóa" onClick={() => set({ examples: w.examples.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <div><button className="btn" onClick={() => set({ examples: [...w.examples, { en: '', vi: '' }] })}>+ Thêm ví dụ</button></div>

        <h2>Word formation, đồng nghĩa, trái nghĩa</h2>
        <RelatedSuggest term={w.term} forms={forms} synonyms={synonyms} antonyms={antonyms}
          autoLoad={!forms.length && !synonyms.length && !antonyms.length}
          onAddForm={f => pickInto(x => ({ forms: addForm(x.forms, f) }))}
          onAddSynonym={s => pickInto(x => ({ synonyms: addWord(x.synonyms, s) }))}
          onAddAntonym={a => pickInto(x => ({ antonyms: addWord(x.antonyms, a) }))} />
        {forms.map((f, i) => (<div key={i}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="text" placeholder="dạng từ" value={f.word} onChange={e => set({ forms: forms.map((x, j) => j === i ? { ...x, word: e.target.value } : x) })} />
            <input type="text" placeholder="từ loại" style={{ width: 110 }} value={f.pos} onChange={e => set({ forms: forms.map((x, j) => j === i ? { ...x, pos: e.target.value } : x) })} />
            <input type="text" placeholder="nghĩa" value={f.meaning} onChange={e => set({ forms: forms.map((x, j) => j === i ? { ...x, meaning: e.target.value } : x) })} />
            <button className="icon-btn" aria-label="Xóa" onClick={() => set({ forms: forms.filter((_, j) => j !== i) })}>✕</button>
          </div>
          {!/\s/.test(f.word.trim()) && <ExampleFor word={w} phrase={f.word} kind="form" busy={filling} />}
        </div>))}
        <div><button className="btn" onClick={() => set({ forms: [...forms, { word: '', pos: '', meaning: '' }] })}>+ Thêm dạng từ</button></div>
        <WordList label="Đồng nghĩa" words={synonyms} onChange={v => set({ synonyms: v })} />
        <WordList label="Trái nghĩa" words={antonyms} onChange={v => set({ antonyms: v })} />
        </div>
        </div>

        <div className="row spread" style={{ marginTop: 20 }}>
          {isNew ? <span /> : <button className="btn bad" onClick={remove}>Xóa từ</button>}
          <div className="row">{err && <span className="small" style={{ color: 'var(--bad)' }}>{err}</span>}{saved && <span className="muted small">Đã lưu</span>}<button className="btn" onClick={() => nav(-1)}>Quay lại</button><button className="btn primary" onClick={save}>Lưu</button></div>
        </div>
      </div>

      {!isNew && <>
      <h2>Câu bạn đã tự đặt</h2>
      <div className="panel">
        {attempts?.length ? attempts.map(a => (
          <div key={a.id} className="ex">
            <div>{a.text}</div>
            <div className="small muted">{a.mode === 'write' ? 'Viết' : 'Nói'} · {a.phrase} · {a.day} · <span style={{ color: a.correct ? 'var(--good)' : 'var(--bad)' }}>{a.correct ? 'dùng đúng' : 'chưa đúng'}</span></div>
          </div>
        )) : <div className="muted">Chưa có câu nào.</div>}
      </div>
      </>}
    </div>
  );
}

function WordList({ label, words, onChange }: { label: string; words: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => { const t = text.trim(); if (t) onChange(addWord(words, t)); setText(''); };
  return (
    <div>
      <div className="small"><b>{label}</b></div>
      <div className="chips">
        {words.map(x => <span key={x} className="chip on" style={{ opacity: 1 }}>{x}<button className="x" style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer' }} aria-label={`Xóa ${x}`} onClick={() => onChange(words.filter(y => y !== x))}>✕</button></span>)}
        <input type="text" style={{ width: 180, padding: '3px 10px' }} placeholder={`+ thêm ${label.toLowerCase()}`} value={text}
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} onBlur={add} />
      </div>
    </div>
  );
}
