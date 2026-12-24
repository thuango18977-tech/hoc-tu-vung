import Confetti from '../../components/Confetti';
import { useState, type ReactNode } from 'react';
import { markMissed } from '../../lib/actions';
import { BATCH_SIZE, buildQuiz, MODE_LABEL, nextStreak, planSteps, requeue, resolveDirection, type Direction, type DrillMode, type QuizQuestion, type Step, type Streak } from '../../lib/drill';
import { useActiveTimer } from '../../hooks/useActiveTimer';
import type { Word } from '../../lib/types';
import PageFlip from '../../components/PageFlip';
import FlashCard from './FlashCard';
import QuizCard from './QuizCard';
import TypeCard from './TypeCard';

export interface DrillSetup { mode: DrillMode; dir: Direction; count: number }
const SETUP_KEY = 'drill-setup';
const DEFAULT_SETUP: DrillSetup = { mode: 'combo', dir: 'en', count: 0 };
const BEST_KEY = 'drill-best-streak';

export function loadSetup(): DrillSetup {
  try { return { ...DEFAULT_SETUP, ...JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}') }; } catch { return DEFAULT_SETUP; }
}
export function saveSetup(s: DrillSetup) { localStorage.setItem(SETUP_KEY, JSON.stringify(s)); }

export const DIR_LABEL: Record<Direction, string> = { en: 'Anh → Việt', vi: 'Việt → Anh', mix: 'Trộn cả hai' };

/** Direction and words-per-round pickers, shared by the Luyện tập page and the folder page. */
export function SetupOptions({ setup, onChange }: { setup: DrillSetup; onChange: (patch: Partial<DrillSetup>) => void }) {
  return (
    <>
      <div>
        <div className="field-label">Hướng</div>
        <div className="seg">
          {(Object.keys(DIR_LABEL) as Direction[]).map(d => (
            <button key={d} className={setup.dir === d ? 'on' : ''} onClick={() => onChange({ dir: d })}>{DIR_LABEL[d]}</button>
          ))}
        </div>
      </div>
      <div>
        <div className="field-label">Số từ mỗi lượt</div>
        <div className="seg">
          {[10, 20, 50, 0].map(c => (
            <button key={c} className={setup.count === c ? 'on' : ''} onClick={() => onChange({ count: c })}>{c || 'Tất cả'}</button>
          ))}
        </div>
      </div>
    </>
  );
}

type Item = Step & { dir: 'en' | 'vi'; key: string; quiz?: QuizQuestion };
type Run = { queue: Item[]; total: number; done: number; missed: Map<number, Word>; seq: number; streak: Streak; rounds: number; words: Word[] };

const loadBest = () => Number(localStorage.getItem(BEST_KEY)) || 0;

/**
 * Runs one practice round and its result screen.
 * all is the pool for quiz distractors; pick chooses the words of a new round.
 */
export default function DrillRunner({ mode, dir, all, pick, onExit, exitLabel = 'Đổi chế độ', resultExtra }: {
  mode: DrillMode; dir: Direction; all: Word[]; pick: () => Word[]; onExit: () => void; exitLabel?: string;
  /** Extra buttons on the result screen, given the words answered right the first time. */
  resultExtra?: (rightFirstTime: Word[]) => ReactNode;
}) {
  const makeItem = (step: Step, i: number): Item => {
    const d = resolveDirection(dir);
    return { ...step, dir: d, key: `${step.kind}-${step.word.id}-${i}`, quiz: step.kind === 'quiz' ? buildQuiz(step.word, all, d) : undefined };
  };
  const newRun = (list: Word[]): Run => {
    const steps = planSteps(list, mode);
    return { queue: steps.map(makeItem), total: steps.length, done: 0, missed: new Map(), seq: 0,
      streak: { current: 0, best: 0 }, rounds: Math.ceil(list.length / BATCH_SIZE), words: list };
  };
  const [run, setRun] = useState<Run>(() => newRun(pick()));
  const [bestEver, setBestEver] = useState(loadBest);
  useActiveTimer(true);
  const start = (only?: Word[]) => { const list = only ?? pick(); if (list.length) setRun(newRun(list)); };

  const cur = run.queue[0];
  const answer = (ok: boolean) => {
    // Count the word on "Từ hay sai" once per round (no change to the SRS schedule).
    const head = run.queue[0];
    if (!ok && head && !run.missed.has(head.word.id!)) markMissed(head.word.id!, Date.now(), { pullDue: false }).catch(() => {});
    setRun(r => {
    const [head, ...rest] = r.queue;
    if (!head) return r;
    const missed = new Map(r.missed);
    if (!ok) missed.set(head.word.id!, head.word);
    // A missed card comes back at the end of its part of the round until it is answered right.
    const queue = ok ? rest : requeue(rest, makeItem(head, r.seq + 1));
    const streak = nextStreak(r.streak, ok);
    if (streak.best > loadBest()) { localStorage.setItem(BEST_KEY, String(streak.best)); setBestEver(streak.best); }
    return { ...r, queue, done: ok ? r.done + 1 : r.done, missed, seq: r.seq + 1, streak };
    });
  };

  if (!cur) {
    const firstTry = (mode === 'combo' ? run.total / 2 : run.total) - run.missed.size;
    const missed = [...run.missed.values()];
    return (
      <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
        <Confetti /><div className="term">Xong! 🎉</div>
        <p className="muted" style={{ margin: 0 }}>{MODE_LABEL[mode]} · <b>{firstTry}/{run.missed.size + firstTry}</b> từ không sai lần nào</p>
        <p style={{ margin: 0 }}>🔥 Chuỗi đúng dài nhất lượt này: <b>{run.streak.best}</b> · Kỷ lục: <b>{bestEver}</b></p>
        {missed.length > 0 && <div className="small">Cần ôn thêm: {missed.map(w => w.term).join(', ')}</div>}
        {resultExtra?.(run.words.filter(w => !run.missed.has(w.id!)))}
        <div className="row" style={{ justifyContent: 'center' }}>
          {missed.length > 0 && <button className="btn primary" onClick={() => start(missed)}>Luyện lại {missed.length} từ sai</button>}
          <button className={`btn ${missed.length ? '' : 'primary'}`} onClick={() => start()}>Luyện lượt mới</button>
          <button className="btn" onClick={onExit}>{exitLabel}</button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="row spread small muted" style={{ marginBottom: 8 }}>
        <span>{mode === 'combo'
          ? <>Lượt {cur.batch + 1}/{run.rounds} · <b>{cur.kind === 'quiz' ? 'Trắc nghiệm' : 'Gõ lại nghĩa'}</b></>
          : MODE_LABEL[mode]}{cur.retry && ' · hỏi lại câu sai'}</span>
        <span className="row" style={{ gap: 10 }}>
          <span key={run.streak.current} className={`streak ${run.streak.current >= 3 ? 'hot' : ''} ${run.streak.current > 0 && run.streak.current % 5 === 0 ? 'pop' : ''}`}
            title={`Kỷ lục: ${bestEver}`}>🔥 {run.streak.current}</span>
          <span>{run.done}/{run.total} · <a href="#" onClick={e => { e.preventDefault(); onExit(); }}>Dừng</a></span>
        </span>
      </div>
      {run.streak.current > 0 && run.streak.current % 5 === 0 && <div key={'m' + run.seq} className="streak-msg">🔥 {run.streak.current} câu đúng liên tiếp!</div>}
      <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
      <PageFlip id={cur.key}>
      {cur.kind === 'flashcard' && <FlashCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
      {cur.kind === 'quiz' && cur.quiz && <QuizCard key={cur.key} q={cur.quiz} onDone={answer} />}
      {cur.kind === 'type' && <TypeCard key={cur.key} word={cur.word} dir={cur.dir} onDone={answer} />}
      </PageFlip>
    </div>
  );
}
