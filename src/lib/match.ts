interface Tok { w: string; start: number; end: number }

function tokens(s: string): Tok[] {
  return [...s.matchAll(/[A-Za-z0-9']+/g)].map(m => ({ w: m[0].toLowerCase(), start: m.index!, end: m.index! + m[0].length }));
}

/** Base forms a token could come from (regular inflections only). */
function stems(w: string): Set<string> {
  const out = new Set([w]);
  const add = (s: string) => { if (s.length >= 2) out.add(s); };
  if (w.endsWith('ies') || w.endsWith('ied')) add(w.slice(0, -3) + 'y');
  for (const suf of ['ing', 'es', 'ed', 's', 'd']) {
    if (!w.endsWith(suf)) continue;
    const base = w.slice(0, -suf.length);
    add(base);
    if (suf === 'ing' || suf === 'ed') {
      add(base + 'e');
      if (base.length > 2 && base.at(-1) === base.at(-2)) add(base.slice(0, -1));
    }
  }
  return out;
}

function same(a: string, b: string): boolean {
  if (a === b) return true;
  const sa = stems(a);
  for (const s of stems(b)) if (sa.has(s)) return true;
  return false;
}

/** Finds `phrase` in `sentence` ignoring case/punctuation and regular inflections; one extra word may sit inside the phrase. */
export function containsPhrase(sentence: string, phrase: string): { found: boolean; start: number; end: number } {
  const st = tokens(sentence);
  const pt = tokens(phrase).map(t => t.w);
  const miss = { found: false, start: -1, end: -1 };
  if (!pt.length) return miss;
  for (let i = 0; i < st.length; i++) {
    if (!same(st[i].w, pt[0])) continue;
    let si = i + 1, skips = 0, ok = true;
    for (let j = 1; j < pt.length; j++) {
      if (si < st.length && same(st[si].w, pt[j])) { si++; continue; }
      if (skips === 0 && si + 1 < st.length && same(st[si + 1].w, pt[j])) { skips++; si += 2; continue; }
      ok = false; break;
    }
    if (ok) return { found: true, start: st[i].start, end: st[si - 1].end };
  }
  return miss;
}
