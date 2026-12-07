import { useEffect, useRef } from 'react';

/** Global key handler; ignored while typing in inputs unless allowInInputs lists the key. */
export function useKeys(handler: (e: KeyboardEvent) => void, allowInInputs: string[] = []) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (typing && !allowInInputs.includes(e.key)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      ref.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [allowInInputs.join(',')]);
}
