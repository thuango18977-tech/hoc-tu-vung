// Builds src/data/cefr-words.json from the Open Language Profiles CSVs.
// Usage: node scripts/build-cefr.mjs <dir with the two CSV files>
// Sources: https://github.com/openlanguageprofiles/olp-en-cefrj
//   cefrj-vocabulary-profile-1.5.csv (CEFR-J, A1–B2, © Tono Laboratory, TUFS)
//   octanove-vocabulary-profile-c1c2-1.0.csv (Octanove, C1–C2, CC BY-SA 4.0)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-cefr.mjs <csv dir>'); process.exit(1); }

const LEVEL = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
// One letter per part of speech; must match POS_CODE in src/lib/cefr.ts.
const POS = { noun: 'n', verb: 'v', vern: 'v', adjective: 'j', adverb: 'r', preposition: 'p', conjunction: 'c', determiner: 'd',
  pronoun: 'o', number: 'u', 'modal auxiliary': 'v', 'be-verb': 'v', 'do-verb': 'v', 'have-verb': 'v', interjection: 'i', 'infinitive-to': 'x' };

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { cells.push(cur); cur = ''; } else cur += ch;
    }
    cells.push(cur); rows.push(cells);
  }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const map = new Map(); // key -> Map(posCode -> level)
for (const f of ['cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv']) {
  for (const row of parseCsv(readFileSync(join(dir, f), 'utf8'))) {
    const lv = LEVEL[row.CEFR]; if (!lv) continue;
    const pos = POS[row.pos] ?? 'x';
    for (const variant of row.headword.split('/')) {
      const key = variant.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!key) continue;
      const m = map.get(key) ?? new Map();
      if (!m.has(pos) || m.get(pos) > lv) m.set(pos, lv);
      map.set(key, m);
    }
  }
}
const out = {};
for (const key of [...map.keys()].sort()) out[key] = [...map.get(key)].map(([p, l]) => p + l).join('');
writeFileSync(new URL('../src/data/cefr-words.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${Object.keys(out).length} headwords written`);
