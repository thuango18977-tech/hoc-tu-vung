import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { listFolders } from '../lib/folders';
import { BATCH_SIZE, MODE_LABEL, pickWords, type DrillMode, type DrillSource } from '../lib/drill';
import DrillRunner, { loadSetup, saveSetup, SetupOptions, type DrillSetup } from './drill/DrillRunner';

const MODE_HINT: Record<DrillMode, string> = {
  combo: `Học theo lượt ${BATCH_SIZE} từ: trắc nghiệm ${BATCH_SIZE} từ, rồi gõ lại nghĩa đúng ${BATCH_SIZE} từ đó, lặp lại đến hết.`,
  flashcard: 'Lật thẻ xem nghĩa, tự đánh giá đã nhớ hay chưa.',
  quiz: 'Chọn 1 trong 4 đáp án (phím 1–4). Đúng hay sai đều tự sang câu sau.',
  type: 'Cho nghĩa một bên, gõ nghĩa bên còn lại. Chấp nhận thiếu dấu, sai chính tả nhẹ.',
};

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
  const folders = useLiveQuery(() => listFolders(), []);
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  const [setup, setSetup] = useState<DrillSetup>(loadSetup);
  const [running, setRunning] = useState(false);

  const pool = useMemo(() => (words ? pickWords(words, src, 0, () => 0.5) : []), [words, src.kind, src.id]);
  if (!words || !folders || !decks) return null;

  const update = (patch: Partial<DrillSetup>) => {
    const next = { ...setup, ...patch };
    setSetup(next);
    saveSetup(next);
  };
  const srcValue = src.kind === 'all' ? 'all' : `${src.kind}:${src.id}`;
  const setSource = (v: string) => {
    const [kind, id] = v.split(':');
    setParams(kind === 'all' ? {} : { [kind]: id }, { replace: true });
  };

  if (running) return <DrillRunner mode={setup.mode} dir={setup.dir} all={words} pick={() => pickWords(words, src, setup.count)} onExit={() => setRunning(false)} />;

  const n = setup.count > 0 ? Math.min(setup.count, pool.length) : pool.length;
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Luyện tập</h1>
      <p className="muted small" style={{ margin: 0 }}>Luyện tự do theo thư mục hoặc bộ từ. Phần này không thay đổi lịch ôn SRS; lịch ôn hằng ngày vẫn ở trang <Link to="/">Hôm nay</Link>.</p>
      {!words.length ? (
        <div className="panel">Chưa có từ nào. <Link to="/import">Nhập bộ từ</Link> trước nhé.</div>
      ) : (
        <div className="panel stack setup-cols">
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
          <SetupOptions setup={setup} onChange={update} />
          {(setup.mode === 'quiz' || setup.mode === 'combo') && words.length < 4 && <div className="warn small">Cần ít nhất 4 từ để có đủ 4 đáp án; hiện chỉ có {words.length}.</div>}
          <div className="row" style={{ justifyContent: 'center', paddingTop: 8 }}>
            {pool.length
              ? <button className="btn primary big" onClick={() => setRunning(true)}>Bắt đầu · {n} từ</button>
              : <div className="muted">Nhóm này chưa có từ nào. {src.kind === 'folder' && <Link to={`/folders/${src.id}`}>Thêm từ vào thư mục</Link>}</div>}
          </div>
        </div>
      )}
      {<div className="small muted" style={{ textAlign: 'center' }}><a href="#/folders" onClick={e => { e.preventDefault(); nav('/folders'); }}>Quản lý thư mục</a></div>}
    </div>
  );
}
