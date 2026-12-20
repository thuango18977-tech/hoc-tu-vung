import { useState } from 'react';
import { isTenseId, tenseUsage, wordCount, type Essay } from '../../lib/tenses';
import { diffWords, gradeWithLanguageTool, type GradeResult } from '../../lib/grade';

/** The writing task of a lesson: a note to answer (if any), the guide, a text box with a word counter and a check. */
export default function EssayBox({ tense, tenseName, essay }: { tense: string; tenseName: string; essay: Essay }) {
  const key = essay.id === 'essay' ? `tense-essay:${tense}` : `tense-essay:${tense}:${essay.id}`;
  const [text, setText] = useState(() => localStorage.getItem(key) ?? '');
  const [res, setRes] = useState<GradeResult | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const n = wordCount(text);
  const [min, max] = essay.words;
  const usage = isTenseId(tense) ? tenseUsage(text, tense) : null;

  const change = (v: string) => { setText(v); localStorage.setItem(key, v); setChecked(false); setRes(null); setErr(''); };
  const check = async () => {
    setChecked(true); setBusy(true); setErr('');
    try { setRes(await gradeWithLanguageTool(text, '')); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return (
    <section className="panel tn-sheet">
      <h3 style={{ margin: 0 }}>{essay.title}</h3>
      {essay.note && <div className="tn-note-box" lang="en">{essay.note}</div>}
      <ul className="small">{essay.guide.map((g, i) => <li key={i}>{g}</li>)}</ul>
      <textarea rows={9} value={text} lang="en" placeholder="Viết bài của bạn ở đây (tự động lưu)…" onChange={e => change(e.target.value)} />
      <div className="row spread">
        <span className={`small ${n === 0 ? 'muted' : n < min || n > max ? 'tn-warn' : 'tn-good'}`}>{n} từ · yêu cầu {min}–{max} từ</span>
        <button className="btn primary" disabled={n < 5 || busy} onClick={check}>{busy ? 'Đang chấm…' : 'Chấm bài'}</button>
      </div>
      {checked && (
        <div className="stack-sm">
          {usage && <div className="small">
            <b>Dùng thì {tenseName}:</b> {usage.using}/{usage.total} câu
            {usage.total > 0 && usage.using === 0 && <span className="tn-warn"> — chưa thấy câu nào dùng thì này, xem lại tab Lý thuyết nhé.</span>}
            <div className="tiny muted">Ước lượng tự động dựa trên dạng động từ, có thể sai với câu phức tạp.</div>
          </div>}
          {err && <div className="small tn-warn">{err} Phần đếm từ vẫn dùng được.</div>}
          {res && (res.issues.length === 0 ? <div className="small tn-good">Không thấy lỗi ngữ pháp, chính tả nào. 👍</div> : (
            <>
              <div className="small"><b>{res.issues.length} chỗ cần xem lại:</b></div>
              <ul className="small">
                {res.issues.map((i, k) => <li key={k}><span className="wp-bad">{i.excerpt || '…'}</span>{i.fix ? <> → <span className="wp-fix">{i.fix}</span></> : null}<div className="tiny muted">{i.message}</div></li>)}
              </ul>
              {res.corrected && (
                <div className="wp-corrected">
                  <div className="tiny muted">Bài đã sửa · <span className="wp-add">chữ đỏ</span> là phần thêm hoặc sửa, <span className="wp-del">gạch ngang</span> là phần bỏ đi</div>
                  <div className="wp-corrected-text" lang="en">
                    {diffWords(text, res.corrected).map((p, k) => <span key={k}>{k > 0 && ' '}{p.kind === 'same' ? p.text : p.kind === 'added' ? <ins className="wp-add">{p.text}</ins> : <del className="wp-del">{p.text}</del>}</span>)}
                  </div>
                </div>
              )}
            </>
          ))}
          {res && <div className="tiny muted">Lỗi ngữ pháp và chính tả do <a href="https://languagetool.org" target="_blank" rel="noopener">LanguageTool</a> kiểm tra.</div>}
        </div>
      )}
    </section>
  );
}
