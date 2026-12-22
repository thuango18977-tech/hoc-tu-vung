import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { listFolders } from '../lib/folders';
import { clearMistakes, loadMistakes } from '../lib/leech';
import { MODE_LABEL, type DrillMode } from '../lib/drill';
import { Speak } from '../components/ui';
import DrillRunner, { loadSetup, SetupOptions, type DrillSetup } from './drill/DrillRunner';

const MODES: DrillMode[] = ['combo', 'quiz', 'type', 'flashcard'];
const TOP = [10, 20, 0];

function ago(at: number, now = Date.now()): string {
  const d = Math.floor((now - at) / 86400_000);
  return d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : `${d} ngày trước`;
}

/** "Ôn từ hay sai": the words missed most often, with a practice round over them. */
export default function Mistakes() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const folderId = params.get('folder') ? Number(params.get('folder')) : undefined;
  const list = useLiveQuery(() => loadMistakes(folderId), [folderId]);
  const folders = useLiveQuery(() => listFolders(), []);
  const all = useLiveQuery(() => db.words.toArray(), []);
  const [setup, setSetup] = useState<DrillSetup>(() => ({ ...loadSetup(), count: 20 }));
  const [mode, setMode] = useState<DrillMode>('combo');
  const [running, setRunning] = useState(false);
  if (!list || !folders || !all) return null;

  const top = setup.count > 0 ? list.slice(0, setup.count) : list;
  if (running) {
    return (
      <DrillRunner mode={mode} dir={setup.dir} all={all} pick={() => top.map(m => m.word)} onExit={() => setRunning(false)} exitLabel="Về danh sách"
        resultExtra={right => right.length > 0 && (
          <button className="btn good" onClick={async () => { await clearMistakes(right.map(w => w.id!)); setRunning(false); }}>
            Bỏ {right.length} từ đúng ngay lần đầu khỏi danh sách
          </button>
        )} />
    );
  }

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Ôn từ hay sai</h1>
      <p className="muted small" style={{ margin: 0 }}>
        Các từ bạn hay sai nhất: số lần sai khi luyện (trắc nghiệm, gõ nghĩa, nghe chép, speaking, đọc hiểu, hội thoại) cộng số lần bấm <b>Quên</b> khi ôn.
        Bấm <b>Đã nhớ</b> để bỏ một từ khỏi danh sách; nếu sau này sai lại, từ sẽ quay lại.
      </p>
      <div className="panel stack setup-cols">
        <div>
          <div className="field-label">Từ trong</div>
          <select value={folderId ?? ''} onChange={e => setParams(e.target.value ? { folder: e.target.value } : {}, { replace: true })}>
            <option value="">Tất cả từ</option>
            {folders.map(f => <option key={f.id} value={f.id}>📁 {f.name}</option>)}
          </select>
        </div>
        {list.length > 0 && <>
          <div>
            <div className="field-label">Chế độ</div>
            <div className="seg">{MODES.map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>)}</div>
          </div>
          <SetupOptions setup={setup} onChange={p => setSetup(s => ({ ...s, ...p }))} />
          <div className="row">
            <button className="btn primary big" onClick={() => setRunning(true)}>Luyện {top.length} từ hay sai nhất</button>
          </div>
        </>}
      </div>
      {list.length === 0 ? (
        <div className="panel muted">Chưa có từ nào bị sai{folderId !== undefined ? ' trong thư mục này' : ''}. Cứ luyện ở <Link to="/drill">Luyện tập</Link> hay các chế độ trong thư mục; từ nào sai sẽ hiện ở đây.</div>
      ) : (
        <div className="word-list">
          {list.map(m => (
            <div key={m.word.id} className="word-card mistake-card" role="button" tabIndex={0} onClick={() => nav(`/word/${m.word.id}/learn`)}>
              <div className="mistake-count" title="Tổng số lần sai">{m.total}</div>
              <div className="word-left">
                <div className="word-term">{m.word.term}</div>
                <div className="word-sub tiny">
                  {[m.misses && `sai ${m.misses} lần khi luyện`, m.forgets && `quên ${m.forgets} lần khi ôn`].filter(Boolean).join(' · ')}
                  {m.lastAt > 0 && ` · lần cuối ${ago(m.lastAt)}`}
                </div>
              </div>
              <div className="word-right"><div className="word-meaning">{m.word.meaning}</div></div>
              <div className="word-actions" onClick={e => e.stopPropagation()}>
                <Speak text={m.word.term} />
                <button className="btn small-btn" onClick={() => clearMistakes([m.word.id!])}>Đã nhớ</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
