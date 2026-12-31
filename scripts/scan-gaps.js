// List untranslated English strings and dead dictionary entries for one upstream release.
//
//   node scripts/scan-gaps.js <version> [--src <official.exe>] [--out <report.txt>]
//
// Scans every JS module of the official executable. A "gap" is a sentence-like literal (has a
// space, 6-200 characters, no interpolation, not an identifier/number/URL/path) that no
// dictionary entry matches. A "dead" entry is a dictionary entry that matches nothing.
// Most gaps are prompt text or log messages that must stay English (docs/dictionary.md);
// the list is a starting point for review, not a to-do list.
'use strict';
const fs = require('fs');
const path = require('path');
const { compileDictionary, translate } = require('../lib/translate.js');
const { loadDict } = require('../lib/dict.js');
const { loadModules, moduleName, moduleSource } = require('../lib/bundle.js');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };
const version = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
if (!version) { console.error('usage: node scripts/scan-gaps.js <version> [--src <official.exe>] [--out <report.txt>]'); process.exit(2); }
const tag = version.replace(/\./g, '');
const root = path.join(__dirname, '..');
const SRC = opt('src') || path.join(root, 'work', `omp-dl-${tag}.exe`);
const OUT = opt('out') || path.join(root, 'work', `gaps-${version}.txt`);
if (!fs.existsSync(SRC)) { console.error(`official executable not found: ${SRC}`); process.exit(2); }

const dict = loadDict();
const compiled = compileDictionary(dict);
const patch = path.join(root, 'patches', `${version}.js`);
const displayOnly = fs.existsSync(patch) && require(patch).displayOnly;
const isNonUi = (s) => s.length < 6 || s.length > 200 || !/\s/.test(s) || /[\r\n]/.test(s) || s.includes('${') ||
  /^[A-Za-z_$][\w$]*$/.test(s) || /^[+-]?\d[\d,_]*(?:\.\d+)?%?$/.test(s) || /^[a-z][a-z0-9+.-]*:\/\/\S*$/i.test(s) || /^[A-Za-z]:[\\/]/.test(s);

const { mods } = loadModules(fs.readFileSync(SRC));
const gaps = new Map();
const used = new Set();
let total = 0;
const onHit = e => { total++; used.add(e); };
for (const m of mods) {
  const name = moduleName(m);
  if (!name.endsWith('.js')) continue;
  const src = moduleSource(m);
  translate(src, compiled, { displayOnly, onHit, onMiss(lit) {
    total++;
    const text = lit.content;
    const isLabel = /^[A-Z][A-Za-z-]+$/.test(text) && /\b(?:label|title|head|placeholder|text):\s*$/.test(src.slice(Math.max(0, lit.start - 32), lit.start));
    if (!isLabel && isNonUi(text)) return;
    const source = lit.source || name;
    gaps.set(source + '\0' + text, [text, source]);
  } });
}
const dead = dict.filter(e => !used.has(e));

const lines = [`# omp ${version}: ${total} candidates, ${gaps.size} untranslated by source, ${dead.length} dead entries`, '', '## Untranslated'];
for (const [s, mod] of [...gaps.values()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))) lines.push(`${mod}\t${JSON.stringify(s)}`);
lines.push('', '## Dead entries');
for (const e of dead) lines.push(`[${e.mode}] ${JSON.stringify(e.from)}`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`${total} candidates, ${gaps.size} untranslated by source, ${dead.length} dead entries -> ${path.relative(process.cwd(), OUT)}`);
