import Confetti from '../../components/Confetti';
import PageFlip from '../../components/PageFlip';
import { useState } from 'react';
import { buildGrammarSet, countUsable, GRAMMAR_HINT, GRAMMAR_KINDS, GRAMMAR_LABEL, type GrammarKind, type GrammarQuestion } from '../../lib/grammar';
import { nextStreak, type Streak } from '../../lib/drill';
import { useActiveTimer } from '../../hooks/useActiveTimer';
import type { Word } from '../../lib/types';
import { FillCard, OrderCard, TranslateCard } from './GrammarCards';

interface Setup { kinds: GrammarKind[]; count: number }
const SETUP_KEY = 'grammar-setup';
const DEFAULT_SETUP: Setup = { kinds: [...GRAMMAR_KINDS], count: 10 };

function loadSetup(): Setup {
  try {
    const s = { ...DEFAULT_SETUP, ...JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}') } as Setup;
    s.kinds = s.kinds.filter(k => GRAMMAR_KINDS.includes(k));
    return s.kinds.length ? s : DEFAULT_SETUP;
  } catch { return DEFAULT_SETUP; }
}

type Run = { queue: GrammarQuestion[]; total: number; done: number; wrong: Map<string, GrammarQuestion>; streak: Streak; seq: number };

/**
 * Grammar practice on a given list of words (a folder, a deck or all words):
 * choose the question kinds, then answer questions made from the words' example sentences.
 * Free practice: nothing here changes the SRS schedule.
 */
export default function GrammarPractice({ words, title = 'Ngữ pháp' }: { words: Word[]; title?: string }) {
  const [setup, setSetup] = useState<Setup>(loadSetup);
  const [run, setRun] = useState<Run | null>(null);
  useActiveTimer(!!run);

  const update = (patch: Partial<Setup>) => {
    const next = { ...setup, ...patch };
    setSetup(next);
    localStorage.setItem(SETUP_KEY, JSON.stringify(next));
  };
  const toggle = (k: GrammarKind) => update({ kinds: setup.kinds.includes(k) ? setup.kinds.filter(x => x !== k) : GRAMMAR_KINDS.filter(x => x === k || setup.kinds.includes(x)) });

  const start = (qs = buildGrammarSet(words, setup.kinds, setup.count)) => {
    if (!qs.length) return;
    setRun({ queue: qs, total: qs.length, done: 0, wrong: new Map(), streak: { current: 0, best: 0 }, seq: 0 });
  };

  if (run) {
    const cur = run.queue[0];
    const answer = (ok: boolean) => setRun(r => {
      if (!r) return r;
      const [head, ...rest] = r.queue;
      const wrong = new Map(r.wrong);
      // Key by the original question so a miss on the retry isn't counted as a second wrong question.
      if (!ok) { const key = head.key.replace(/-again$/, ''); if (!wrong.has(key)) wrong.set(key, { ...head, key }); }
      // A wrong question comes back once at the end of the run.
      const queue = ok || head.key.endsWith('-again') ? rest : [...rest, { ...head, key: head.key + '-again' }];
      return { ...r, queue, done: r.done + (ok || head.key.endsWith('-again') ? 1 : 0), wrong, streak: nextStreak(r.streak, ok), seq: r.seq + 1 };
    });
    if (!cur) {
      const wrong = [...run.wrong.values()];
      return (
        <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <Confetti /><div className="term">Xong! 🎉</div>
          <p className="muted" style={{ margin: 0 }}>{title} · đúng ngay lần đầu <b>{run.total - wrong.length}/{run.total}</b> câu</p>
          <p style={{ margin: 0 }}>🔥 Chuỗi đúng dài nhất: <b>{run.streak.best}</b></p>
          {wrong.length > 0 && <div className="small">Câu cần ôn: {[...new Set(wrong.map(q => q.word.term))].join(', ')}</div>}
          <div className="row" style={{ justifyContent: 'center' }}>
            {wrong.length > 0 && <button className="btn primary" onClick={() => start(buildGrammarSet(wrong.map(q => q.word), setup.kinds, 0))}>Luyện lại {wrong.length} câu sai</button>}
            <button className={`btn ${wrong.length ? '' : 'primary'}`} onClick={() => start()}>Lượt mới</button>
            <button className="btn" onClick={() => setRun(null)}>Đổi loại câu hỏi</button>
          </div>
        </div>
      );
    }
    return (
      <div>
        <div className="row spread small muted" style={{ marginBottom: 8 }}>
          <span><b>{GRAMMAR_LABEL[cur.kind]}</b>{cur.key.endsWith('-again') && ' · hỏi lại câu sai'}</span>
          <span className="row" style={{ gap: 10 }}>
            <span className={`streak ${run.streak.current >= 3 ? 'hot' : ''}`}>🔥 {run.streak.current}</span>
            <span>{run.done}/{run.total} · <a href="#" onClick={e => { e.preventDefault(); setRun(null); }}>Dừng</a></span>
          </span>
        </div>
        <div className="progress"><div style={{ width: `${(run.done / run.total) * 100}%` }} /></div>
        <PageFlip id={cur.key + run.seq}>
        {cur.kind === 'translate' && <TranslateCard key={cur.key + run.seq} q={cur} onDone={answer} />}
        {cur.kind === 'fill' && <FillCard key={cur.key + run.seq} q={cur} onDone={answer} />}
        {cur.kind === 'order' && <OrderCard key={cur.key + run.seq} q={cur} onDone={answer} />}
        </PageFlip>
      </div>
    );
  }

  const usable = countUsable(words, setup.kinds);
  const n = setup.count > 0 ? Math.min(setup.count, usable) : usable;
  return (
    <div className="panel stack">
      <div>
        <div className="field-label">Loại câu hỏi</div>
        <div className="gr-kinds">
          {GRAMMAR_KINDS.map(k => (
            <label key={k} className={`gr-kind ${setup.kinds.includes(k) ? 'on' : ''}`}>
              <input type="checkbox" checked={setup.kinds.includes(k)} onChange={() => toggle(k)} />
              <span><span className="gr-kind-name">{GRAMMAR_LABEL[k]}</span><span className="small muted"> · {GRAMMAR_HINT[k]}</span></span>
            </label>
          ))}
        </div>
        <div className={`small ${setup.kinds.length ? 'muted' : 'gr-err'}`} style={{ marginTop: 8 }}>* Phải chọn ít nhất một loại câu hỏi</div>
      </div>
      <div>
        <div className="field-label">Số câu mỗi lượt</div>
        <div className="seg">
          {[10, 20, 50, 0].map(c => (
            <button key={c} className={setup.count === c ? 'on' : ''} onClick={() => update({ count: c })}>{c || 'Tất cả'}</button>
          ))}
        </div>
      </div>
      {setup.kinds.length > 0 && usable < words.length && (
        <div className="small muted">
          Câu hỏi được tạo từ câu ví dụ của từ: {usable}/{words.length} từ dùng được.
          {setup.kinds.length === 1 && setup.kinds[0] === 'translate' && ' Dịch câu cần câu ví dụ có bản dịch tiếng Việt.'}
          {setup.kinds.length === 1 && setup.kinds[0] === 'fill' && ' Điền từ cần câu ví dụ có chứa chính từ đó.'}
          {' '}Thêm câu ví dụ trong trang sửa từ để có nhiều câu hơn.
        </div>
      )}
      <div className="row" style={{ justifyContent: 'center', paddingTop: 8 }}>
        {!setup.kinds.length ? <button className="btn primary big" disabled>Bắt đầu</button>
          : usable ? <button className="btn primary big" onClick={() => start()}>Bắt đầu · {n} câu</button>
          : <div className="muted">Chưa có từ nào có câu ví dụ phù hợp với loại câu hỏi đã chọn.</div>}
      </div>
    </div>
  );
}
