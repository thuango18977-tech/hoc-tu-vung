import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { activeDays, computeStreak, dayKey, longestStreak, shiftDay } from '../lib/day';
import { STATE_LABEL } from '../components/ui';
import type { WordState } from '../lib/types';

const STATES: WordState[] = ['new', 'remembering', 'practicing', 'mastered'];

function Bars({ data }: { data: { day: string; min: number }[] }) {
  const max = Math.max(10, ...data.map(d => d.min));
  const W = 720, H = 180, bw = W / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} width="100%" role="img" aria-label="Số phút học 30 ngày gần nhất">
      <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line)" />
      {data.map((d, i) => {
        const h = (d.min / max) * (H - 16);
        return (
          <g key={d.day}>
            <rect x={i * bw + 3} y={H - h} width={bw - 6} height={h} rx="3" fill="var(--accent)"><title>{`${d.day}: ${d.min} phút`}</title></rect>
            {i % 5 === 4 && <text x={i * bw + bw / 2} y={H + 16} fontSize="11" textAnchor="middle" fill="var(--muted)">{d.day.slice(8)}/{d.day.slice(5, 7)}</text>}
          </g>
        );
      })}
      <text x="4" y="12" fontSize="11" fill="var(--muted)">{max} phút</text>
    </svg>
  );
}

function Heatmap({ days, today }: { days: Set<string>; today: string }) {
  const cells: { day: string; col: number; row: number }[] = [];
  const start = shiftDay(today, -363);
  const startDow = (new Date(start + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
  for (let i = 0; i < 364; i++) {
    const idx = i + startDow;
    cells.push({ day: shiftDay(start, i), col: Math.floor(idx / 7), row: idx % 7 });
  }
  const s = 13;
  return (
    <svg viewBox={`0 0 ${54 * s} ${7 * s}`} width="100%" role="img" aria-label="Các ngày đã học trong năm">
      {cells.map(c => (
        <rect key={c.day} x={c.col * s} y={c.row * s} width={s - 3} height={s - 3} rx="2"
          fill={days.has(c.day) ? 'var(--good)' : 'var(--line)'}><title>{c.day}</title></rect>
      ))}
    </svg>
  );
}

export default function Stats() {
  const data = useLiveQuery(async () => ({ days: await db.studyDays.toArray(), words: await db.words.toArray() }));
  if (!data) return null;
  const today = dayKey(Date.now());
  const act = activeDays(data.days);
  const secs = new Map(data.days.map(d => [d.day, d.seconds]));
  const last30 = Array.from({ length: 30 }, (_, i) => shiftDay(today, i - 29)).map(day => ({ day, min: Math.round((secs.get(day) ?? 0) / 60) }));
  const totalMin = Math.round(data.days.reduce((a, d) => a + d.seconds, 0) / 60);

  return (
    <div className="stack">
      <h1>Thống kê</h1>
      <div className="stats3">
        <div className="panel stat"><div className="n">{computeStreak(act, today)}</div><div className="l">Streak hiện tại (dài nhất {longestStreak(act)})</div></div>
        <div className="panel stat"><div className="n">{Math.floor(totalMin / 60)}h{String(totalMin % 60).padStart(2, '0')}</div><div className="l">Tổng giờ học</div></div>
        <div className="panel stat"><div className="n">{act.length}</div><div className="l">Ngày đã học</div></div>
      </div>
      <div className="stack cols-2">
        <section className="stack">
          <h2>Số phút học 30 ngày gần nhất</h2>
          <div className="panel"><Bars data={last30} /></div>
        </section>
        <section className="stack">
          <h2>Từ theo trạng thái</h2>
          <div className="panel">
            <table><tbody>
              {STATES.map(s => <tr key={s}><td>{STATE_LABEL[s]}</td><td style={{ textAlign: 'right' }}><b>{data.words.filter(w => w.state === s).length}</b></td></tr>)}
            </tbody></table>
          </div>
        </section>
      </div>
      <h2>Các ngày đã học trong năm</h2>
      <div className="panel"><Heatmap days={new Set(act)} today={today} /></div>
    </div>
  );
}
