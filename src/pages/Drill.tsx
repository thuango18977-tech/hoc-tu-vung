import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { buildQuiz, MODE_LABEL, pickWords, resolveDirection, type Direction, type DrillMode, type DrillSource, type QuizQuestion } from '../lib/drill';
import { useActiveTimer } from '../hooks/useActiveTimer';
import type { Word } from '../lib/types';
import FlashCard from './drill/FlashCard';
import QuizCard from './drill/QuizCard';
import TypeCard from './drill/TypeCard';

interface Setup { mode: DrillMode; dir: Direction; count: number }
const SETUP_KEY = 'drill-setup';
const DEFAULT_SETUP: Setup = { mode: 'flashcard', dir: 'en', count: 20 };

function loadSetup(): Setup {
  try { return { ...DEFAULT_SETUP, ...JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}') }; } catch { return DEFAULT_SETUP; }
}

const DIR_LABEL: Record<Direction, string> = { en: 'Anh → Việt', vi: 'Việt → Anh', mix: 'Trộn cả hai' };
const MODE_HINT: Record<DrillMode, string> = {
  flashcard: 'Lật thẻ xem nghĩa, tự đánh giá đã nhớ hay chưa.',
  quiz: 'Chọn 1 trong 4 đáp án. Phím 1–4 để chọn nhanh.',
  type: 'Cho nghĩa một bên, gõ nghĩa bên còn lại. Chấp nhận thiếu dấu, sai chính tả nhẹ.',
};

type Item = { word: Word; dir: 'en' | 'vi'; key: string; quiz?: QuizQuestion };

function sourceFromParams(p: URLSearchParams): DrillSource {
  if (p.get('folder')) return { kind: 'folder', id: Number(p.get('folder')) };
  if (p.get('deck')) return { kind: 'deck', id: Number(p.get('deck')) };
  return { kind: 'all' };
}

export default function Drill() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const src = sourceFromParams(params);
  const words = useLiveQuery(() => db.words.toArray(), []);
  const folders = useLiveQuery(() => db.folders.orderBy('name').toArray(), []);
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const [setup, setSetup] = useState<Setup>(loadSetup);
  const [run, setRun] = useState<{ queue: Item[]; total: number; done: number; missed: Map<number, Word>; seq: number } | null>(null);
  useActiveTimer(!!run);

  const pool = useMemo(() => (words ? pickWords(words, src, 0, () => 0.5) : []), [words, src.kind, src.id]);
  if (!words || !folders || !decks) return null;

  const update = (patch: Partial<Setup>) => {
    const next = { ...setup, ...patch };
    setSetup(next);
    localStorage.setItem(SETUP_KEY, JSON.stringify(next));
  };
  const srcValue = src.kind === 'all' ? 'all' : `${src.kind}:${src.id}`;
  const setSource = (v: string) => {
    const [kind, id] = v.split(':');
    setParams(kind === 'all' ? {} : { [kind]: id }, { replace: true });
  };

  const makeItem = (w: Word, i: number): Item => {
    const dir = resolveDirection(setup.dir);
    return { word: w, dir, key: `${w.id}-${i}`, quiz: setup.mode === 'quiz' ? buildQuiz(w, words, dir) : undefined };
  };
  const start = (only?: Word[]) => {
    const list = only ?? pickWords(words, src, setup.count);
    if (!list.length) return;
    setRun({ queue: list.map(makeItem), total: list.length, done: 0, missed: new Map(), seq: 0 });
  };

  if (run) {
    const cur = run.queue[0];
    const answer = (ok: boolean) => setRun(r => {
      if (!r) return r;
      const [head, ...rest] = r.queue;
      const missed = new Map(r.missed);
      if (!ok) missed.set(head.word.id!, head.word);
      // A missed word comes back at the end of the round until it is answered right.
      const queue = ok ? rest : [...rest, makeItem(head.word, r.seq + 1)];
      return { ...r, queue, done: ok ? r.done + 1 : r.done, missed, seq: r.seq + 1 };
    });
    if (!cur) {
      const firstTry = run.total - run.missed.size;
      const missed = [...run.missed.values()];
      return (
        <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <div className="term">Xong! 🎉</div>
          <p className="muted" style={{ margin: 0 }}>{MODE_LABEL[setup.mode]} · đúng ngay lần đầu <b>{firstTry}/{run.total}</b> từ</p>
          {missed.length > 0 && <div className="small">Cần ôn thêm: {missed.map(w => w.term).join(', ')}</div>}
          <div className="row" style={{ justifyContent: 'center' }}>
            {missed.length > 0 && <button className="btn primary" onClick={() => start(missed)}>Luyện lại {missed.length} từ sai</button>}
            <button className={`btn ${missed.length ? '' : 'primary'}`} onClick={() => start()}>Luyện lượt mới</button>
            <button className="btn" onClick={() => setRun(null)}>Đổi chế độ</button>
          </div>
        </div>
      );
    }
    return (
      <div>
        <div className="row spread small muted" style={{ marginBottom: 8 }}>
          <span>{MODE_LABEL[setup.mode]}{run.missed.size > 0 && ` · ${run.missed.size} từ sai sẽ hỏi lại`}</span>
          <span>{run.done}/{run.total} · <a href="#/drill" onClick={e => { e.preventDefault(); setRun(null); }}>Dừng</a></span>
        </div>
        <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
        {setup.mode === 'flashcard' && <FlashCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
        {setup.mode === 'quiz' && cur.quiz && <QuizCard key={cur.key} q={cur.quiz} onDone={answer} />}
        {setup.mode === 'type' && <TypeCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
      </div>
    );
  }

  const n = setup.count > 0 ? Math.min(setup.count, pool.length) : pool.length;
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Luyện tập</h1>
      <p className="muted small" style={{ margin: 0 }}>Luyện tự do theo thư mục hoặc bộ từ. Phần này không thay đổi lịch ôn SRS; lịch ôn hằng ngày vẫn ở trang <Link to="/">Hôm nay</Link>.</p>
      {!words.length ? (
        <div className="panel">Chưa có từ nào. <Link to="/import">Nhập bộ từ</Link> trước nhé.</div>
      ) : (
        <div className="panel stack">
          <div>
            <div className="field-label">Học từ</div>
            <select value={srcValue} onChange={e => setSource(e.target.value)}>
              <option value="all">Tất cả từ ({words.length})</option>
              {folders.length > 0 && <optgroup label="Thư mục">
                {folders.map(f => <option key={f.id} value={`folder:${f.id}`}>📁 {f.name} ({words.filter(w => w.folderIds?.includes(f.id!)).length})</option>)}
              </optgroup>}
              <optgroup label="Bộ từ">
                {decks.map(d => <option key={d.id} value={`deck:${d.id}`}>{d.name} ({words.filter(w => w.deckId === d.id).length})</option>)}
              </optgroup>
            </select>
          </div>
          <div>
            <div className="field-label">Chế độ</div>
            <div className="seg">
              {(Object.keys(MODE_LABEL) as DrillMode[]).map(m => (
                <button key={m} className={setup.mode === m ? 'on' : ''} onClick={() => update({ mode: m })}>{MODE_LABEL[m]}</button>
              ))}
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>{MODE_HINT[setup.mode]}</div>
          </div>
          <div>
            <div className="field-label">Hướng</div>
            <div className="seg">
              {(Object.keys(DIR_LABEL) as Direction[]).map(d => (
                <button key={d} className={setup.dir === d ? 'on' : ''} onClick={() => update({ dir: d })}>{DIR_LABEL[d]}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="field-label">Số từ mỗi lượt</div>
            <div className="seg">
              {[10, 20, 50, 0].map(c => (
                <button key={c} className={setup.count === c ? 'on' : ''} onClick={() => update({ count: c })}>{c || 'Tất cả'}</button>
              ))}
            </div>
          </div>
          {setup.mode === 'quiz' && words.length < 4 && <div className="warn small">Cần ít nhất 4 từ để có đủ 4 đáp án; hiện chỉ có {words.length}.</div>}
          <div className="row" style={{ justifyContent: 'center', paddingTop: 8 }}>
            {pool.length
              ? <button className="btn primary big" onClick={() => start()}>Bắt đầu · {n} từ</button>
              : <div className="muted">Nhóm này chưa có từ nào. {src.kind === 'folder' && <Link to={`/folders/${src.id}`}>Thêm từ vào thư mục</Link>}</div>}
          </div>
        </div>
      )}
      {run === null && <div className="small muted" style={{ textAlign: 'center' }}><a href="#/folders" onClick={e => { e.preventDefault(); nav('/folders'); }}>Quản lý thư mục</a></div>}
    </div>
  );
}
