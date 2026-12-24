import { useEffect, useRef, useState } from 'react';
import { FramedPhrase } from '../../components/Frame';
import { compareSentence, situationFor, type CompareResult, type SentenceItem } from '../../lib/listen';
import { containsPhrase } from '../../lib/match';
import { saveAttempt } from '../../lib/actions';
import { isRecognitionSupported, listenOnce, speak, SpeechError } from '../../lib/speech';
import { useKeys } from '../../hooks/useKeys';
import { Ipa } from '../../components/Ipa';
import { Highlight, Kbd, Speak } from '../../components/ui';
import { Result } from '../grammar/GrammarCards';

type Done = (ok: boolean) => void;

export const NORMAL_RATE = 0.9;
export const SLOW_RATE = 0.6;

/** The model sentence with each word marked: right, misspelled (orange) or missing (red), plus extra words. */
export function SentenceDiff({ res, text }: { res: CompareResult; text: string }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="gr-model">
        {res.model.map((m, i) => <span key={i} className={m.status === 'miss' ? 'gr-miss' : m.status === 'typo' ? 'ls-typo' : ''}>{m.text} </span>)}
        <Speak text={text} />
      </div>
      {res.extra.length > 0 && <div className="small">Thừa: {res.extra.map((x, i) => <span key={i} className="ls-extra">{x}</span>)}</div>}
      {res.verdict !== 'correct' && <div className="small muted">Đỏ gạch chân: thiếu hoặc sai từ · Cam: sai chính tả.</div>}
    </div>
  );
}

function verdictText(res: CompareResult, ok: boolean) {
  if (res.verdict === 'correct' || (ok && res.verdict !== 'wrong')) return '✅ Chính xác!';
  const pct = Math.round(res.score * 100);
  return res.verdict === 'close' ? `🟡 Gần đúng (${pct}%).` : `❌ Chưa đúng (${pct}%).`;
}

function Listen({ text }: { text: string }) {
  return (
    <div className="row" style={{ justifyContent: 'center' }}>
      <button className="btn" onClick={() => speak(text, NORMAL_RATE)}>🔊 Nghe lại</button>
      <button className="btn" onClick={() => speak(text, SLOW_RATE)}>🐢 Nghe chậm</button>
    </div>
  );
}

/** Nghe chép: hear the sentence, type it, see each word marked. Right = moves on by itself. */
export function DictationCard({ item, onDone }: { item: SentenceItem; onDone: Done }) {
  const [text, setText] = useState('');
  const [res, setRes] = useState<CompareResult | null>(null);
  const [override, setOverride] = useState(false);
  const [hint, setHint] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { input.current?.focus(); speak(item.text, NORMAL_RATE); }, []);
  const check = () => { if (!res) setRes(compareSentence(text, item.text)); };
  const ok = !!res && (res.verdict === 'correct' || override);
  const words = item.text.trim().split(/\s+/).length;

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Nghe và gõ lại cả câu ({words} từ):</div>
      <Listen text={item.text} />
      <div className="small muted" style={{ textAlign: 'center' }}>
        {hint || res ? <>Nghĩa: {item.vi || item.word.meaning}</> : <a href="#" onClick={e => { e.preventDefault(); setHint(true); }}>Xem gợi ý nghĩa tiếng Việt</a>}
      </div>
      <textarea ref={input} rows={2} value={text} readOnly={!!res} lang="en" autoCapitalize="off" autoComplete="off" spellCheck={false}
        aria-label="Câu bạn nghe được" placeholder="Gõ câu bạn nghe được, rồi nhấn Enter"
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Tab' && !res) { e.preventDefault(); speak(item.text, e.shiftKey ? SLOW_RATE : NORMAL_RATE); }
          if (e.key === 'Enter' && !e.shiftKey && !res) { e.preventDefault(); check(); }
        }} />
      {!res ? (
        <div className="row spread">
          <button className="btn" onClick={() => setRes(compareSentence('', item.text))}>Không nghe được</button>
          <span className="small muted"><Kbd>Tab</Kbd> nghe lại · <Kbd>Shift+Tab</Kbd> nghe chậm</span>
          <button className="btn primary" onClick={check}>Kiểm tra <Kbd>Enter</Kbd></button>
        </div>
      ) : (
        <Result ok={ok} onNext={() => onDone(ok)} onOverride={res.verdict === 'close' ? () => setOverride(true) : undefined}>
          <div className={`verdict ${override ? 'correct' : res.verdict}`}>{verdictText(res, override)}</div>
          <SentenceDiff res={res} text={item.text} />
          <div className="small muted">Từ: <b>{item.word.term}</b><Ipa word={item.word} inline /> · {item.word.meaning}{item.phrase !== item.word.term && <> · cụm: <FramedPhrase phrase={item.phrase} /></>}</div>
        </Result>
      )}
    </div>
  );
}

/** Mic button that hears one utterance; falls back to self-check when the browser or the mic says no. */
export function useMic(onHeard: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const [noMic, setNoMic] = useState(() => !isRecognitionSupported());
  const listen = async () => {
    if (listening || noMic) return;
    setListening(true); setNotice('');
    try { onHeard(await listenOnce('en-US')); }
    catch (err) {
      const e = err as SpeechError;
      if (e.code === 'denied' || e.code === 'unsupported') setNoMic(true);
      setNotice(e.message);
    } finally { setListening(false); }
  };
  return { listening, notice, noMic, listen };
}

export const NO_MIC_TEXT = 'Trình duyệt này không nhận được giọng nói (hãy dùng Chrome hoặc Edge và cho phép micro). Bạn vẫn có thể nói to rồi tự chấm.';

export function MicButton({ listening, listen, label }: { listening: boolean; listen: () => void; label: string }) {
  return (
    <div className="row" style={{ justifyContent: 'center', flexDirection: 'column', padding: 8 }}>
      <button className={`btn mic ${listening ? 'on' : ''}`} onClick={listen} aria-label="Bật micro">🎤</button>
      <div className="muted small">{listening ? 'Đang nghe…' : <>Bấm micro hoặc phím <Kbd>M</Kbd> rồi {label}</>}</div>
    </div>
  );
}

function SelfCheck({ onPick }: { onPick: (ok: boolean) => void }) {
  return (
    <div className="row" style={{ justifyContent: 'center' }}>
      <button className="btn bad" onClick={() => onPick(false)}>Chưa ổn</button>
      <button className="btn good" onClick={() => onPick(true)}>Mình nói được</button>
    </div>
  );
}

/**
 * Speaking, two steps for one word:
 * 1. Shadowing: hear the sentence and say it; the browser's speech-to-text is compared with it word by word.
 * 2. Your own sentence: a situation is given, say a sentence of your own that uses the phrase.
 * Right answers move on by themselves. The card counts as right when step 2 used the phrase and step 1 was not wrong.
 */
export function SpeakingCard({ item, onDone }: { item: SentenceItem; onDone: Done }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [shadowOk, setShadowOk] = useState(true);
  useEffect(() => { speak(item.text, NORMAL_RATE); }, []);
  return step === 1
    ? <ShadowStep item={item} onNext={ok => { setShadowOk(ok); setStep(2); }} />
    : <OwnSentenceStep item={item} onDone={ok => onDone(ok && shadowOk)} />;
}

function ShadowStep({ item, onNext }: { item: SentenceItem; onNext: (ok: boolean) => void }) {
  const [heard, setHeard] = useState<string | null>(null);
  const mic = useMic(t => setHeard(t));
  const res = heard === null ? null : compareSentence(heard, item.text);
  useKeys(e => { if (e.key.toLowerCase() === 'm' && !mic.noMic) { setHeard(null); mic.listen(); } });
  const again = () => { setHeard(null); mic.listen(); };
  const focus = containsPhrase(item.text, item.phrase);

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Bước 1/2 · Nghe rồi nói lại câu (shadowing):</div>
      <div className="prompt" style={{ textAlign: 'center', fontSize: 22 }}>
        <Highlight text={item.text} start={focus.start} end={focus.end} />
      </div>
      {item.vi && <div className="small muted" style={{ textAlign: 'center' }}>{item.vi}</div>}
      <div className="small muted" style={{ textAlign: 'center' }}>Từ: <b>{item.word.term}</b><Ipa word={item.word} inline /> · {item.word.meaning}</div>
      <Listen text={item.text} />
      {mic.noMic ? (
        <>
          <div className="warn small">{NO_MIC_TEXT}</div>
          <SelfCheck onPick={onNext} />
        </>
      ) : !res ? (
        <>
          {mic.notice && <div className="warn small">{mic.notice}</div>}
          <MicButton listening={mic.listening} listen={mic.listen} label="đọc câu trên" />
        </>
      ) : (
        <Result ok={res.verdict === 'correct'} auto={res.verdict === 'correct'} onNext={() => onNext(res.verdict !== 'wrong')}>
          <div className={`verdict ${res.verdict}`}>{verdictText(res, false)}</div>
          <div className="small muted">Máy nghe được: “{heard}”</div>
          <SentenceDiff res={res} text={item.text} />
          {res.verdict !== 'correct' && <div className="row"><button className="btn" onClick={again}>🎤 Nói lại <Kbd>M</Kbd></button></div>}
        </Result>
      )}
    </div>
  );
}

function OwnSentenceStep({ item, onDone }: { item: SentenceItem; onDone: Done }) {
  const [heard, setHeard] = useState<string | null>(null);
  const [override, setOverride] = useState(false);
  const saved = useRef(false);
  const mic = useMic(t => setHeard(t));
  const match = heard === null ? null : containsPhrase(heard, item.phrase);
  const copied = heard !== null && compareSentence(heard, item.text).verdict === 'correct';
  const ok = !!match && (match.found || override);
  useKeys(e => { if (e.key.toLowerCase() === 'm' && !mic.noMic && !ok) { setHeard(null); mic.listen(); } });

  // Counts as a "speak" use of the phrase for the word's mastery, like the SRS practice step.
  useEffect(() => {
    if (heard === null || saved.current) return;
    if (match?.found) { saved.current = true; saveAttempt(item.word, { phrase: item.phrase, mode: 'speak', text: heard, correct: true }).catch(() => {}); }
  }, [heard]);

  const finishSelf = (good: boolean) => {
    if (good) saveAttempt(item.word, { phrase: item.phrase, mode: 'speak', text: '(tự chấm)', correct: true }).catch(() => {});
    onDone(good);
  };

  return (
    <div className="panel card stack">
      <div className="muted" style={{ textAlign: 'center' }}>Bước 2/2 · Nói một câu của riêng bạn</div>
      <div className="ls-situation">🎬 {situationFor(item.word)}</div>
      <div className="row" style={{ justifyContent: 'center' }}>
        <span>Dùng cụm:</span><span className="prompt" style={{ fontSize: 22 }}><FramedPhrase phrase={item.phrase} /></span><Speak text={item.phrase} />
        <span className="muted">({item.phraseMeaning})</span>
      </div>
      <div className="small muted" style={{ textAlign: 'center' }}>Từ: <b>{item.word.term}</b><Ipa word={item.word} inline /></div>
      {mic.noMic ? (
        <>
          <div className="warn small">{NO_MIC_TEXT}</div>
          <SelfCheck onPick={finishSelf} />
        </>
      ) : !match ? (
        <>
          {mic.notice && <div className="warn small">{mic.notice}</div>}
          <MicButton listening={mic.listening} listen={mic.listen} label="nói câu của bạn" />
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => onDone(false)}>Bỏ qua</button></div>
        </>
      ) : (
        <Result ok={ok} auto={match.found} onNext={() => onDone(ok)} onOverride={() => setOverride(true)}>
          <div className={`verdict ${ok ? 'correct' : 'wrong'}`}>
            {ok ? '✅ Câu của bạn có dùng cụm này!' : '❌ Máy không nghe ra cụm cần dùng (có thể do phát âm chưa rõ).'}
          </div>
          <div style={{ fontSize: 19 }}>“<Highlight text={heard!} start={match.start} end={match.end} />”</div>
          {copied && <div className="small muted">Đây là câu mẫu. Lần sau thử tự đặt một câu khác nhé.</div>}
          {!ok && <div className="row"><button className="btn" onClick={() => { setHeard(null); mic.listen(); }}>🎤 Nói lại <Kbd>M</Kbd></button></div>}
          {!ok && <div className="small muted">Câu mẫu: {item.text} <Speak text={item.text} /></div>}
        </Result>
      )}
    </div>
  );
}

