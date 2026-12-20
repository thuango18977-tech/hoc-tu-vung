import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { db, getSettings } from '../lib/db';
import { listFolders } from '../lib/folders';
import { loadSession } from '../lib/actions';
import { loadMistakes } from '../lib/leech';
import { activeDays, computeStreak, dayKey } from '../lib/day';
import { useKeys } from '../hooks/useKeys';
import { Kbd, STATE_LABEL } from '../components/ui';
import { loadTodayPicks } from '../lib/todaypicks';
import { shuffle } from '../lib/drill';
import DrillRunner from './drill/DrillRunner';
import TodayPicks, { type PickPractice } from './today/TodayPicks';
import type { WordState } from '../lib/types';

const STATES: WordState[] = ['mastered', 'practicing', 'remembering', 'new'];

export default function Today() {
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [session, days, words, settings, mistakes, folders, picks] = await Promise.all([loadSession(), db.studyDays.toArray(), db.words.toArray(), getSettings(), loadMistakes(), listFolders(), loadTodayPicks()]);
    const today = dayKey(Date.now());
    const counts = Object.fromEntries(STATES.map(s => [s, words.filter(w => w.state === s).length])) as Record<WordState, number>;
    return {
      session, counts, total: words.length, mistakes: mistakes.length, words, folders, picks,
      streak: computeStreak(activeDays(days), today),
      minutes: Math.floor((days.find(d => d.day === today)?.seconds ?? 0) / 60),
      backupDue: words.length > 0 && (!settings.lastBackupAt || Date.now() - settings.lastBackupAt > 7 * 86400_000),
      neverBackedUp: !settings.lastBackupAt,
    };
  });
  const [practice, setPractice] = useState<PickPractice | null>(null);
  const todo = data ? data.session.reviews.length + data.session.practice.length + data.session.fresh.length : 0;
  useKeys(e => { if (e.key === 'Enter' && todo > 0 && !practice) nav('/session'); });
  if (!data) return null;
  if (practice) {
    const pickedWords = () => { const ids = new Set(data.picks); return shuffle(data.words.filter(w => ids.has(w.id!))); };
    return <DrillRunner mode={practice.mode} dir={practice.dir} all={data.words} pick={pickedWords} onExit={() => setPractice(null)} exitLabel="Về Hôm nay" />;
  }
  const h = Math.floor(data.minutes / 60), m = data.minutes % 60;

  return (
    <div className="stack">
      <div className="row spread">
        <h1 style={{ margin: 0 }}>Hôm nay</h1>
        <div className="row muted">
          <span>🔥 Streak <b>{data.streak}</b> ngày</span>
          <span>⏱ {h}h {String(m).padStart(2, '0')}' hôm nay</span>
        </div>
      </div>
      {data.backupDue && <div className="warn small">{data.neverBackedUp ? 'Bạn chưa sao lưu lần nào.' : 'Đã hơn 7 ngày chưa sao lưu.'} <Link to="/settings">Sao lưu ngay</Link> để không lỡ mất tiến độ.</div>}
      {data.total === 0 ? (
        <div className="panel">Chưa có từ nào. Vào <Link to="/import">Nhập</Link> để thêm bộ từ đầu tiên (có sẵn dữ liệu mẫu để thử).</div>
      ) : (
        <div className="panel stack">
          <div className="stats3">
            <div className="stat"><div className="n">{data.session.reviews.length}</div><div className="l">Ôn tập</div></div>
            <div className="stat"><div className="n">{data.session.practice.length}</div><div className="l">Luyện dùng</div></div>
            <div className="stat"><div className="n">{data.session.fresh.length}</div><div className="l">Từ mới</div></div>
          </div>
          <div className="row" style={{ justifyContent: 'center', padding: '12px 0' }}>
            {todo > 0
              ? <button className="btn primary big" onClick={() => nav('/session')}>Bắt đầu buổi học <Kbd>Enter</Kbd></button>
              : <div className="muted">Xong hết việc hôm nay rồi. Mai quay lại nhé!</div>}
          </div>
          {data.session.held > 0 && <div className="muted small" style={{ textAlign: 'center' }}>
            Còn {data.session.held} từ đến hạn để sang hôm sau (giới hạn lượt ôn mỗi ngày trong <Link to="/settings">Cài đặt</Link>).
          </div>}
          <div className="muted small" style={{ textAlign: 'center' }}>
            {STATES.map(s => `${STATE_LABEL[s]} ${data.counts[s]}`).join(' · ')}
          </div>
        </div>
      )}
      {data.total > 0 && <TodayPicks words={data.words} folders={data.folders} picks={data.picks} onStart={setPractice} />}
      {data.mistakes > 0 && (
        <Link to="/mistakes" className="panel row spread mistakes-link">
          <span>❗ <b>{data.mistakes}</b> từ bạn hay sai</span><span className="btn small-btn">Ôn từ hay sai →</span>
        </Link>
      )}
    </div>
  );
}
