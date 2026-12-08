import { describe, it, expect } from 'vitest';
import { hasMeaning, lookup, mergeSenses, normIpa, parseEnWiktionary, parseFreeDict, parseViWiktionary, rankProns, stripWiki, toggleMeaning } from '../src/lib/dictionary';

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
    expect(r.senses).toEqual([{ pos: 'noun', vi: ['hiệu quả', 'năng suất', 'hiệu suất'], en: [] }]);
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
