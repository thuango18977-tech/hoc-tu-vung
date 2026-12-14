/**
 * Dictionary lookup (IPA, Vietnamese meanings, context sentences) from free, keyless, CORS-enabled sources:
 * - Free Dictionary API (dictionaryapi.dev, Wiktionary data): IPA (US/UK), parts of speech, English definitions, examples.
 * - Vietnamese Wiktionary (vi.wiktionary.org): Vietnamese definitions of English words (from the Free Vietnamese Dictionary Project).
 * - English Wiktionary (en.wiktionary.org): Vietnamese translations grouped by sense, and IPA as a fallback.
 * - Tatoeba (via suggest.ts): real sentences, with Vietnamese translations when they exist.
 */
import { cachedFetch } from './httpcache';
import type { Example } from './types';
import { fetchSentencesOnline } from './suggest';
import { findSentences } from './corpus';
import { positiveOnly } from './tone';

type Fetch = typeof fetch;

export interface Pron { ipa: string; accent: string; audio?: string }
/** `hints` maps a Vietnamese meaning to the English sense it translates (from en.wiktionary), so the right sense can be picked. */
/** `agreed` lists the meanings that both Vietnamese and English Wiktionary give: the most trustworthy ones, shown first. */
export interface Sense { pos: string; vi: string[]; en: string[]; hints?: Record<string, string>; agreed?: string[] }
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
  n: 'noun', v: 'verb', 'tr verb': 'verb', 'per pronoun': 'pron', 'refl pronoun': 'pron', 'det': 'det', 'article': 'det',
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
  const out: string[] = [];
  for (const part of body.replace(/\.+$/, '').split(/\s*;\s*/)) {
    // A comma separates alternatives ("hiệu lực, hiệu quả") only when every piece is short; otherwise it is one phrase
    // ("vấn đề đang tranh cãi, đang kiện cáo") and splitting it would make half-meanings.
    const pieces = part.split(/\s*,\s*/).filter(Boolean);
    const short = pieces.length > 1 && pieces.every(x => x.split(/\s+/).length <= 3) && !/\(/.test(part);
    for (const x of short ? pieces : [part]) if (x.trim()) out.push(x.trim());
  }
  return out.filter(x => x.length <= 80 && !/^[\s.…-]*$/.test(x)).map(x => prefix + x.charAt(0).toLowerCase() + x.slice(1));
}

/** Collects /…/ transcriptions from IPA templates in a line: {{IPA|/x/}}, {{IPA|en|/x/}}, {{IPA-old|/x/}}, {{IPA4|en|/x/|a=…}}. */
function ipaIn(line: string): string[] {
  const out: string[] = [];
  for (const m of line.matchAll(/\{\{IPA[\w-]*\|([^}]+)\}\}/g)) {
    for (const p of m[1].split('|')) if (/^\//.test(p.trim()) && !out.includes(normIpa(p))) out.push(normIpa(p));
  }
  return out;
}

/** Reads a bilingual example under a definition: "#: ''to lay '''stress''' on it'' — nhấn mạnh…" or "#: {{ux|en|…|…}}". */
function viExample(line: string): Example | null {
  const ux = line.match(/^#+[:*]\s*\{\{(?:ux|uxi|usex)\|[a-z]{2,3}\|([^|}]+)\|(?:t=|translation=)?([^|}]+)/);
  const plain = line.match(/^#+[:*]\s*(''.+?'')\s*[—–:-]+\s*(.+)$/);
  const m = ux ?? plain;
  if (!m) return null;
  const en = stripWiki(m[1]).replace(/^['\s]+|['\s]+$/g, '');
  const vi = stripWiki(m[2]);
  if (!en || !vi || en.split(/\s+/).length < 2) return null; // a bare word is not a useful example
  return { en: en.charAt(0).toUpperCase() + en.slice(1), vi: vi.charAt(0).toUpperCase() + vi.slice(1) };
}

/**
 * Parses an entry of vi.wiktionary.org: the English section's IPA, Vietnamese definitions grouped by part of speech,
 * and the bilingual examples under them. Handles the old layout ({{-eng-}}, {{-noun-}}, {{-tr-verb-}}) and the
 * new one (=={{langname|en}}==, ==={{section|n}}===, == Tiếng Anh ==, === Danh từ ===).
 */
export function parseViWiktionary(wikitext: string): { ipa: string[]; senses: Sense[]; examples: Example[] } {
  const lines = wikitext.split('\n');
  let inEn = false, pos = '';
  const ipa: string[] = [];
  const examples: Example[] = [];
  const senses = new Map<string, string[]>();
  for (const raw of lines) {
    const line = raw.trim();
    const lang = line.match(/^\{\{-([a-z]{2,3})-\}\}$/) ?? line.match(/^==\s*\{\{(?:-|langname\|)?([a-z]{2,3})-?\}\}\s*==$/);
    const langName = line.match(/^==\s*([^={}]+?)\s*==$/);
    if (lang) { inEn = lang[1] === 'eng' || lang[1] === 'en'; pos = ''; continue; }
    if (langName) { inEn = /tiếng anh/i.test(langName[1]); pos = ''; continue; }
    if (!inEn) continue;
    const posTpl = line.match(/^\{\{-([a-z-]+)-\}\}$/) ?? line.match(/^={3,}\s*\{\{section\|([a-z -]+)\}\}\s*={3,}$/);
    const posHead = line.match(/^={3,}\s*([^={}]+?)\s*={3,}$/);
    if (posTpl || posHead) {
      const key = (posTpl?.[1] ?? posHead![1]).toLowerCase().replace(/-/g, ' ');
      // "pron" is the pronunciation section, not "pronoun"; other unknown headers end the current part of speech.
      pos = posTpl && key === 'pron' ? '' : POS_VI[key] ?? '';
      continue;
    }
    for (const p of ipaIn(line)) if (!ipa.includes(p)) ipa.push(p);
    if (!pos) continue;
    if (/^#+[:*]/.test(line)) {
      const ex = viExample(line);
      if (ex && !examples.some(x => x.en.toLowerCase() === ex.en.toLowerCase())) examples.push(ex);
    } else if (/^#/.test(line)) {
      const def = stripWiki(line.replace(/^#+\s*/, ''));
      if (!def) continue;
      const list = senses.get(pos) ?? [];
      for (const v of splitVi(def)) if (!list.includes(v)) list.push(v);
      senses.set(pos, list);
    }
  }
  return { ipa, senses: [...senses.entries()].map(([p, vi]) => ({ pos: p, vi, en: [] })), examples };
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
  const hints = new Map<string, Record<string, string>>();
  let pos = '', gloss = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const head = line.match(/^={3,}\s*([^=]+?)\s*={3,}$/);
    if (head) { const p = POS_EN[head[1].toLowerCase()]; if (p) pos = p; gloss = ''; continue; }
    const top = line.match(/^\{\{(?:trans-top(?:-see)?|checktrans-top)\|([^|}]*)/);
    if (top) { gloss = stripWiki(top[1]); continue; }
    if (/^\{\{trans-bottom/.test(line)) { gloss = ''; continue; }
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
        if (!w || !/[a-zà-ỹđ]/i.test(w)) continue; // skip chữ Nôm / Han forms
        if (!list.includes(w)) list.push(w);
        const h = hints.get(pos) ?? {};
        if (gloss && !h[w]) { h[w] = gloss; hints.set(pos, h); }
      }
      if (list.length) senses.set(pos, list);
    }
  }
  return {
    ipa,
    senses: [...senses.entries()].map(([p, v]) => hints.has(p) ? { pos: p, vi: v, en: [], hints: hints.get(p) } : { pos: p, vi: v, en: [] }),
  };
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
    for (const [v, h] of Object.entries(s.hints ?? {})) {
      const key = cur.vi.find(x => x.toLowerCase() === v.toLowerCase()) ?? v;
      if (!cur.hints?.[key]) cur.hints = { ...cur.hints, [key]: h };
    }
    for (const v of s.en) if (!cur.en.includes(v)) cur.en.push(v);
  }
  return out;
}

const bare = (m: string) => m.replace(/^\([^)]*\)\s*/, '').toLowerCase().trim();

/**
 * Moves the meanings that two independent dictionaries agree on to the front of each part of speech and marks them.
 * A short translation ("vấn đề") agrees with a longer definition that starts with it ("vấn đề đang tranh cãi…").
 */
export function rankByAgreement(senses: Sense[], a: Sense[], b: Sense[]): Sense[] {
  return senses.map(s => {
    const xs = a.find(x => x.pos === s.pos)?.vi ?? [], ys = b.find(x => x.pos === s.pos)?.vi ?? [];
    // A one-syllable prefix ("số") is too weak a match ("số lượng", "số báo"): those must match exactly.
    const pre = (long: string, short: string) => short.includes(' ') && long.startsWith(short + ' ');
    const match = (x: string, y: string) => { const p = bare(x), q = bare(y); return p === q || pre(p, q) || pre(q, p); };
    const agreed = s.vi.filter(m => (xs.includes(m) && ys.some(y => match(m, y))) || (ys.includes(m) && xs.some(x => match(x, m))));
    if (!agreed.length) return s;
    // Keep the shorter, translation-like form first: "vấn đề" before "vấn đề đang tranh cãi, đang kiện cáo".
    const top = [...agreed].sort((x, y) => (ys.includes(y) ? 1 : 0) - (ys.includes(x) ? 1 : 0) || s.vi.indexOf(x) - s.vi.indexOf(y));
    return { ...s, vi: [...top, ...s.vi.filter(m => !top.includes(m))], agreed: top };
  });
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

/**
 * Looks a word up in all sources at once (answers are cached, see httpcache.ts); any source may fail.
 * The dictionaries usually answer in about a second, the Tatoeba API can take ten: `onPartial` gets the result
 * without the online sentences as soon as the dictionaries and the bundled sentences are in, so the page can show it.
 * Throws only when every source failed and nothing was found in the bundled sentences.
 */
export async function lookup(term: string, f: Fetch = cachedFetch, onPartial?: (r: DictResult) => void): Promise<DictResult> {
  const t = term.trim();
  const empty: DictResult = { prons: [], senses: [], examples: [] };
  if (!t) return empty;
  const q = t.toLowerCase();
  const dicts = Promise.allSettled([
    getJson(f, `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(q)}`).catch(e => {
      if (String(e).includes('404')) return []; throw e;
    }),
    wikitext(f, 'vi.wiktionary.org', q),
    wikitext(f, 'en.wiktionary.org', q),
  ]);
  const online = fetchSentencesOnline(t, f, 8).then(v => ({ ok: true as const, v }), () => ({ ok: false as const, v: [] as Example[] }));
  const [[fd, vi, en], local] = await Promise.all([dicts, findSentences(t, 8)]);
  const free = fd.status === 'fulfilled' ? parseFreeDict(fd.value) : { prons: [], senses: [], examples: [] };
  const viP = vi.status === 'fulfilled' ? parseViWiktionary(vi.value) : { ipa: [], senses: [], examples: [] };
  const enP = en.status === 'fulfilled' ? parseEnWiktionary(en.value) : { ipa: [], senses: [] };
  const prons = rankProns([...free.prons, ...enP.ipa, ...viP.ipa.map(ipa => ({ ipa, accent: '' }))]);
  const senses = rankByAgreement(mergeSenses(viP.senses, enP.senses, free.senses), viP.senses, enP.senses)
    .filter(s => s.vi.length || s.en.length);
  const build = (tat: Example[]): DictResult => {
    const examples: Example[] = [];
    const add = (x: Example) => { if (!examples.some(e => e.en.toLowerCase() === x.en.toLowerCase())) examples.push(x); };
    // Sentences with a person's Vietnamese translation first: bundled, then online, then the dictionaries' own.
    for (const x of local) add(x);
    for (const x of tat) if (x.vi) add(x);
    for (const x of viP.examples) add(x);
    for (const en of free.examples) add({ en: en.charAt(0).toUpperCase() + en.slice(1), vi: '' });
    for (const x of tat) if (!x.vi) add(x);
    // Negative or pessimistic sentences (dictionaries' own included) are not offered.
    return { prons, senses, examples: positiveOnly(examples, t).slice(0, 12) };
  };
  const dictsFailed = [fd, vi, en].every(r => r.status === 'rejected');
  if (onPartial && !(dictsFailed && !local.length)) onPartial(build([]));
  const tat = await online;
  if (dictsFailed && !tat.ok && !local.length) throw new Error('offline');
  return build(tat.v);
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

/**
 * Links that open the term in trusted learner's dictionaries in a new tab. Cambridge and Oxford have no public API
 * and block cross-site requests (and bots, with Cloudflare), so the app cannot read them; it can only open them.
 */
export function dictLinks(term: string): { label: string; title: string; url: string }[] {
  const q = encodeURIComponent(term.trim().toLowerCase()).replace(/%20/g, '+');
  if (!q) return [];
  return [
    { label: 'Cambridge Anh–Việt', title: 'Cambridge English–Vietnamese Dictionary', url: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english-vietnamese&q=${q}` },
    { label: 'Cambridge Anh–Anh', title: 'Cambridge Dictionary: định nghĩa, cấp độ CEFR, phát âm UK/US, ví dụ', url: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english&q=${q}` },
    { label: 'Oxford Learner’s', title: 'Oxford Learner’s Dictionaries', url: `https://www.oxfordlearnersdictionaries.com/search/english/direct/?q=${q}` },
  ];
}
