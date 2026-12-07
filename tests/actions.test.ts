import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../src/lib/db';
import { importIntoDeck } from '../src/lib/importer';
import { learnWord, reviewWord, saveAttempt, loadSession } from '../src/lib/actions';

beforeEach(async () => { await db.delete(); await db.open(); });

describe('actions', () => {
  it('learn, review and attempt persist and log activity', async () => {
    await importIntoDeck('D', [{ term: 'a', meaning: 'b', collocations: [], examples: [] }]);
    let s = await loadSession();
    expect(s.fresh).toHaveLength(1);
    let w = await learnWord(s.fresh[0]);
    s = await loadSession();
    expect(s.fresh).toHaveLength(0);
    expect(s.reviews).toHaveLength(1);
    w = await reviewWord(w, 3);
    expect(await db.reviews.count()).toBe(1);
    w = await saveAttempt({ ...w, state: 'practicing' }, { phrase: 'a', mode: 'write', text: 'a b', correct: true });
    expect(await db.attempts.count()).toBe(1);
    const day = (await db.studyDays.toArray())[0];
    expect([day.newWords, day.reviews, day.attempts]).toEqual([1, 1, 1]);
    expect((await loadSession()).practice).toHaveLength(0);
  });
});
