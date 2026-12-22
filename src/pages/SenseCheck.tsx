import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { auditWord, ISSUE_LABEL, type Issue } from '../lib/sense';
import type { Word } from '../lib/types';

// Issues the user looked at and said are fine: not shown again.
const OK_KEY = 'sense-check:ok';
const issueKey = (w: Word, i: Issue) => `${w.id}|${i.kind}|${i.text.trim().toLowerCase()}`;
function okSet(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(OK_KEY) ?? '[]')); } catch { return new Set(); }
}
function saveOk(s: Set<string>) {
  try { localStorage.setItem(OK_KEY, JSON.stringify([...s])); } catch { /* ignore */ }
}

/** Words with the issues that are still open (not marked fine). */
export function openIssues(words: Word[], ok = okSet()): { word: Word; issues: Issue[] }[] {
  return words.map(word => ({ word, issues: auditWord(word).filter(i => !ok.has(issueKey(word, i))) })).filter(x => x.issues.length);
}

async function removeExample(id: number, en: string) {
  const w = await db.words.get(id);
  if (w) await db.words.update(id, { examples: w.examples.filter(e => e.en.trim() !== en.trim()) });
}

/** Kiểm tra nghĩa: every word checked with free rules; each finding can be fixed, deleted or marked as fine. */
export default function SenseCheck() {
  const words = useLiveQuery(() => db.words.toArray());
  const [ok, setOk] = useState(okSet);
  const list = useMemo(() => (words ? openIssues(words, ok) : []), [words, ok]);
  if (!words) return null;
  const markOk = (w: Word, i: Issue) => { const s = new Set(ok); s.add(issueKey(w, i)); saveOk(s); setOk(s); };
  const total = list.reduce((n, x) => n + x.issues.length, 0);

  return (
    <div className="stack">
      <h1>Kiểm tra nghĩa</h1>
      <div className="muted small">
        Rà {words.length} từ bằng quy tắc miễn phí: nghĩa phải là tiếng Việt, câu ví dụ phải chứa từ (hoặc dạng từ, collocation của nó),
        và bản dịch của câu phải có nghĩa bạn đã lưu. Câu bị gắn “nghĩa khác?” có thể dùng từ theo nghĩa khác, hoặc chỉ được dịch bằng từ đồng nghĩa: bạn xem rồi quyết định.
      </div>
      {!list.length && <div className="panel">Không thấy chỗ nào đáng ngờ. 🎉</div>}
      {list.length > 0 && <div className="small"><b>{total}</b> chỗ cần xem ở <b>{list.length}</b> từ.</div>}
      <div className="stack cols-2">
      {list.map(({ word, issues }) => (
        <div key={word.id} className="panel stack" style={{ gap: 8 }}>
          <div className="row spread">
            <span><b>{word.term}</b> <span className="muted">— {word.meaning || 'chưa có nghĩa'}</span></span>
            <Link className="btn small-btn" to={`/word/${word.id}`}>Sửa từ</Link>
          </div>
          {issues.map(i => (
            <div key={issueKey(word, i)} className="sense-issue">
              <div className="tiny sense-off">{ISSUE_LABEL[i.kind]}</div>
              <div>{i.text}</div>
              {i.detail && <div className="muted small">{i.detail}</div>}
              <div className="row" style={{ gap: 6 }}>
                {(i.kind === 'example-off-sense' || i.kind === 'example-without-word') && (
                  <button className="btn small-btn" onClick={() => removeExample(word.id!, i.text)}>Xoá câu này</button>
                )}
                <button className="btn small-btn" onClick={() => markOk(word, i)}>Đúng rồi, bỏ qua</button>
              </div>
            </div>
          ))}
        </div>
      ))}
      </div>
    </div>
  );
}
