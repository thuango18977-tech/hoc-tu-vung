import { useEffect, useState, type CSSProperties } from 'react';
import { motionOk } from '../lib/motion';

const COLORS = ['var(--accent)', 'var(--good)', 'var(--star)', 'var(--orange)', 'var(--bad)'];
const PIECES = 70;
const LIFE_MS = 2600;

const make = () => Array.from({ length: PIECES }, (_, i) => {
  const side = Math.random() * 2 - 1;
  return {
    '--dx': `${side * 38}vw`, '--up': `${-(12 + Math.random() * 26)}vh`, '--turn': `${(Math.random() * 6 - 3) * 360}deg`,
    background: COLORS[i % COLORS.length], animationDelay: `${Math.random() * 0.15}s`, animationDuration: `${1.5 + Math.random() * 0.8}s`,
    borderRadius: i % 3 ? 2 : '50%',
  } as CSSProperties;
});

/** A short burst when a practice round is finished; it never takes clicks, clears itself, and is skipped with reduced motion. */
export default function Confetti() {
  const [pieces, setPieces] = useState<CSSProperties[]>(() => (motionOk() ? make() : []));
  useEffect(() => {
    const t = setTimeout(() => setPieces([]), LIFE_MS);
    return () => clearTimeout(t);
  }, []);
  if (!pieces.length) return null;
  return <div className="confetti" aria-hidden="true">{pieces.map((style, i) => <i key={i} style={style} />)}</div>;
}
