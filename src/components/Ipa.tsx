import { useEffect, useState } from 'react';
import { ensureIpa, formatIpa } from '../lib/ipa';
import type { Word } from '../lib/types';

type W = Pick<Word, 'term' | 'ipa' | 'pos'> & { id?: number };

/** The word's IPA; looked up (and saved) when it has none. undefined while looking. */
export function useIpa(word: W): string | undefined {
  const own = formatIpa(word.ipa);
  const [found, setFound] = useState<{ term: string; ipa: string }>();
  useEffect(() => {
    if (own) return;
    let live = true;
    ensureIpa(word).catch(() => '').then(ipa => { if (live) setFound({ term: word.term, ipa }); });
    return () => { live = false; };
  }, [word.id, word.term, own]);
  return own || (found?.term === word.term ? found.ipa : undefined);
}

/**
 * Phonetic transcription of a word, with its part of speech when `pos` is set. As a line of its own (default) it keeps
 * its place while the lookup runs, so the card does not jump; `inline` puts it inside a sentence.
 * Do not show it before the answer on a card that asks for the English word: it would give the answer away.
 */
export function Ipa({ word, pos, inline }: { word: W; pos?: boolean; inline?: boolean }) {
  const ipa = useIpa(word);
  const p = pos ? word.pos?.trim() : '';
  if (inline) return ipa ? <span className="ipa"> {ipa}</span> : null;
  if (ipa === '' && !p) return null;
  return <div className="ipa-line">{ipa ? <span className="ipa">{ipa}</span> : ipa === undefined && !p ? '\u00a0' : null}{ipa && p ? ' · ' : ''}{p}</div>;
}
