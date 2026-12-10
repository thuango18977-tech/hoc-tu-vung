import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveSettings } from '../lib/db';
import { MIN_POINTS, firstPairs, optimize, trueRetention } from '../lib/optimizer';
import { DEFAULT_W } from '../lib/srs';
import type { Settings } from '../lib/types';

const RETENTIONS = [0.8, 0.85, 0.9, 0.93, 0.95];
const pct = (x: number) => `${Math.round(x * 100)}%`;
const days = (s: number) => (s < 1 ? `${Math.round(s * 24)} giờ` : `${s < 10 ? s.toFixed(1) : Math.round(s)} ngày`);
const GRADES = ['Quên', 'Khó', 'Được', 'Dễ'];

/** "Lịch ôn (FSRS)" section of Settings. */
export function FsrsPanel({ s }: { s: Settings }) {
  const reviews = useLiveQuery(() => db.reviews.toArray(), []);
  const [msg, setMsg] = useState('');
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
  if (!reviews) return null;
  const tr = trueRetention(reviews, Date.now());
  const points = firstPairs(reviews).length;
  const w = s.fsrsW ?? DEFAULT_W;

  const run = async () => {
    const r = optimize(reviews);
    if (!r) { setMsg(`Cần ít nhất ${MIN_POINTS} từ đã ôn lại sau ít nhất một ngày (hiện có ${points}).`); return; }
    await saveSettings({ fsrsW: r.w });
    setMsg(`Đã tối ưu từ ${r.points} từ. Lần ôn đầu tiên giờ giữ được: ${r.initial.map((x, i) => `${GRADES[i]} ${days(x)}`).join(', ')}. Áp dụng từ lượt ôn tới.`);
  };

  return (
    <div className="stack">
      <div>
        <div className="field-label">Tỉ lệ nhớ mục tiêu</div>
        <div className="seg">
          {RETENTIONS.map(r => <button key={r} className={Math.abs(s.retention - r) < 0.001 ? 'on' : ''} onClick={() => saveSettings({ retention: r })}>{pct(r)}</button>)}
        </div>
        <div className="muted small" style={{ marginTop: 6 }}>
          Khi đến hạn ôn, bạn còn nhớ khoảng {pct(s.retention)} số từ. Cao hơn thì nhớ chắc hơn nhưng phải ôn nhiều hơn
          (90% là mặc định; 95% thường tốn gấp đôi lượt ôn so với 90%).
        </div>
      </div>
      <label>Số lượt ôn tối đa mỗi ngày (0 = không giới hạn)
        <input type="number" min={0} max={9999} value={s.maxReviews} onChange={e => saveSettings({ maxReviews: num(e.target.value, 0, 9999) })} />
      </label>
      <div className="muted small" style={{ marginTop: 4 }}>Khi quá giới hạn, web ôn trước những từ dễ quên nhất; số còn lại để sang hôm sau.</div>
      <label>Khoảng cách ôn dài nhất (ngày)
        <input type="number" min={7} max={36500} value={s.maxInterval} onChange={e => saveSettings({ maxInterval: num(e.target.value, 7, 36500) })} />
      </label>
      <label className="check-row">
        <input type="checkbox" checked={s.fuzz} onChange={e => saveSettings({ fuzz: e.target.checked })} />
        <span>Trải đều lịch ôn <span className="muted small">(lệch ngày hẹn một chút để các từ học cùng ngày không dồn vào cùng một ngày ôn)</span></span>
      </label>
      <div className="fsrs-opt stack">
        <div className="field-label">Tối ưu tham số theo trí nhớ của bạn</div>
        <div className="small">
          Tỉ lệ nhớ thực tế 30 ngày qua: <b>{tr.rate === null ? 'chưa có dữ liệu' : `${pct(tr.rate)} (${tr.n} lượt ôn)`}</b> · mục tiêu {pct(s.retention)}.
        </div>
        <div className="small muted">
          Tối ưu ước lượng lại bạn nhớ một từ được bao lâu sau lần đánh giá đầu tiên ({GRADES.map((g, i) => `${g} ${days(w[i])}`).join(', ')}{s.fsrsW ? ', đã tối ưu' : ', mặc định'}),
          dựa trên {points} từ đã ôn lại sau ít nhất một ngày. Nên tối ưu khi có từ {MIN_POINTS} từ trở lên, và chạy lại mỗi tháng.
        </div>
        <div className="row">
          <button className="btn primary" onClick={run} disabled={points < MIN_POINTS}>Tối ưu</button>
          {s.fsrsW && <button className="btn" onClick={() => { saveSettings({ fsrsW: undefined }); setMsg('Đã về tham số mặc định.'); }}>Về mặc định</button>}
          {points < MIN_POINTS && <span className="small muted">Còn thiếu {MIN_POINTS - points} từ.</span>}
        </div>
        {msg && <div className="small">{msg}</div>}
      </div>
    </div>
  );
}
