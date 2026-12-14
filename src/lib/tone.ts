/**
 * Tone of example sentences. Thuan wants examples that feel positive: no death, violence, crime, illness,
 * hatred, sadness or hopeless lines ("The only thing that's certain in life is death."). Sentences are checked
 * against a list of negative words in English and in the Vietnamese translation; such sentences are left out
 * wherever the app picks or shows an example, and cheerful ones are preferred when ranking.
 *
 * A word being learned can itself be negative ("funeral", "disease"): the words of `allow` (the term and the
 * collocation) never count against a sentence, so such words still get their example sentences.
 */
import type { Example } from './types';

// English negative words, matched as whole words. Each entry is a regex fragment for one word family.
const EN_NEGATIVE = [
  'die[sd]?|dying', 'dead(ly)?', 'deaths?', 'kill(s|ed|er|ers|ing)?', 'murder(s|ed|er|ers|ing|ous)?',
  'suicid(e|al)', 'corpses?', 'funerals?', 'cemetery', 'graveyard', 'coffins?', 'bur(y|ied|ies|ying)', 'tomb',
  'blood(y|ied)?', 'bleed(s|ing)?', 'guns?', 'pistol', 'rifle', 'shoot(s|ing)?', 'shot (dead|him|her|them|me)',
  'stab(s|bed|bing)?', 'wars?', 'warfare', 'bomb(s|ed|ing)?', 'weapons?', 'violen(ce|t|tly)', 'assault(ed)?',
  'rape[ds]?', 'tortur(e|ed|es|ing)', 'terror(ist|ists|ism)?', 'massacre', 'genocide', 'slaughter(ed)?',
  'execut(ion|ed)', 'hang(ed) (him|her|them|himself|herself|themselves)', 'beat (him|her|them|me|you) up',
  'hate(s|d)?', 'hating', 'hatred', 'despise[sd]?', 'enem(y|ies)', 'revenge', 'curse[sd]?', 'damn(ed)?', 'hell',
  'cancer', 'tumou?r', 'diseases?', 'illness', 'plague', 'pandemic', 'epidemic', 'virus', 'infected',
  'pain(ful)?', 'agony', 'wounded', 'injur(ed|y|ies)', 'accidents?', 'crash(ed)?', 'disaster(s)?', 'tragi(c|cally)',
  'trag(edy|edies)', 'catastroph(e|ic)', 'earthquake', 'famine', 'starv(e|ed|ing)', 'poison(ed|ous)?',
  'sad(ly|ness|der|dest)?', 'unhappy', 'miser(y|able)', 'depress(ed|ion|ing)', 'lonel(y|iness)', 'grie(f|ve|ved)',
  'mourn(s|ed|ing)?', 'despair', 'hopeless(ly|ness)?', 'meaningless', 'pointless', 'worthless', 'useless',
  'cr(y|ies|ied|ying)', 'tears', 'weep(s|ing)?', 'wept', 'sob(s|bed|bing)', 'heartbroken', 'regret(s|ted)?',
  'afraid of dying', 'scared', 'terrifi(ed|ying)', 'nightmares?', 'fear(s|ed|ful)?',
  'crim(e|es|inal|inals)', 'prison(er|ers)?', 'jail(ed)?', 'arrest(ed)?', 'steal(s|ing)?', 'stole(n)?', 'thie(f|ves)',
  'rob(s|bed|bery|ber|bers)?', 'burglar(y|s)?', 'kidnap(ped|per)?', 'drugs?', 'cocaine', 'heroin', 'drunk(en)?',
  'gambl(e|ing)', 'cheat(s|ed|ing)?', 'lie[ds]? to', 'liars?', 'betray(s|ed|al)?', 'divorce[d]?',
  'stupid(ity)?', 'idiot(s|ic)?', 'fool(s|ish)?', 'dumb', 'ugly', 'disgust(ing|ed)?', 'shut up', 'jerk',
  'nobody (likes|loves|cares)', 'no one (likes|loves|cares)', 'no hope', 'give up on life', 'life is (hard|short|unfair|meaningless|pointless)',
  'worst', 'awful', 'horrible', 'terrible', 'evil', 'cruel(ty)?', 'abus(e|ed|ive)', 'victims?', 'slaves?', 'slavery',
  'poverty', 'homeless', 'unemployed', 'fired', 'bankrupt', 'starving', 'sick', 'ill', 'fever', 'vomit(ed|ing)?',
  'discriminat(e|ed|es|ing|ion)', 'racis(m|t|ts)', 'prejudice[sd]?', 'insult(s|ed|ing)?', 'bull(y|ied|ies|ying)',
  'punish(es|ed|ing|ment)?', 'threat(s|en|ens|ened|ening)?', 'fight(s|ing)?', 'fought', 'angry', 'anger',
  'attack(s|ed|ing)?', 'punch(ed|es)?', 'slap(s|ped)?', 'hit (him|her|me|you|them)', 'hurt(s|ing)?', 'jealous',
  'rude(ly|ness)?', 'guilty', 'ashamed', 'suffer(s|ed|ing)?', 'hostages?', 'scams?', 'brib(e|ed|es|ery)',
  'corrupt(ed|ion)?', 'destroy(s|ed|ing)?', 'ruin(s|ed)?', 'scream(s|ed|ing)?', 'drown(s|ed|ing)?', 'chok(e|ed|es|ing)',
  'lost (his|her|my|their|your|our) (job|jobs|life|lives)',
  // Politics, religion and conflicts between peoples: sensitive, not what a learner wants to repeat.
  'extremis(m|t|ts)', 'zionis(m|t|ts)', 'mosques?', 'jihad(ists?)?', 'militants?', 'regimes?', 'dictator(s|ship)?', 'nazis?',
  'occup(ation|ied|ying) (forces|territor(y|ies)|army)', 'annex(ed|ation)', 'invad(e|ed|es|ing)', 'invasion', 'sovereignty',
  'protest(s|ers|ed|ing)?', 'riots?', 'coup', 'rebels?', 'rebellion', 'separatis(m|t|ts)', 'propaganda', 'communis(m|t|ts)',
  'fascis(m|t|ts)', 'religio(n|ns|us)', 'islam(ic|ist|ists)?', 'muslims?', 'christians?', 'christianity', 'jews', 'jewish',
  'judaism', 'hindus?', 'buddhis(m|t|ts)', 'israel(i|is)?', 'palestin(e|ian|ians)', 'western sahara', 'politic(s|al|ian|ians)',
  'parliament', 'elections?', 'senators?', 'presidential', 'refugees?', 'immigrants?', 'colonial(ism)?', 'empire',
  'international community', 'not recognized by',
];
const EN_RE = new RegExp(`(?<![a-z'])(${EN_NEGATIVE.join('|')})(?![a-z])`, 'gi');

// Vietnamese words in the translation that mark a negative sentence even when the English hides it in an idiom.
const VI_NEGATIVE = [
  'chết', 'giết', 'tự tử', 'tự sát', 'sát hại', 'xác chết', 'đám tang', 'ngôi mộ', 'nấm mồ', 'nghĩa trang', 'quan tài', 'máu',
  'súng', 'bắn chết', 'bị bắn', 'đâm chém', 'chiến tranh', 'bom', 'vũ khí', 'bạo lực', 'hiếp', 'tra tấn', 'khủng bố', 'thảm sát',
  'căm ghét', 'căm thù', 'thù hận', 'kẻ thù', 'trả thù', 'ung thư', 'bệnh tật', 'dịch bệnh', 'đau đớn', 'bị thương',
  'tai nạn', 'thảm họa', 'thảm kịch', 'bi kịch', 'nạn đói', 'chết đói', 'đầu độc', 'thuốc độc',
  'buồn bã', 'đau khổ', 'khổ sở', 'trầm cảm', 'cô đơn', 'tuyệt vọng', 'vô vọng', 'vô nghĩa', 'vô dụng', 'khóc', 'nước mắt',
  'ác mộng', 'tội phạm', 'nhà tù', 'ngồi tù', 'bị bắt giữ', 'bị bắt giam', 'ăn trộm', 'ăn cắp', 'kẻ trộm', 'cướp', 'bắt cóc', 'ma túy',
  'say rượu', 'cờ bạc', 'phản bội', 'ly hôn', 'ngu ngốc', 'đồ ngốc', 'xấu xí', 'ghê tởm', 'câm miệng', 'im mồm',
  'tệ nhất', 'kinh khủng', 'tàn ác', 'độc ác', 'ngược đãi', 'nạn nhân', 'nô lệ', 'nghèo đói', 'vô gia cư', 'thất nghiệp',
  'phá sản', 'địa ngục', 'chết tiệt', 'ốm đau', 'bị ốm',
  'cực đoan', 'chính trị', 'tôn giáo', 'hồi giáo', 'thánh đường', 'do thái', 'chủ quyền', 'xâm lược', 'chiếm đóng', 'biểu tình',
  'bạo loạn', 'đảo chính', 'phiến quân', 'độc tài', 'phát xít', 'tuyên truyền', 'bầu cử', 'tị nạn', 'cộng đồng quốc tế',
  'phân biệt đối xử', 'phân biệt chủng tộc', 'bắt nạt', 'trừng phạt', 'đe dọa', 'tức giận', 'giận dữ', 'đánh nhau', 'ghen tị', 'xấu hổ', 'hối lộ',
];
const VI_RE = new RegExp(`(?<![\\p{L}])(${VI_NEGATIVE.join('|')})(?![\\p{L}])`, 'giu');

// Words that make a sentence feel warm; used only to rank, never to drop a sentence.
const EN_POSITIVE = new RegExp(`(?<![a-z'])(${[
  'happ(y|ily|iness|ier)', 'glad', 'joy(ful)?', 'love[ds]?', 'loving', 'like[sd]?', 'enjoy(s|ed|ing)?', 'fun', 'smil(e|es|ed|ing)',
  'laugh(s|ed|ing)?', 'friends?', 'friendly', 'kind(ness)?', 'help(s|ed|ful|ing)?', 'thank(s|ful)?', 'grateful',
  'beautiful', 'wonderful', 'great', 'good', 'nice', 'best', 'better', 'success(ful)?', 'succeed(ed)?', 'win(s|ning)?', 'won',
  'proud', 'hope(ful)?', 'dream(s)?', 'learn(s|ed|ing)?', 'stud(y|ies|ied|ying)', 'improv(e|ed|es|ing)', 'achiev(e|ed|ement)',
  'excit(ed|ing)', 'delicious', 'healthy', 'peace(ful)?', 'calm', 'relax(ed|ing)?', 'together', 'family', 'celebrat(e|ed|ion)',
  'congratulations', 'welcome', 'gift', 'brav(e|ery)', 'confident', 'creative', 'interesting', 'easy', 'bright',
].join('|')})(?![a-z])`, 'gi');

// One regex per word family, so a learned word allows its whole family ("die" allows "died", "dying" is separate).
const EN_FAMILIES = EN_NEGATIVE.map(x => new RegExp(`^(${x})$`, 'i'));

/** The families (by index) that the words or phrase of `allow` belong to. */
function allowedFamilies(allow: string): Set<number> {
  const out = new Set<number>();
  const words = allow.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  // Single words and two-word runs (for entries like "shut up").
  const parts = [...words, ...words.slice(1).map((w, i) => `${words[i]} ${w}`)];
  EN_FAMILIES.forEach((re, i) => { if (parts.some(p => re.test(p))) out.add(i); });
  return out;
}

/** The negative words found in a sentence (English, then Vietnamese), leaving out those that belong to `allow`. */
export function negativeWords(en: string, vi = '', allow = ''): string[] {
  const ok = allowedFamilies(allow);
  const isAllowed = (m: string) => [...ok].some(i => EN_FAMILIES[i].test(m));
  const out: string[] = [];
  for (const m of (en ?? '').matchAll(EN_RE)) if (!isAllowed(m[0])) out.push(m[0].toLowerCase());
  // A learned word that is itself negative shows up in the translation too: the Vietnamese check is skipped then.
  if (!ok.size) for (const m of (vi ?? '').matchAll(VI_RE)) out.push(m[0].toLowerCase());
  return [...new Set(out)];
}

/** True when the sentence is negative or pessimistic (see the word lists above). */
export function isNegative(en: string, vi = '', allow = ''): boolean {
  return negativeWords(en, vi, allow).length > 0;
}

export const isNegativeExample = (e: Example, allow = '') => isNegative(e.en, e.vi ?? '', allow);

/** Keeps the sentences that are not negative. */
export function positiveOnly<T extends Example>(list: T[], allow = ''): T[] {
  return list.filter(e => !isNegativeExample(e, allow));
}

/** How warm a sentence feels: the number of positive words in it (0 for a neutral one). */
export function positivity(en: string): number {
  return [...(en ?? '').matchAll(EN_POSITIVE)].length;
}

/** The word's example sentences that are fine to show or practise (its own term does not count against them). */
export function warmExamples(word: { term: string; examples?: Example[] }): Example[] {
  return positiveOnly(word.examples ?? [], word.term);
}
