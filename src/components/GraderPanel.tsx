import { useState } from 'react';
import { CLAUDE_MODEL, gradeSentence, loadGrader, saveGrader, type Grader, type GraderConfig } from '../lib/grade';

/** Settings: who grades the sentences you write in word practice. The API key stays in this browser only. */
export function GraderPanel() {
  const [cfg, setCfg] = useState<GraderConfig>(loadGrader);
  const [key, setKey] = useState(cfg.claudeKey);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (c: GraderConfig) => { setCfg(c); saveGrader(c); };
  const pick = (g: Grader) => update({ ...cfg, grader: g });
  const saveKey = () => { update({ grader: key.trim() ? 'claude' : 'languagetool', claudeKey: key.trim() }); setMsg(key.trim() ? 'Đã lưu API key.' : 'Đã xoá API key.'); };
  const test = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await gradeSentence('We conducted an experiment to measure the friction.', 'conduct an experiment', 'tiến hành thí nghiệm', cfg);
      setMsg(`Hoạt động tốt. Câu thử được ${r.score}/10 (${r.source === 'claude' ? 'Claude' : 'LanguageTool'}).`);
    } catch (e) { setMsg('Lỗi: ' + (e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="small muted">Dùng cho bài "Viết câu với collocation" khi luyện từng từ.</div>
      <label className={`gr-kind ${cfg.grader === 'languagetool' ? 'on' : ''}`}>
        <input type="radio" name="grader" checked={cfg.grader === 'languagetool'} onChange={() => pick('languagetool')} />
        <span><span className="gr-kind-name">LanguageTool</span><span className="small muted"> · miễn phí, không cần đăng ký. Bắt lỗi ngữ pháp và chính tả, chấm theo số lỗi. Câu được gửi tới <a href="https://languagetool.org" target="_blank" rel="noopener">languagetool.org</a>.</span></span>
      </label>
      <label className={`gr-kind ${cfg.grader === 'claude' ? 'on' : ''}`}>
        <input type="radio" name="grader" checked={cfg.grader === 'claude'} disabled={!cfg.claudeKey} onChange={() => pick('claude')} />
        <span><span className="gr-kind-name">Claude (AI)</span><span className="small muted"> · nhận xét kỹ hơn bằng tiếng Việt: lỗi, cách sửa, collocation dùng đúng nghĩa chưa. Cần API key của bạn (trả phí theo lượt, mỗi câu khoảng vài trăm đồng).</span></span>
      </label>
      <label>API key Claude
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input type="password" autoComplete="off" placeholder="sk-ant-..." value={key} onChange={e => setKey(e.target.value)} />
          <button className="btn" onClick={saveKey}>Lưu</button>
        </div>
      </label>
      <div className="tiny muted">
        Tạo key tại <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a>. Key chỉ lưu trong trình duyệt này
        (không đồng bộ, không nằm trong file sao lưu) và chỉ gửi tới api.anthropic.com. Model: {CLAUDE_MODEL}.
      </div>
      <div className="row"><button className="btn" disabled={busy} onClick={test}>{busy ? 'Đang thử…' : 'Thử chấm 1 câu'}</button>{msg && <span className="small">{msg}</span>}</div>
    </div>
  );
}
