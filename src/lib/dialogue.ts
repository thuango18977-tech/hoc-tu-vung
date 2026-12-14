import type { Word } from './types';
import { shuffle, type Rng } from './drill';
import { isNegative } from './tone';
import { compareSentence, pickSentence } from './listen';
import { containsPhrase } from './match';

/**
 * Hội thoại with fixed scripts (no AI): a scenario gives the partner's lines; each of your turns asks you to say,
 * in English, the idea of one example sentence of a folder word (shown in Vietnamese), using its phrase.
 */
export interface Line { en: string; vi: string }
export interface Scenario { id: string; title: string; setting: string; opener: Line; follow: Line[]; closing: Line }

export const SCENARIOS: Scenario[] = [
  {
    id: 'workshop', title: 'Ở xưởng thực hành', setting: 'Bạn đang làm việc ở xưởng, kỹ sư hướng dẫn hỏi bạn về công việc hôm nay.',
    opener: { en: "Hi! How is your work in the workshop going today?", vi: 'Chào em! Công việc ở xưởng hôm nay thế nào?' },
    follow: [
      { en: 'I see. What else did you notice?', vi: 'Anh hiểu rồi. Em còn để ý thấy gì nữa?' },
      { en: 'Good point. Anything else I should know?', vi: 'Ý hay đấy. Còn gì anh cần biết nữa không?' },
      { en: 'Interesting. Tell me more.', vi: 'Thú vị đấy. Kể thêm đi.' },
    ],
    closing: { en: 'Thanks, that is very clear. Keep up the good work!', vi: 'Cảm ơn em, rất rõ ràng. Cứ làm tốt như vậy nhé!' },
  },
  {
    id: 'project', title: 'Họp đồ án', setting: 'Bạn báo cáo tiến độ đồ án với giảng viên hướng dẫn.',
    opener: { en: "Let's talk about your project. What have you done this week?", vi: 'Nói về đồ án của em đi. Tuần này em đã làm được gì?' },
    follow: [
      { en: 'OK. And what about the next part?', vi: 'Được. Còn phần tiếp theo thì sao?' },
      { en: 'That sounds reasonable. What else?', vi: 'Nghe hợp lý. Còn gì nữa không?' },
      { en: 'Hmm, can you explain a bit more?', vi: 'Hừm, em giải thích thêm một chút được không?' },
    ],
    closing: { en: 'Great progress. See you next week.', vi: 'Tiến độ tốt lắm. Hẹn gặp em tuần sau.' },
  },
  {
    id: 'interview', title: 'Phỏng vấn thực tập', setting: 'Bạn đang phỏng vấn xin thực tập ở một công ty kỹ thuật.',
    opener: { en: 'Welcome! Could you tell me about your technical experience?', vi: 'Chào mừng bạn! Bạn kể về kinh nghiệm kỹ thuật của mình được không?' },
    follow: [
      { en: 'Nice. Can you give me another example?', vi: 'Tốt. Bạn cho tôi một ví dụ khác được không?' },
      { en: 'I like that. What else can you tell me?', vi: 'Tôi thích điều đó. Bạn còn gì để kể nữa không?' },
      { en: 'Interesting. Please go on.', vi: 'Thú vị đấy. Bạn nói tiếp đi.' },
    ],
    closing: { en: 'Thank you. We will contact you soon.', vi: 'Cảm ơn bạn. Chúng tôi sẽ sớm liên hệ.' },
  },
  {
    id: 'friend', title: 'Nói chuyện với bạn', setting: 'Một người bạn nước ngoài hỏi bạn dạo này học hành ra sao.',
    opener: { en: 'Hey, long time no see! What have you been up to?', vi: 'Này, lâu rồi không gặp! Dạo này bạn làm gì?' },
    follow: [
      { en: 'Really? What happened next?', vi: 'Thật à? Rồi sao nữa?' },
      { en: 'Oh, cool. Anything else?', vi: 'Ồ, hay đấy. Còn gì nữa không?' },
      { en: 'Wow. Tell me more!', vi: 'Chà. Kể thêm đi!' },
    ],
    closing: { en: 'Sounds like a busy time. Good luck!', vi: 'Nghe có vẻ bận rộn nhỉ. Chúc may mắn nhé!' },
  },
];

export interface UserTurn { word: Word; target: string; vi: string; phrase: string; phraseMeaning: string }
export type Turn = { who: 'partner'; line: Line } | ({ who: 'you' } & UserTurn);
export interface Dialogue { scenario: Scenario; turns: Turn[] }

export const DIALOGUE_SIZE = 4;

/** The word's example sentences that can be said in a dialogue: translated and not negative. */
const sayable = (w: Word) => (w.examples ?? []).filter(e => e.en?.trim() && e.vi?.trim() && !isNegative(e.en, e.vi, w.term));

/** Words that can make a turn: an example sentence with a Vietnamese translation. */
export function speakable(words: Word[]): Word[] {
  return words.filter(w => sayable(w).length > 0);
}

export function buildDialogue(words: Word[], size = DIALOGUE_SIZE, rng: Rng = Math.random, scenarioId?: string): Dialogue {
  const scenario = SCENARIOS.find(s => s.id === scenarioId) ?? SCENARIOS[Math.floor(rng() * SCENARIOS.length)];
  const picked = shuffle(speakable(words), rng).slice(0, size);
  const turns: Turn[] = [{ who: 'partner', line: scenario.opener }];
  picked.forEach((w, i) => {
    const s = pickSentence({ ...w, examples: sayable(w) }, rng);
    turns.push({ who: 'you', word: w, target: s.text, vi: s.vi, phrase: s.phrase, phraseMeaning: s.phraseMeaning });
    turns.push({ who: 'partner', line: i === picked.length - 1 ? scenario.closing : scenario.follow[i % scenario.follow.length] });
  });
  return { scenario, turns };
}

export interface ReplyGrade { ok: boolean; exact: boolean; usedPhrase: boolean; score: number }

/** A reply is good when it is close to the model sentence or uses the phrase in a sentence of its own. */
export function gradeReply(answer: string, turn: UserTurn): ReplyGrade {
  const res = compareSentence(answer, turn.target);
  const usedPhrase = containsPhrase(answer, turn.phrase).found;
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  return { ok: res.verdict !== 'wrong' || (usedPhrase && words >= 3), exact: res.verdict === 'correct', usedPhrase, score: res.score };
}
