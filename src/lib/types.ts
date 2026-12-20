export type WordState = 'new' | 'remembering' | 'practicing' | 'mastered';
export type Grade = 1 | 2 | 3 | 4;

/** `pattern`: the pattern the phrase was picked from, e.g. "get + adj: trở nên". */
export interface Collocation { phrase: string; meaning: string; pattern?: string }
export interface ChosenSense { pos: string; vi: string; en?: string }
export interface Example { en: string; vi: string }
/** A related word form (word formation), e.g. efficient (adj) for efficiency. */
export interface WordForm { word: string; pos: string; meaning: string }

/** ts-fsrs Card with dates stored as epoch ms. */
export interface SrsCard {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: number;
}

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface Deck { id?: number; name: string; createdAt: number }

/** A user-named topic folder; a word can sit in several folders. */
export interface Folder { id?: number; name: string; createdAt: number }

export interface Word {
  id?: number;
  deckId: number;
  term: string;
  termKey: string; // lowercased term for matching on re-import
  meaning: string;
  ipa?: string;
  pos?: string;
  collocations: Collocation[];
  examples: Example[];
  forms?: WordForm[];
  /** The sense the user chose to learn (part of speech, Vietnamese meaning, English gloss). Collocation and example
   *  suggestions follow it. Missing on older records. */
  sense?: ChosenSense;
  synonyms?: string[];
  antonyms?: string[];
  folderIds?: number[];
  /** Marked with a star in the word list. Missing on older records = not starred. */
  starred?: boolean;
  /** CEFR level. undefined = not looked up yet (filled in automatically), null = not in the word lists. */
  level?: CefrLevel | null;
  /** True when the user (or an imported file) set the level; automatic lookup then leaves it alone. */
  levelManual?: boolean;
  /** Times the word was missed in listening/speaking practice, and when last. Missing on older records = 0. */
  missCount?: number;
  lastMissAt?: number;
  /** When the user marked the word as remembered on "Từ hay sai"; misses and lapses before it no longer count. */
  missResetAt?: number;
  source?: string;
  state: WordState;
  srs: SrsCard | null;
  nextCollocation: number;
  createdAt: number;
  /** Time of the last change (set automatically); used to pick the newer copy when syncing devices. */
  updatedAt?: number;
}

export interface Attempt {
  id?: number;
  wordId: number;
  phrase: string;
  mode: 'write' | 'speak';
  text: string;
  correct: boolean;
  at: number;
  day: string;
}

export interface ReviewLog { id?: number; wordId: number; grade: Grade; at: number; day: string }

export interface DayCounts { seconds: number; reviews: number; newWords: number; attempts: number }
/** Totals for one day; byDevice keeps each device's share so syncing adds devices up instead of counting twice. */
export interface StudyDay extends DayCounts { day: string; byDevice?: Record<string, DayCounts> }

export interface Settings {
  newPerDay: number;
  maxPractice: number;
  voiceURI?: string;
  theme: 'light' | 'dark' | 'system';
  lastBackupAt?: number;
  /** FSRS target retention (0.70–0.97): higher = more reviews, better recall. */
  retention: number;
  /** Most SRS reviews per day; 0 = no limit. The rest wait for the next day, most-forgotten first. */
  maxReviews: number;
  /** Longest gap between reviews, in days. */
  maxInterval: number;
  /** Spread due dates a little so reviews don't pile up on one day. */
  fuzz: boolean;
  /** FSRS weights from "Tối ưu"; missing = FSRS defaults. */
  fsrsW?: number[];
}

export type ImportWord = Pick<Word, 'term' | 'meaning' | 'ipa' | 'pos' | 'collocations' | 'examples' | 'forms' | 'synonyms' | 'antonyms' | 'source'> & { folders?: string[]; level?: CefrLevel };
