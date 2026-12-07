import { useEffect } from 'react';
import { addSeconds } from '../lib/activity';

const IDLE_MS = 60_000;
const FLUSH_EVERY = 15;

/** Counts study seconds while mounted, the tab is visible and the user acted in the last 60 s. */
export function useActiveTimer(active = true) {
  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    let pending = 0;
    const touch = () => { last = Date.now(); };
    const events = ['keydown', 'mousedown', 'mousemove', 'wheel'] as const;
    events.forEach(e => window.addEventListener(e, touch, { passive: true }));
    const flush = () => { if (pending > 0) { const s = pending; pending = 0; addSeconds(s); } };
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - last <= IDLE_MS) {
        pending++;
        if (pending >= FLUSH_EVERY) flush();
      }
    }, 1000);
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(tick);
      events.forEach(e => window.removeEventListener(e, touch));
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [active]);
}
