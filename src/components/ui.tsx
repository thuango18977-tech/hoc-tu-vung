import type { ReactNode } from 'react';
import { speak } from '../lib/speech';
import type { WordState } from '../lib/types';

export function Speak({ text, title = 'Nghe' }: { text: string; title?: string }) {
  return <button className="icon-btn" title={title} aria-label={title} onClick={e => { e.stopPropagation(); speak(text); }}>🔊</button>;
}

export function Kbd({ children }: { children: ReactNode }) { return <kbd>{children}</kbd>; }

export const STATE_LABEL: Record<WordState, string> = {
  new: 'Mới', remembering: 'Đang nhớ', practicing: 'Luyện dùng', mastered: 'Đã thuộc',
};

export function StatePill({ state }: { state: WordState }) {
  return <span className={`pill ${state}`}>{STATE_LABEL[state]}</span>;
}

/** Renders text with [start,end) highlighted. */
export function Highlight({ text, start, end }: { text: string; start: number; end: number }) {
  if (start < 0) return <>{text}</>;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}
