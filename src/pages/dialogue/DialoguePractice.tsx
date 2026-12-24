import Confetti from '../../components/Confetti';
import { useEffect, useRef, useState } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { buildDialogue, gradeReply, SCENARIOS, speakable, type Dialogue, type ReplyGrade, type UserTurn } from '../../lib/dialogue';
import { markMissed, saveAttempt } from '../../lib/actions';
import { speak } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { useActiveTimer } from '../../hooks/useActiveTimer';
import { Kbd, Speak } from '../../components/ui';
import { MicButton, useMic } from '../listen/SentenceCards';
import { NEXT_MS } from '../../lib/motion';
import { Ipa } from '../../components/Ipa';
import type { Word } from '../../lib/types';

/** Pause after a partner line before your turn comes up, so it can be heard. */
export const PARTNER_PAUSE_MS = 900;

interface Reply { text: string; grade: ReplyGrade }

/**
 * Hội thoại with a fixed script: the partner's lines come from the scenario, and on each of your turns you say
 * (by mic) or type, in English, the idea shown in Vietnamese, using the word's phrase.
 * Good replies move on by themselves; a missed word is marked as missed (see markMissed).
 */
export default function DialoguePractice({ words, title, onExit, exitLabel = 'Về thư mục' }: {
  words: Word[]; title: string; onExit: () => void; exitLabel?: string;
}) {
  const [scenarioId, setScenarioId] = useState<string>('random');
  const [dlg, setDlg] = useState<Dialogue | null>(null);
  const [pos, setPos] = useState(0);
  const [replies, setReplies] = useState<Record<number, Reply>>({});
  const [showVi, setShowVi] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useActiveTimer(!!dlg && pos < dlg.turns.length);
  const usable = speakable(words).length;

  const start = () => {
    setDlg(buildDialogue(words, undefined, undefined, scenarioId === 'random' ? undefined : scenarioId));
    setPos(0); setReplies({});
  };

  const turn = dlg?.turns[pos];
  // A partner line is spoken, then your turn comes up by itself.
  useEffect(() => {
    if (!dlg || !turn || turn.who !== 'partner') return;
    speak(turn.line.en, 0.95);
    const t = setTimeout(() => setPos(p => p + 1), PARTNER_PAUSE_MS + turn.line.en.length * 25);
    return () => clearTimeout(t);
  }, [dlg, pos]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }, [pos, replies]);

  if (!dlg) {
    return (
      <div className="panel stack">
        <div className="small muted">{title}</div>
        <div>
          <div className="field-label">Tình huống</div>
          <div className="seg" style={{ flexWrap: 'wrap' }}>
            <button className={scenarioId === 'random' ? 'on' : ''} onClick={() => setScenarioId('random')}>Ngẫu nhiên</button>
            {SCENARIOS.map(s => <button key={s.id} className={scenarioId === s.id ? 'on' : ''} onClick={() => setScenarioId(s.id)}>{s.title}</button>)}
          </div>
        </div>
        <div className="small muted">
          Người kia nói theo kịch bản có sẵn. Đến lượt bạn, web cho ý bằng tiếng Việt và cụm từ cần dùng; bạn nói (micro) hoặc gõ câu tiếng Anh.
          Mỗi lượt dùng tối đa 4 từ có câu ví dụ kèm bản dịch ({usable}/{words.length} từ dùng được).
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          {usable ? <button className="btn primary big" onClick={start}>Bắt đầu</button>
            : <div className="muted">Chưa có từ nào có câu ví dụ kèm bản dịch tiếng Việt.</div>}
        </div>
      </div>
    );
  }

  const finished = pos >= dlg.turns.length;
  const yourTurns = dlg.turns.map((t, i) => [t, i] as const).filter(([t]) => t.who === 'you');
  const good = yourTurns.filter(([, i]) => replies[i]?.grade.ok).length;

  return (
    <div className="stack">
      <div className="row spread small muted">
        <span><b>{title}</b> · {dlg.scenario.title}</span>
        <span className="row" style={{ gap: 10 }}>
          <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={showVi} onChange={e => setShowVi(e.target.checked)} /> Dịch lời người kia</label>
          <a href="#" onClick={e => { e.preventDefault(); onExit(); }}>Dừng</a>
        </span>
      </div>
      <div className="panel stack">
        <div className="ls-situation">🎬 {dlg.scenario.setting}</div>
        <div className="stack dl-cols">
        <div className="dl-chat">
          {dlg.turns.slice(0, Math.min(pos + 1, dlg.turns.length)).map((t, i) => t.who === 'partner' ? (
            <div key={i} className="dl-bubble them">
              <div>{t.line.en} <Speak text={t.line.en} /></div>
              {showVi && <div className="small muted">{t.line.vi}</div>}
            </div>
          ) : replies[i] ? (
            <div key={i} className={`dl-bubble you ${replies[i].grade.ok ? 'ok' : 'bad'}`}>
              <div>{replies[i].text || '…'}</div>
              {!replies[i].grade.exact && <div className="small dl-model">Câu mẫu: {t.target} <Speak text={t.target} /></div>}
            </div>
          ) : null)}
          <div ref={end} />
        </div>
        {turn?.who === 'you' && !replies[pos] && (
          <YourTurn key={pos} turn={turn} onReply={(text, grade, via) => {
            setReplies(r => ({ ...r, [pos]: { text, grade } }));
            if (!grade.ok) markMissed(turn.word.id!).catch(() => {});
            else saveAttempt(turn.word, { phrase: turn.phrase, mode: via, text, correct: true }).catch(() => {});
          }} />
        )}
        {turn?.who === 'you' && replies[pos] && (
          <AfterReply ok={replies[pos].grade.ok} onRetry={() => setReplies(r => { const n = { ...r }; delete n[pos]; return n; })} onNext={() => setPos(p => p + 1)} />
        )}
        </div>
      </div>
      {finished && (
        <div className="panel card stack" style={{ textAlign: 'center', alignItems: 'center' }}>
          <Confetti /><div className="term">Hết hội thoại 🎉</div>
          <p className="muted" style={{ margin: 0 }}>Trả lời tốt <b>{good}/{yourTurns.length}</b> lượt</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={start}>Hội thoại mới</button>
            <button className="btn" onClick={() => setDlg(null)}>Đổi tình huống</button>
            <button className="btn" onClick={onExit}>{exitLabel}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AfterReply({ ok, onRetry, onNext }: { ok: boolean; onRetry: () => void; onNext: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const sent = useRef(false);
  const next = () => { if (!sent.current) { sent.current = true; onNext(); } };
  useEffect(() => {
    btn.current?.focus();
    if (!ok) return;
    const t = setTimeout(next, NEXT_MS.sentence);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="row spread">
      <span>{ok ? '✅ Tốt lắm!' : '❌ Chưa đúng ý hoặc chưa dùng cụm từ.'}</span>
      <span className="row">
        {!ok && <button className="btn" onClick={onRetry}>Thử lại</button>}
        <button ref={btn} className="btn primary" onClick={next}>Tiếp <Kbd>Enter</Kbd></button>
      </span>
    </div>
  );
}

function YourTurn({ turn, onReply }: { turn: UserTurn; onReply: (text: string, grade: ReplyGrade, via: 'write' | 'speak') => void }) {
  const [text, setText] = useState('');
  const [hint, setHint] = useState(false);
  const submit = (t: string, via: 'write' | 'speak' = 'write') => { if (t.trim()) onReply(t.trim(), gradeReply(t, turn), via); };
  const mic = useMic(t => submit(t, 'speak'));
  useKeys(e => { if (e.key.toLowerCase() === 'm' && !mic.noMic) mic.listen(); });
  return (
    <div className="dl-turn stack">
      <div><span className="muted small">Lượt bạn · ý cần nói:</span> <b>{turn.vi}</b></div>
      <div className="small">Dùng cụm: <FramedPhrase phrase={turn.phrase} /> <span className="muted">({turn.phraseMeaning})</span> <Speak text={turn.phrase} />
        {' · '}Từ: <b>{turn.word.term}</b><Ipa word={turn.word} inline />
        {' · '}{hint ? <span className="muted">Gợi ý: {turn.target.split(/\s+/).slice(0, 3).join(' ')}…</span>
          : <a href="#" onClick={e => { e.preventDefault(); setHint(true); }}>Gợi ý</a>}
      </div>
      {!mic.noMic && <MicButton listening={mic.listening} listen={mic.listen} label="nói câu của bạn" />}
      {mic.notice && <div className="warn small">{mic.notice}</div>}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input type="text" value={text} lang="en" autoCapitalize="off" spellCheck={false} aria-label="Câu trả lời của bạn"
          placeholder={mic.noMic ? 'Gõ câu trả lời, rồi Enter' : 'Hoặc gõ câu trả lời, rồi Enter'}
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(text); } }} />
        <button className="btn primary" disabled={!text.trim()} onClick={() => submit(text)}>Gửi</button>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn small-btn" onClick={() => onReply('', { ok: false, exact: false, usedPhrase: false, score: 0 }, 'write')}>Không biết</button>
      </div>
    </div>
  );
}
