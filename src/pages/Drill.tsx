import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { BATCH_SIZE, buildQuiz, MODE_LABEL, nextStreak, pickWords, planSteps, requeue, resolveDirection, type Direction, type DrillMode, type DrillSource, type QuizQuestion, type Step, type Streak } from '../lib/drill';
import { useActiveTimer } from '../hooks/useActiveTimer';
import type { Word } from '../lib/types';
import FlashCard from './drill/FlashCard';
import QuizCard from './drill/QuizCard';
import TypeCard from './drill/TypeCard';

interface Setup { mode: DrillMode; dir: Direction; count: number }
const SETUP_KEY = 'drill-setup';
const DEFAULT_SETUP: Setup = { mode: 'combo', dir: 'en', count: 0 };
const BEST_KEY = 'drill-best-streak';

function loadSetup(): Setup {
  try { return { ...DEFAULT_SETUP, ...JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}') }; } catch { return DEFAULT_SETUP; }
}

const DIR_LABEL: Record<Direction, string> = { en: 'Anh → Việt', vi: 'Việt → Anh', mix: 'Trộn cả hai' };
const MODE_HINT: Record<DrillMode, string> = {
  combo: `Học theo lượt ${BATCH_SIZE} từ: trắc nghiệm ${BATCH_SIZE} từ, rồi gõ lại nghĩa đúng ${BATCH_SIZE} từ đó, lặp lại đến hết.`,
  flashcard: 'Lật thẻ xem nghĩa, tự đánh giá đã nhớ hay chưa.',
  quiz: 'Chọn 1 trong 4 đáp án. Phím 1–4 để chọn nhanh.',
  type: 'Cho nghĩa một bên, gõ nghĩa bên còn lại. Chấp nhận thiếu dấu, sai chính tả nhẹ.',
};

type Item = Step & { dir: 'en' | 'vi'; key: string; quiz?: QuizQuestion };
type Run = { queue: Item[]; total: number; done: number; missed: Map<number, Word>; seq: number; streak: Streak; rounds: number };

const loadBest = () => Number(localStorage.getItem(BEST_KEY)) || 0;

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
  const [run, setRun] = useState<Run | null>(null);
  const [bestEver, setBestEver] = useState(loadBest);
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

  const makeItem = (step: Step, i: number): Item => {
    const dir = resolveDirection(setup.dir);
    return { ...step, dir, key: `${step.kind}-${step.word.id}-${i}`, quiz: step.kind === 'quiz' ? buildQuiz(step.word, words, dir) : undefined };
  };
  const start = (only?: Word[]) => {
    const list = only ?? pickWords(words, src, setup.count);
    if (!list.length) return;
    const steps = planSteps(list, setup.mode);
    setRun({ queue: steps.map(makeItem), total: steps.length, done: 0, missed: new Map(), seq: 0,
      streak: { current: 0, best: 0 }, rounds: Math.ceil(list.length / BATCH_SIZE) });
  };

  if (run) {
    const cur = run.queue[0];
    const answer = (ok: boolean) => setRun(r => {
      if (!r) return r;
      const [head, ...rest] = r.queue;
      const missed = new Map(r.missed);
      if (!ok) missed.set(head.word.id!, head.word);
      // A missed card comes back at the end of its part of the round until it is answered right.
      const queue = ok ? rest : requeue(rest, makeItem(head, r.seq + 1));
      const streak = nextStreak(r.streak, ok);
      if (streak.best > loadBest()) { localStorage.setItem(BEST_KEY, String(streak.best)); setBestEver(streak.best); }
      return { ...r, queue, done: ok ? r.done + 1 : r.done, missed, seq: r.seq + 1, streak };
    });
    if (!cur) {
      const firstTry = (setup.mode === 'combo' ? run.total / 2 : run.total) - run.missed.size;
      const missed = [...run.missed.values()];
      return (
        <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <div className="term">Xong! 🎉</div>
          <p className="muted" style={{ margin: 0 }}>{MODE_LABEL[setup.mode]} · <b>{firstTry}/{run.missed.size + firstTry}</b> từ không sai lần nào</p>
          <p style={{ margin: 0 }}>🔥 Chuỗi đúng dài nhất lượt này: <b>{run.streak.best}</b> · Kỷ lục: <b>{bestEver}</b></p>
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
          <span>{setup.mode === 'combo'
            ? <>Lượt {cur.batch + 1}/{run.rounds} · <b>{cur.kind === 'quiz' ? 'Trắc nghiệm' : 'Gõ lại nghĩa'}</b></>
            : MODE_LABEL[setup.mode]}{cur.retry && ' · hỏi lại câu sai'}</span>
          <span className="row" style={{ gap: 10 }}>
            <span key={run.streak.current} className={`streak ${run.streak.current >= 3 ? 'hot' : ''} ${run.streak.current > 0 && run.streak.current % 5 === 0 ? 'pop' : ''}`}
              title={`Kỷ lục: ${bestEver}`}>🔥 {run.streak.current}</span>
            <span>{run.done}/{run.total} · <a href="#/drill" onClick={e => { e.preventDefault(); setRun(null); }}>Dừng</a></span>
          </span>
        </div>
        {run.streak.current > 0 && run.streak.current % 5 === 0 && <div key={'m' + run.seq} className="streak-msg">🔥 {run.streak.current} câu đúng liên tiếp!</div>}
        <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
        {cur.kind === 'flashcard' && <FlashCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
        {cur.kind === 'quiz' && cur.quiz && <QuizCard key={cur.key} q={cur.quiz} onDone={answer} />}
        {cur.kind === 'type' && <TypeCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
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
          {(setup.mode === 'quiz' || setup.mode === 'combo') && words.length < 4 && <div className="warn small">Cần ít nhất 4 từ để có đủ 4 đáp án; hiện chỉ có {words.length}.</div>}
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
