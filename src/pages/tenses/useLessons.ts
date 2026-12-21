import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import { mergeLessons, PACK_KEY, type GrammarPack } from '../../lib/grammarpack';
import { TENSES } from '../../data/tenses';
import type { Lesson } from '../../lib/tenses';

/** All grammar lessons: the bundled ones plus the user's imported pack. undefined while loading. */
export function useLessons(): { lessons: Lesson[]; pack: GrammarPack | null } | undefined {
  return useLiveQuery(async () => {
    const pack = ((await db.meta.get(PACK_KEY))?.value as GrammarPack | undefined) ?? null;
    return { lessons: mergeLessons(TENSES, pack), pack };
  }, []);
}
