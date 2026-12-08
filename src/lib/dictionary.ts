/**
 * Dictionary lookup (IPA, Vietnamese meanings, context sentences) from free, keyless, CORS-enabled sources:
 * - Free Dictionary API (dictionaryapi.dev, Wiktionary data): IPA (US/UK), parts of speech, English definitions, examples.
 * - Vietnamese Wiktionary (vi.wiktionary.org): Vietnamese definitions of English words (from the Free Vietnamese Dictionary Project).
 * - English Wiktionary (en.wiktionary.org): Vietnamese translations grouped by sense, and IPA as a fallback.
 * - Tatoeba (via suggest.ts): real sentences, with Vietnamese translations when they exist.
 */
import type { Example } from './types';
import { fetchSentences } from './suggest';

type Fetch = typeof fetch;

export interface Pron { ipa: string; accent: string; audio?: string }
export interface Sense { pos: string; vi: string[]; en: string[] }
export interface DictResult { prons: Pron[]; senses: Sense[]; examples: Example[] }

const POS_EN: Record<string, string> = {
  noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv', preposition: 'prep', conjunction: 'conj',
  pronoun: 'pron', interjection: 'interj', determiner: 'det', phrase: 'phrase', idiom: 'idiom',
  'proper noun': 'noun', 'phrasal verb': 'verb',
};
const POS_VI: Record<string, string> = {
  noun: 'noun', verb: 'verb', adj: 'adj', adv: 'adv', prep: 'prep', conj: 'conj', pron: 'pron', intj: 'interj', 'phrase': 'phrase',
  'danh từ': 'noun', 'động từ': 'verb', 'tính từ': 'adj', 'phó từ': 'adv', 'trạng từ': 'adv', 'giới từ': 'prep',
  'trans verb': 'verb', 'intr verb': 'verb', 'pronoun': 'pron', 'interj': 'interj', 'phrasal verb': 'verb', 'idiom': 'idiom',
  'liên từ': 'conj', 'đại từ': 'pron', 'thán từ': 'interj', 'nội động từ': 'verb', 'ngoại động từ': 'verb',
};

/** Normalises an IPA string to one pair of slashes: "ɪˈfɪʃənsi" → "/ɪˈfɪʃənsi/". */
export function normIpa(s: string): string {
  const t = s.trim().replace(/^[/[]+|[/\]]+$/g, '').trim();
  return t ? `/${t}/` : '';
}

/** Strips wiki markup: templates, links, bold/italic, refs, HTML. Keeps a template's last plain argument for {{term|…}}-style labels. */
export function stripWiki(s: string): string {
  let t = s.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '');
  for (let i = 0; i < 5 && /\{\{[^{}]*\}\}/.test(t); i++) {
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => {
      const parts = inner.split('|').map(x => x.trim()).filter(x => x && !x.includes('='));
      const name = (parts[0] ?? '').toLowerCase();
      if (['term', 'label', 'lb', 'nghĩa', 'chuyên', 'idiomatic'].includes(name)) {
        const label = parts.slice(name === 'lb' || name === 'label' ? 2 : 1).join(', ');
        return label ? `(${label})` : '';
      }
      if (['l', 'm', 'w', 'vi-l', 'link'].includes(name)) return parts[parts.length - 1] ?? '';
      return '';
    });
  }
  t = t.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s([^\]]*)\]/g, '$1')
    .replace(/'{2,}/g, '').replace(/\s+/g, ' ').replace(/\(\s*\)/g, '').trim();
  return t.replace(/^[;:,.\s]+|[;:,\s]+$/g, '').trim();
}

/** Splits a Vietnamese definition line into short meanings: "Hiệu lực, hiệu quả." → ["hiệu lực", "hiệu quả"]. */
function splitVi(def: string): string[] {
  const label = def.match(/^\(([^)]*)\)\s*/);
  const body = label ? def.slice(label[0].length) : def;
  const prefix = label ? `(${label[1]}) ` : '';
  return body.replace(/\.$/, '').split(/[;,]\s*/).map(x => x.trim()).filter(x => x && x.length <= 60)
    .map(x => prefix + x.charAt(0).toLowerCase() + x.slice(1));
}

/** Parses an entry of vi.wiktionary.org: the English section's IPA, and Vietnamese definitions grouped by part of speech. */
export function parseViWiktionary(wikitext: string): { ipa: string[]; senses: Sense[] } {
  const lines = wikitext.split('\n');
  let inEn = false, pos = '';
  const ipa: string[] = [];
  const senses = new Map<string, string[]>();
  for (const raw of lines) {
    const line = raw.trim();
    const lang = line.match(/^\{\{-([a-z]{2,3})-\}\}$/) ?? line.match(/^==\s*\{\{-?([a-z]{2,3})-?\}\}\s*==$/);
    const langName = line.match(/^==\s*([^=]+?)\s*==$/);
    if (lang) { inEn = lang[1] === 'eng' || lang[1] === 'en'; pos = ''; continue; }
    if (langName) { inEn = /tiếng anh/i.test(langName[1]); pos = ''; continue; }
    if (!inEn) continue;
    const posTpl = line.match(/^\{\{-([a-z-]+)-\}\}$/);
    const posHead = line.match(/^={3,}\s*([^=]+?)\s*={3,}$/);
    if (posTpl || posHead) {
      const key = (posTpl?.[1] ?? posHead![1]).toLowerCase().replace(/-/g, ' ');
      // {{-pron-}} is the pronunciation section, not "pronoun"; other unknown headers end the current part of speech.
      pos = posTpl && key === 'pron' ? '' : POS_VI[key] ?? '';
      continue;
    }
    for (const m of line.matchAll(/\{\{IPA(?:\|[a-z]{2,3})?\|([^}]+)\}\}/g)) {
      for (const p of m[1].split('|')) if (/^[/[]/.test(p.trim()) && !ipa.includes(normIpa(p))) ipa.push(normIpa(p));
    }
    if (pos && /^#(?![:*])/.test(line)) {
      const def = stripWiki(line.replace(/^#+\s*/, ''));
      if (!def) continue;
      const list = senses.get(pos) ?? [];
      for (const v of splitVi(def)) if (!list.includes(v)) list.push(v);
      senses.set(pos, list);
    }
  }
  return { ipa, senses: [...senses.entries()].map(([p, vi]) => ({ pos: p, vi, en: [] })) };
}

/** Parses an entry of en.wiktionary.org: the English section's Vietnamese translations by part of speech, and IPA. */
export function parseEnWiktionary(wikitext: string): { ipa: Pron[]; senses: Sense[] } {
  const start = wikitext.search(/^==\s*English\s*==\s*$/m);
  if (start < 0) return { ipa: [], senses: [] };
  const rest = wikitext.slice(start + 1);
  const end = rest.search(/^==[^=].*==\s*$/m);
  const text = end < 0 ? rest : rest.slice(0, end);
  const ipa: Pron[] = [];
  const senses = new Map<string, string[]>();
  let pos = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const head = line.match(/^={3,}\s*([^=]+?)\s*={3,}$/);
    if (head) { const p = POS_EN[head[1].toLowerCase()]; if (p) pos = p; continue; }
    const ipaTpl = line.match(/\{\{IPA\|en\|([^}]+)\}\}/);
    if (ipaTpl) {
      const accent = /\{\{a\|[^}]*\b(US|GA|GenAm)\b/.test(line) ? 'US' : /\{\{a\|[^}]*\b(UK|RP)\b/.test(line) ? 'UK' : '';
      for (const p of ipaTpl[1].split('|')) if (/^\//.test(p.trim()) && !ipa.some(x => x.ipa === normIpa(p))) ipa.push({ ipa: normIpa(p), accent });
    }
    const vi = line.match(/^\*+\s*Vietnamese\s*:(.*)$/);
    if (vi && pos) {
      const list = senses.get(pos) ?? [];
      for (const m of vi[1].matchAll(/\{\{tt?\+?\|vi\|((?:\[\[[^\]]*\]\]|[^|}])+)/g)) {
        const w = stripWiki(m[1]);
        if (w && /[a-zà-ỹđ]/i.test(w) && !list.includes(w)) list.push(w); // skip chữ Nôm / Han forms
      }
      if (list.length) senses.set(pos, list);
    }
  }
  return { ipa, senses: [...senses.entries()].map(([p, v]) => ({ pos: p, vi: v, en: [] })) };
}

/** Parses a Free Dictionary API response: IPA with accent and audio, English definitions and examples by part of speech. */
export function parseFreeDict(json: unknown): { prons: Pron[]; senses: Sense[]; examples: string[] } {
  const prons: Pron[] = [], examples: string[] = [];
  const senses = new Map<string, string[]>();
  for (const e of Array.isArray(json) ? json : []) {
    for (const p of [...(e?.phonetics ?? []), ...(e?.phonetic ? [{ text: e.phonetic }] : [])]) {
      if (!p?.text) continue;
      const ipa = normIpa(p.text);
      const audio: string = p.audio || '';
      const accent = /-us\.mp3$/.test(audio) ? 'US' : /-uk\.mp3$/.test(audio) ? 'UK' : /-au\.mp3$/.test(audio) ? 'AU' : '';
      const cur = prons.find(x => x.ipa === ipa);
      if (!cur) prons.push({ ipa, accent, audio: audio || undefined });
      else if (!cur.audio && audio) Object.assign(cur, { audio, accent: cur.accent || accent });
    }
    for (const m of e?.meanings ?? []) {
      const pos = POS_EN[String(m?.partOfSpeech ?? '').toLowerCase()] ?? String(m?.partOfSpeech ?? '');
      if (!pos) continue;
      const list = senses.get(pos) ?? [];
      for (const d of m?.definitions ?? []) {
        if (d?.definition && !list.includes(d.definition)) list.push(d.definition);
        if (d?.example && !examples.includes(d.example)) examples.push(d.example);
      }
      senses.set(pos, list);
    }
  }
  return { prons, senses: [...senses.entries()].map(([p, en]) => ({ pos: p, vi: [], en })), examples };
}

/** Merges senses from several sources by part of speech, keeping the first source's order. */
export function mergeSenses(...lists: Sense[][]): Sense[] {
  const out: Sense[] = [];
  for (const list of lists) for (const s of list) {
    let cur = out.find(x => x.pos === s.pos);
    if (!cur) { cur = { pos: s.pos, vi: [], en: [] }; out.push(cur); }
    for (const v of s.vi) if (!cur.vi.some(x => x.toLowerCase() === v.toLowerCase())) cur.vi.push(v);
    for (const v of s.en) if (!cur.en.includes(v)) cur.en.push(v);
  }
  return out;
}

/** US first, then UK, then the rest; at most `max`. */
export function rankProns(prons: Pron[], max = 4): Pron[] {
  const order = (p: Pron) => ({ US: 0, UK: 1 } as Record<string, number>)[p.accent] ?? 2;
  const seen = new Set<string>();
  return [...prons].sort((a, b) => order(a) - order(b)).filter(p => p.ipa && !seen.has(p.ipa) && seen.add(p.ipa)).slice(0, max);
}

async function getJson(f: Fetch, url: string): Promise<any> {
  const r = await f(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function wikitext(f: Fetch, host: string, title: string): Promise<string> {
  const url = `https://${host}/w/api.php?action=parse&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*&page=${encodeURIComponent(title)}`;
  const j = await getJson(f, url);
  return typeof j?.parse?.wikitext === 'string' ? j.parse.wikitext : '';
}

/** Looks a word up in all sources at once; any source may fail. Throws only when every source failed. */
export async function lookup(term: string, f: Fetch = fetch): Promise<DictResult> {
  const t = term.trim();
  const empty: DictResult = { prons: [], senses: [], examples: [] };
  if (!t) return empty;
  const q = t.toLowerCase();
  const [fd, vi, en, tat] = await Promise.allSettled([
    getJson(f, `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(q)}`).catch(e => {
      if (String(e).includes('404')) return []; throw e;
    }),
    wikitext(f, 'vi.wiktionary.org', q),
    wikitext(f, 'en.wiktionary.org', q),
    fetchSentences(t, f, 8),
  ]);
  if ([fd, vi, en, tat].every(r => r.status === 'rejected')) throw new Error('offline');
  const free = fd.status === 'fulfilled' ? parseFreeDict(fd.value) : { prons: [], senses: [], examples: [] };
  const viP = vi.status === 'fulfilled' ? parseViWiktionary(vi.value) : { ipa: [], senses: [] };
  const enP = en.status === 'fulfilled' ? parseEnWiktionary(en.value) : { ipa: [], senses: [] };
  const prons = rankProns([...free.prons, ...enP.ipa, ...viP.ipa.map(ipa => ({ ipa, accent: '' }))]);
  const senses = mergeSenses(viP.senses, enP.senses, free.senses).filter(s => s.vi.length || s.en.length);
  const examples: Example[] = [];
  const add = (x: Example) => { if (!examples.some(e => e.en.toLowerCase() === x.en.toLowerCase())) examples.push(x); };
  for (const x of tat.status === 'fulfilled' ? tat.value : []) if (x.vi) add(x);
  for (const en of free.examples) add({ en: en.charAt(0).toUpperCase() + en.slice(1), vi: '' });
  for (const x of tat.status === 'fulfilled' ? tat.value : []) if (!x.vi) add(x);
  return { prons, senses, examples: examples.slice(0, 10) };
}

/** Adds a meaning to the meaning field: "hiệu quả" + "năng suất" → "hiệu quả; năng suất". Removes it if already there. */
export function toggleMeaning(current: string, m: string): string {
  const parts = current.split(/\s*;\s*/).map(x => x.trim()).filter(Boolean);
  const i = parts.findIndex(x => x.toLowerCase() === m.toLowerCase());
  if (i >= 0) parts.splice(i, 1); else parts.push(m);
  return parts.join('; ');
}

export function hasMeaning(current: string, m: string): boolean {
  return current.split(/\s*;\s*/).some(x => x.trim().toLowerCase() === m.toLowerCase());
}
