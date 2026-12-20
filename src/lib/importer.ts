import { db } from './db';
import { folderIdsByName } from './folders';
import { isLevel } from './cefr';
import type { Collocation, Example, ImportWord, Word, WordForm } from './types';

const FORMAT_ERROR = 'Không đúng định dạng vocab-v1';

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

export function parseVocabJson(text: string): { deck: string; words: ImportWord[] } {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new Error(FORMAT_ERROR); }
  if (!data || data.format !== 'vocab-v1' || !Array.isArray(data.words)) throw new Error(FORMAT_ERROR);
  const words: ImportWord[] = [];
  for (const w of data.words) {
    const term = str(w?.term);
    const meaning = str(w?.meaning);
    if (!term || !meaning) continue;
    const collocations: Collocation[] = (Array.isArray(w.collocations) ? w.collocations : [])
      .filter((c: any) => str(c?.phrase))
      .map((c: any) => ({ phrase: str(c.phrase)!, meaning: str(c.meaning) ?? '', ...(str(c.pattern) ? { pattern: str(c.pattern)! } : {}) }));
    const examples: Example[] = (Array.isArray(w.examples) ? w.examples : [])
      .filter((e: any) => str(e?.en))
      .map((e: any) => ({ en: str(e.en)!, vi: str(e.vi) ?? '' }));
    const forms: WordForm[] = (Array.isArray(w.forms) ? w.forms : [])
      .filter((f: any) => str(f?.word))
      .map((f: any) => ({ word: str(f.word)!, pos: str(f.pos) ?? '', meaning: str(f.meaning) ?? '' }));
    const strs = (v: unknown) => (Array.isArray(v) ? v : []).map(str).filter((x): x is string => !!x);
    const folders = [...new Set([...strs(w.folders), ...(str(data.folder) ? [str(data.folder)!] : [])])];
    const level = str(w.level)?.toUpperCase();
    words.push({ term, meaning, ipa: str(w.ipa), pos: str(w.pos), collocations, examples, forms, synonyms: strs(w.synonyms), antonyms: strs(w.antonyms), source: str(w.source),
      ...(folders.length ? { folders } : {}), ...(isLevel(level) ? { level } : {}) });
  }
  return { deck: str(data.deck) ?? 'Bộ từ mới', words };
}

export function parseQuizletText(text: string): { words: ImportWord[]; errors: { line: number; text: string }[] } {
  const words: ImportWord[] = [];
  const errors: { line: number; text: string }[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const tab = raw.indexOf('\t');
    const term = tab >= 0 ? raw.slice(0, tab).trim() : '';
    const meaning = tab >= 0 ? raw.slice(tab + 1).trim() : '';
    if (!term || !meaning) { errors.push({ line: i + 1, text: raw }); return; }
    words.push({ term, meaning, collocations: [], examples: [] });
  });
  return { words, errors };
}

export async function importIntoDeck(deckName: string, words: ImportWord[]): Promise<{ added: number; updated: number }> {
  const name = deckName.trim() || 'Bộ từ mới';
  return db.transaction('rw', db.decks, db.words, db.folders, async () => {
    let deck = await db.decks.where('name').equals(name).first();
    const deckId = deck?.id ?? (await db.decks.add({ name, createdAt: Date.now() }));
    let added = 0, updated = 0;
    for (const w of words) {
      const termKey = w.term.toLowerCase();
      const existing = await db.words.where('[deckId+termKey]').equals([deckId, termKey]).first();
      const fids = w.folders?.length ? await folderIdsByName(w.folders) : [];
      const folderIds = [...new Set([...(existing?.folderIds ?? []), ...fids])];
      const content = { term: w.term, termKey, meaning: w.meaning, ipa: w.ipa, pos: w.pos, collocations: w.collocations, examples: w.examples,
        forms: w.forms ?? [], synonyms: w.synonyms ?? [], antonyms: w.antonyms ?? [], source: w.source,
        // A level given in the file counts as chosen; without one the app looks it up (see fillMissingLevels).
        ...(w.level ? { level: w.level, levelManual: true } : {}) };
      if (existing) {
        await db.words.update(existing.id!, {
          ...content,
          collocations: w.collocations.length ? w.collocations : existing.collocations,
          examples: w.examples.length ? w.examples : existing.examples,
          forms: w.forms?.length ? w.forms : existing.forms,
          synonyms: w.synonyms?.length ? w.synonyms : existing.synonyms,
          antonyms: w.antonyms?.length ? w.antonyms : existing.antonyms,
          ipa: w.ipa ?? existing.ipa, pos: w.pos ?? existing.pos, source: w.source ?? existing.source,
          folderIds,
        });
        updated++;
      } else {
        const word: Word = { ...content, folderIds, deckId, state: 'new', srs: null, nextCollocation: 0, createdAt: Date.now() + added };
        await db.words.add(word);
        added++;
      }
    }
    return { added, updated };
  });
}
