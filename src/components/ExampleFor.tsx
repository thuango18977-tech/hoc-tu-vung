import type { Word } from '../lib/types';
import { examplesOf, recentlyNotFound, type ItemKind } from '../lib/examples';
import { Marked } from '../pages/wordpractice/WordCards';
import { Speak } from './ui';

/** The first example sentence of the word that contains the phrase, with the phrase marked and the Vietnamese below. */
export function ExampleFor({ word, phrase, kind, busy }: { word: Word; phrase: string; kind: ItemKind; busy?: boolean }) {
  if (!phrase.trim()) return null;
  const ex = examplesOf(word, { kind, phrase })[0];
  if (!ex) {
    return <div className="ex-for tiny muted">{busy ? 'Đang tìm câu ví dụ…' : recentlyNotFound(phrase) ? 'Chưa tìm được câu ví dụ có cụm này.' : 'Chưa có câu ví dụ (bấm Lưu để tự tìm).'}</div>;
  }
  return (
    <div className="ex-for">
      <div><Marked text={ex.en} phrase={phrase} /> <Speak text={ex.en} /></div>
      {ex.vi?.trim() ? <div className="tiny muted">{ex.vi}</div> : <div className="tiny muted">{busy ? 'Đang dịch…' : 'chưa có bản dịch'}</div>}
    </div>
  );
}
