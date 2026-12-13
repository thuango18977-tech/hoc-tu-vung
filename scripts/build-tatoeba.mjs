/**
 * Builds public/data/tatoeba-en-vi.json: English sentences from Tatoeba with a Vietnamese translation written by a person.
 * Input (decompressed Tatoeba per-language exports, https://downloads.tatoeba.org/exports/per_language/):
 *   node scripts/build-tatoeba.mjs eng_sentences.tsv vie_sentences.tsv vie-eng_links.tsv
 * Sentences: "id<TAB>lang<TAB>text". Links: "vie_id<TAB>eng_id".
 * Output: { source, licence, built, pairs: [[engId, en, vi], …] }, one Vietnamese translation per English sentence,
 * at most 25 words, sorted by English id. Licence of the sentences: CC BY 2.0 FR (Tatoeba, https://tatoeba.org).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const [engFile, vieFile, linkFile, out = 'public/data/tatoeba-en-vi.json'] = process.argv.slice(2);
if (!linkFile) { console.error('usage: build-tatoeba.mjs eng.tsv vie.tsv vie-eng_links.tsv [out.json]'); process.exit(1); }

const rows = file => readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));

const links = rows(linkFile).map(([v, e]) => [Number(e), Number(v)]); // stored as [eng, vie]
const wantEn = new Set(links.map(l => l[0]));
const vi = new Map(rows(vieFile).map(([id, , text]) => [Number(id), text?.trim()]));
const en = new Map();
for (const line of readFileSync(engFile, 'utf8').split('\n')) {
  const tab = line.indexOf('\t');
  if (tab < 0) continue;
  const id = Number(line.slice(0, tab));
  if (!wantEn.has(id)) continue;
  en.set(id, line.slice(line.indexOf('\t', tab + 1) + 1).trim());
}

const best = new Map();
for (const [e, v] of links) {
  const a = en.get(e), b = vi.get(v);
  if (!a || !b || a.split(/\s+/).length > 25) continue;
  const cur = best.get(e);
  // Several translations: keep the shorter one (usually the plainest).
  if (!cur || b.length < cur.length) best.set(e, b);
}
const seen = new Set();
const pairs = [];
for (const id of [...best.keys()].sort((x, y) => x - y)) {
  const a = en.get(id), key = a.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  pairs.push([id, a, best.get(id)]);
}
mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
writeFileSync(out, JSON.stringify({
  source: 'Tatoeba (https://tatoeba.org)', licence: 'CC BY 2.0 FR', built: new Date().toISOString().slice(0, 10), pairs,
}));
console.log(`${pairs.length} pairs (${links.length} links, ${vi.size} Vietnamese sentences) → ${out}`);
