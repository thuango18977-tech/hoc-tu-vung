/**
 * How long an answer stays on screen before the next card comes up by itself, in one place for every practice screen.
 * Kept short on purpose; Enter always skips the wait. A wrong answer stays longer so the right one can be read.
 */
export const NEXT_MS = {
  /** A right pick in a multiple-choice question. */
  right: 500,
  /** A wrong pick: time to read the right answer. */
  wrong: 1300,
  /** A right typed word. */
  typed: 600,
  /** A typed word with a small slip (missing accent, typo): time to see the exact spelling. */
  close: 1200,
  /** A right sentence (grammar, dictation, speaking, dialogue). */
  sentence: 800,
};

/** Length of the page turn between two cards; same value as --page-ms in styles.css. */
export const PAGE_MS = 420;

/** False when the system asks for less motion (or cannot tell, as in tests). */
export function motionOk(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
