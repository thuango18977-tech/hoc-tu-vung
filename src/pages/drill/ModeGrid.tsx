import { useState, type ReactNode } from 'react';
import type { DrillMode } from '../../lib/drill';

const I = ({ children }: { children: ReactNode }) => (
  <svg className="mode-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const bookOpen = <><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></>;
const ICONS = {
  combo: <I><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></I>,
  speaking: <I><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></I>,
  talk: <I><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></I>,
  grammar: <I>{bookOpen}</I>,
  reading: <I>{bookOpen}<path d="M6 8h2M6 12h2M16 8h2M16 12h2" /></I>,
  learn: <I><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></I>,
  test: <I><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" /></I>,
  dictation: <I><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></I>,
};

export type StudyMode = DrillMode | 'grammar' | 'dictation' | 'speaking' | 'reading' | 'talk';
type Tile = { key: keyof typeof ICONS; label: string; mode?: StudyMode; hint?: string; badge?: string };
/** Same order as the design: Kết hợp, Speaking, Hội thoại / Ngữ pháp, Đọc hiểu, Học / Test/Game, Nghe chép. */
const TILES: Tile[] = [
  { key: 'combo', label: 'Kết hợp', mode: 'combo', badge: 'Đề xuất', hint: 'Lượt 5 từ: trắc nghiệm rồi gõ lại nghĩa' },
  { key: 'speaking', label: 'Speaking', mode: 'speaking', hint: 'Nói lại câu mẫu, rồi tự nói một câu có dùng từ' },
  { key: 'talk', label: 'Hội thoại', mode: 'talk', hint: 'Hội thoại theo kịch bản, bạn nói hoặc gõ câu đáp có dùng từ' },
  { key: 'grammar', label: 'Ngữ pháp', mode: 'grammar', hint: 'Dịch câu, điền từ, sắp xếp câu từ câu ví dụ' },
  { key: 'reading', label: 'Đọc hiểu', mode: 'reading', hint: 'Đọc đoạn văn ghép từ câu ví dụ, đoán nghĩa theo ngữ cảnh' },
  { key: 'learn', label: 'Học', mode: 'flashcard', hint: 'Lật thẻ, tự đánh giá nhớ hay chưa' },
  { key: 'test', label: 'Test/Game', hint: 'Trắc nghiệm hoặc gõ nghĩa' },
  { key: 'dictation', label: 'Nghe Chép', mode: 'dictation', hint: 'Nghe câu ví dụ có collocation rồi gõ lại' },
];

/** The study modes of a folder. Modes without content yet are shown as "Sắp có". */
export default function ModeGrid({ onPick, disabled }: { onPick: (m: StudyMode) => void; disabled?: boolean }) {
  const [testOpen, setTestOpen] = useState(false);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="mode-grid">
        {TILES.map(t => {
          const soon = !t.mode && t.key !== 'test';
          const click = () => (t.mode ? onPick(t.mode) : setTestOpen(o => !o));
          return (
            <button key={t.key} className={`mode-tile ${t.badge ? 'featured' : ''} ${t.key === 'test' && testOpen ? 'open' : ''}`}
              disabled={soon || disabled} onClick={click} title={soon ? 'Sắp có' : t.hint}>
              {ICONS[t.key]}<span>{t.label}</span>
              {t.badge && <span className="mode-badge">✦ {t.badge}</span>}
              {soon && <span className="mode-soon">Sắp có</span>}
            </button>
          );
        })}
      </div>
      {testOpen && !disabled && (
        <div className="row mode-sub">
          <span className="small muted">Test/Game:</span>
          <button className="btn small-btn" onClick={() => onPick('quiz')}>Trắc nghiệm 4 đáp án</button>
          <button className="btn small-btn" onClick={() => onPick('type')}>Gõ nghĩa</button>
        </div>
      )}
    </div>
  );
}
