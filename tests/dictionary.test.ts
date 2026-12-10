import { describe, it, expect } from 'vitest';
import { dictLinks, hasMeaning, lookup, mergeSenses, rankByAgreement, normIpa, parseEnWiktionary, parseFreeDict, parseViWiktionary, rankProns, stripWiki, toggleMeaning } from '../src/lib/dictionary';

const VI = `{{-eng-}}
{{-pron-}}
* {{IPA|/ɪ.ˈfɪ.ʃən.si/}}
{{-noun-}}
'''efficiency''' {{IPA|/ɪ.ˈfɪ.ʃən.si/}}
# Hiệu lực, hiệu quả.
# Năng lực, khả năng.
#: ''the '''efficiency''' of the engine''
# {{term|vật lý}} [[hiệu suất|Hiệu suất]].
{{-ref-}}
{{R:FVDP}}
{{-fra-}}
{{-noun-}}
# Không phải tiếng Anh.`;

const VI_NEW = `== Tiếng Anh ==
=== Cách phát âm ===
* {{IPA|en|/ˈlɑd/}}
=== Danh từ ===
# Vật nặng, gánh nặng.
=== Động từ ===
# Chất, chở.
== Tiếng Pháp ==
=== Danh từ ===
# không lấy`;

const EN = `==English==
===Pronunciation===
* {{a|en|UK}} {{IPA|en|/ɪˈfɪʃ.ən.si/}}
* {{a|en|US}} {{IPA|en|/ɪˈfɪʃ.ən.si/|/əˈfɪʃ.ən.si/}}
===Noun===
# The extent to which time is well used.
====Translations====
{{trans-top|extent to which time is well used}}
* Spanish: {{t+|es|eficiencia|f}}
* Vietnamese: {{t+|vi|hiệu quả}}, {{t|vi|năng suất}}
{{trans-bottom}}
{{trans-top|ratio of output to input}}
* Vietnamese: {{t+|vi|hiệu suất}}, {{t|vi|hiệu quả}}
{{trans-bottom}}
==French==
===Noun===
* Vietnamese: {{t|vi|sai}}`;

const FREE = [{
  word: 'efficiency', phonetic: '/ɪˈfɪʃənsi/',
  phonetics: [{ text: '/ɪˈfɪʃənsi/', audio: '' }, { text: '/əˈfɪʃənsi/', audio: 'https://x/efficiency-us.mp3' }],
  meanings: [{ partOfSpeech: 'noun', definitions: [
    { definition: 'The extent to which time is well used.', example: 'the efficiency of the new engine' },
    { definition: 'Ratio of output to input.' }] }],
}];

describe('dictionary parsers', () => {
  it('normIpa and stripWiki', () => {
    expect(normIpa('ɪˈfɪʃənsi')).toBe('/ɪˈfɪʃənsi/');
    expect(normIpa('[ɪˈfɪʃ]')).toBe('/ɪˈfɪʃ/');
    expect(stripWiki("{{term|vật lý}} [[hiệu suất|Hiệu suất]].")).toBe('(vật lý) Hiệu suất.');
    expect(stripWiki("'''Bold''' {{IPA|/x/}} text<ref>note</ref>")).toBe('Bold text');
  });
  it('parseViWiktionary reads the English section only, split into short meanings', () => {
    const r = parseViWiktionary(VI);
    expect(r.ipa).toEqual(['/ɪ.ˈfɪ.ʃən.si/']);
    expect(r.senses).toEqual([{ pos: 'noun', vi: ['hiệu lực', 'hiệu quả', 'năng lực', 'khả năng', '(vật lý) hiệu suất'], en: [] }]);
  });
  it('parseViWiktionary handles == Tiếng Anh == headings', () => {
    const r = parseViWiktionary(VI_NEW);
    expect(r.ipa).toEqual(['/ˈlɑd/']);
    expect(r.senses).toEqual([{ pos: 'noun', vi: ['vật nặng', 'gánh nặng'], en: [] }, { pos: 'verb', vi: ['chất', 'chở'], en: [] }]);
  });
  it('parseEnWiktionary reads Vietnamese translations and IPA with accents', () => {
    const r = parseEnWiktionary(EN);
    expect(r.senses).toEqual([{ pos: 'noun', vi: ['hiệu quả', 'năng suất', 'hiệu suất'], en: [], hints: {
      'hiệu quả': 'extent to which time is well used', 'năng suất': 'extent to which time is well used', 'hiệu suất': 'ratio of output to input' } }]);
    expect(r.ipa).toEqual([{ ipa: '/ɪˈfɪʃ.ən.si/', accent: 'UK' }, { ipa: '/əˈfɪʃ.ən.si/', accent: 'US' }]);
  });
  it('parseFreeDict reads IPA with accent/audio, definitions and examples', () => {
    const r = parseFreeDict(FREE);
    expect(r.prons).toEqual([{ ipa: '/ɪˈfɪʃənsi/', accent: '', audio: undefined }, { ipa: '/əˈfɪʃənsi/', accent: 'US', audio: 'https://x/efficiency-us.mp3' }]);
    expect(r.senses[0].en).toHaveLength(2);
    expect(r.examples).toEqual(['the efficiency of the new engine']);
    expect(parseFreeDict({ title: 'No Definitions Found' }).senses).toEqual([]);
  });
  it('mergeSenses and rankProns', () => {
    expect(mergeSenses([{ pos: 'noun', vi: ['hiệu quả'], en: [] }], [{ pos: 'noun', vi: ['Hiệu quả', 'năng suất'], en: ['x'] }, { pos: 'verb', vi: [], en: ['y'] }]))
      .toEqual([{ pos: 'noun', vi: ['hiệu quả', 'năng suất'], en: ['x'] }, { pos: 'verb', vi: [], en: ['y'] }]);
    expect(rankProns([{ ipa: '/a/', accent: '' }, { ipa: '/b/', accent: 'UK' }, { ipa: '/c/', accent: 'US' }, { ipa: '/c/', accent: '' }]).map(x => x.ipa))
      .toEqual(['/c/', '/b/', '/a/']);
  });
  it('toggleMeaning adds and removes', () => {
    expect(toggleMeaning('', 'hiệu quả')).toBe('hiệu quả');
    expect(toggleMeaning('hiệu quả', 'năng suất')).toBe('hiệu quả; năng suất');
    expect(toggleMeaning('hiệu quả; năng suất', 'Hiệu quả')).toBe('năng suất');
    expect(hasMeaning('a; b', 'b')).toBe(true);
  });
});

describe('lookup', () => {
  const res = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body }) as Response;
  it('combines all sources and tolerates a failing one', async () => {
    const f = (async (u: string) => {
      if (u.includes('dictionaryapi')) return res(FREE);
      if (u.includes('vi.wiktionary')) return res({ parse: { wikitext: VI } });
      if (u.includes('en.wiktionary')) return res({}, false, 500);
      if (u.includes('tatoeba')) return res({ data: [
        { text: 'Efficiency is key.', translations: [[{ lang: 'vie', text: 'Hiệu quả là then chốt.' }]] },
        { text: 'He improved efficiencyXYZ.', translations: [] },
      ] });
      throw new Error(u);
    }) as typeof fetch;
    const r = await lookup('efficiency', f);
    expect(r.prons[0]).toMatchObject({ accent: 'US' });
    expect(r.senses[0].pos).toBe('noun');
    expect(r.senses[0].vi[0]).toBe('hiệu lực');
    expect(r.senses[0].en).toHaveLength(2);
    expect(r.examples).toEqual([
      { en: 'Efficiency is key.', vi: 'Hiệu quả là then chốt.' },
      { en: 'The efficiency of the new engine', vi: '' },
    ]);
  });
  it('throws when every source fails (offline)', async () => {
    const f = (async () => { throw new Error('net'); }) as typeof fetch;
    await expect(lookup('x', f)).rejects.toThrow('offline');
  });
});

describe('en.wiktionary edge cases', () => {
  it('handles links inside translations and skips Han characters', () => {
    const r = parseEnWiktionary('==English==\n===Verb===\n* Vietnamese: {{t|vi|[[yêu]] [[thương]]}}, {{t|vi|愛}}, {{t+|vi|yêu|tr=x}}');
    expect(r.senses).toEqual([{ pos: 'verb', vi: ['yêu thương', 'yêu'], en: [] }]);
  });
});

describe('vi.wiktionary layouts seen on the live site', () => {
  it('reads the old layout with {{IPA-old}}, {{-tr-verb-}}, labels and bilingual examples', () => {
    const r = parseViWiktionary(`{{-eng-}}
{{-pron-}}
* [[Wiktionary:IPA|IPA]]: {{IPA-old|/ˈstrɛs/}}
{{-noun-}}
'''stress'''  {{IPA-old|/ˈstrɛs/}}
# Sự [[căng thẳng]].
#: ''to lay '''stress''' on something'' —  nhấn mạnh một điều gì
# {{term|Kỹ thuật}} Ứng [[suất]].
{{-expr-}}
* '''times of stress''': [[lúc]] [[khẩn trương]].
{{-tr-verb-}}
'''stress''' ''ngoại động từ''
# [[nhấn mạnh|Nhấn mạnh]] (một âm, một điểm... ).
{{-ref-}}
{{R:FVDP}}
{{-fra-}}
{{-noun-}}
# không lấy`);
    expect(r.ipa).toEqual(['/ˈstrɛs/']);
    expect(r.senses).toEqual([
      { pos: 'noun', vi: ['sự căng thẳng', '(Kỹ thuật) ứng suất'], en: [] },
      { pos: 'verb', vi: ['nhấn mạnh (một âm, một điểm... )'], en: [] },
    ]);
    expect(r.examples).toEqual([{ en: 'To lay stress on something', vi: 'Nhấn mạnh một điều gì' }]);
  });
  it('reads the new layout with {{langname}}, {{section}}, {{IPA4}} and {{ux}}', () => {
    const r = parseViWiktionary(`{{also|Issue}}
=={{langname|en}}==
==={{section|pron}}===
** {{IPA4|en|/ˈɪʃuː/|a=yod-coalescence}}, {{enPR|ĭsho͞o}}
==={{section|n}}===
{{en-noun}}
# Sự [[phát]] [[ra]]; sự [[phát hành]]; sự đưa [[ra]].
#: {{ux|en|The latest '''issue''' of a weekly.|Số mới nhất của một tờ báo hàng tuần.}}
# [[vấn đề|Vấn đề]] đang tranh cãi, đang kiện cáo; [[vấn đề]] [[chín muồi]] có thể quyết định.
==={{section|v}}===
# Phát hành, đưa ra.
=={{langname|fr}}==
==={{section|n}}===
# không lấy`);
    expect(r.ipa).toEqual(['/ˈɪʃuː/']);
    expect(r.senses).toEqual([
      { pos: 'noun', vi: ['sự phát ra', 'sự phát hành', 'sự đưa ra', 'vấn đề đang tranh cãi, đang kiện cáo', 'vấn đề chín muồi có thể quyết định'], en: [] },
      { pos: 'verb', vi: ['phát hành', 'đưa ra'], en: [] },
    ]);
    expect(r.examples).toEqual([{ en: 'The latest issue of a weekly.', vi: 'Số mới nhất của một tờ báo hàng tuần.' }]);
  });
  it('en.wiktionary translations carry the English sense they belong to', () => {
    const r = parseEnWiktionary(`==English==
===Noun===
====Translations====
{{trans-top-see|(physics) internal force across a boundary per area|tension}}
* Vietnamese: {{t+|vi|áp lực}} ({{t|vi|壓力}})
{{trans-top|emotional pressure}}
* Vietnamese: {{t+|vi|áp lực}}, {{t+|vi|căng thẳng}}
{{trans-bottom}}`);
    expect(r.senses).toEqual([{ pos: 'noun', vi: ['áp lực', 'căng thẳng'], en: [],
      hints: { 'áp lực': '(physics) internal force across a boundary per area', 'căng thẳng': 'emotional pressure' } }]);
    expect(mergeSenses([{ pos: 'noun', vi: ['Căng thẳng'], en: [] }], r.senses)[0].hints).toEqual({
      'áp lực': '(physics) internal force across a boundary per area', 'Căng thẳng': 'emotional pressure' });
  });
  it('dictLinks opens Cambridge and Oxford searches', () => {
    const l = dictLinks(' Give Up ');
    expect(l.map(x => x.label)).toEqual(['Cambridge Anh–Việt', 'Cambridge Anh–Anh', 'Oxford Learner’s']);
    expect(l[0].url).toBe('https://dictionary.cambridge.org/search/direct/?datasetsearch=english-vietnamese&q=give+up');
    expect(dictLinks('  ')).toEqual([]);
  });
});

describe('rankByAgreement', () => {
  it('puts meanings both dictionaries give first, shorter form first', () => {
    const vi = [{ pos: 'noun', vi: ['sự phát ra', 'số báo (in ra)', 'vấn đề đang tranh cãi, đang kiện cáo'], en: [] }];
    const en = [{ pos: 'noun', vi: ['vấn đề', 'số', 'kỳ'], en: [] }];
    const [r] = rankByAgreement(mergeSenses(vi, en), vi, en);
    expect(r.agreed).toEqual(['vấn đề', 'vấn đề đang tranh cãi, đang kiện cáo']);
    expect(r.vi.slice(0, 2)).toEqual(['vấn đề', 'vấn đề đang tranh cãi, đang kiện cáo']);
    expect(r.vi).toHaveLength(6);
  });
  it('leaves senses without agreement alone', () => {
    const vi = [{ pos: 'verb', vi: ['cầm', 'nắm'], en: [] }];
    expect(rankByAgreement(vi, vi, [])).toEqual(vi);
  });
});
