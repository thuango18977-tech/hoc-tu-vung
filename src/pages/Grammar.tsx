import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { listFolders } from '../lib/folders';
import { pickWords, type DrillSource } from '../lib/drill';
import GrammarPractice from './grammar/GrammarPractice';

/** /grammar, /grammar?folder=ID or /grammar?deck=ID: grammar practice on all words, a folder or a deck. */
export default function Grammar() {
  const [params, setParams] = useSearchParams();
  const src: DrillSource = params.get('folder') ? { kind: 'folder', id: Number(params.get('folder')) }
    : params.get('deck') ? { kind: 'deck', id: Number(params.get('deck')) } : { kind: 'all' };
  const words = useLiveQuery(() => db.words.toArray(), []);
  const folders = useLiveQuery(() => listFolders(), []);
  const decks = useLiveQuery(() => db.decks.toArray(), []);
  if (!words || !folders || !decks) return null;

  const pool = pickWords(words, src, 0, () => 0.5);
  const srcValue = src.kind === 'all' ? 'all' : `${src.kind}:${src.id}`;
  const setSource = (v: string) => {
    const [kind, id] = v.split(':');
    setParams(kind === 'all' ? {} : { [kind]: id }, { replace: true });
  };
  const name = src.kind === 'folder' ? folders.find(f => f.id === src.id)?.name : src.kind === 'deck' ? decks.find(d => d.id === src.id)?.name : undefined;

  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Ngữ pháp{name && <span className="muted"> · {name}</span>}</h1>
      <p className="muted small" style={{ margin: 0 }}>Luyện cấu trúc câu bằng chính câu ví dụ của từ bạn đang học. Không thay đổi lịch ôn SRS.</p>
      {!words.length ? <div className="panel">Chưa có từ nào. <Link to="/import">Nhập bộ từ</Link> trước nhé.</div> : (
        <>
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
          <GrammarPractice key={srcValue} words={pool} title={name ? `Ngữ pháp · ${name}` : 'Ngữ pháp'} />
        </>
      )}
    </div>
  );
}
