// Build the localized executable for one upstream release.
//
//   node build.js <version> [--src <official.exe>] [--out <localized.exe>]
//
// Defaults: --src work/omp-dl-<version>.exe (see scripts/fetch-upstream.js),
//           --out work/omp-zh-<version>.exe
// Steps: apply patches/<version>.js -> translate every JS module with dict/ -> refuse dictionary
// entries that collide with compared literals -> rebuild the exe -> print its sha256.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { rebuild } = require('./lib/rebuild.js');
const { translate, compileDictionary } = require('./lib/translate.js');
const { loadDict } = require('./lib/dict.js');
const { loadModules, moduleName, moduleSource, asciiEscape, comparedLiterals, argumentLiterals } = require('./lib/bundle.js');
const { scan: scanOverTranslation } = require('./lib/overtranslation.js');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };
const version = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
if (!version) {
  console.error('usage: node build.js <version> [--src <official.exe>] [--out <localized.exe>]');
  process.exit(2);
}
const tag = version.replace(/\./g, '');
const SRC = opt('src') || path.join(__dirname, 'work', `omp-dl-${tag}.exe`);
const OUT = opt('out') || path.join(__dirname, 'work', `omp-zh-${tag}.exe`);
const patchFile = path.join(__dirname, 'patches', `${version}.js`);
if (!fs.existsSync(patchFile)) {
  console.error(`no patch set for ${version}: create patches/${version}.js (see docs/updating.md)`);
  process.exit(2);
}
if (!fs.existsSync(SRC)) {
  console.error(`official executable not found: ${SRC}\nrun: node scripts/fetch-upstream.js ${version}`);
  process.exit(2);
}
const { patches, moduleCount, officialSha256, displayOnly } = require(patchFile);

const buf = fs.readFileSync(SRC);
if (officialSha256 && crypto.createHash('sha256').update(buf).digest('hex') !== officialSha256) {
  console.error(`Official SHA-256 mismatch for ${version}; fetch the release again.`);
  process.exit(1);
}
const { mods } = loadModules(buf);
console.log('Module count:', mods.length);
if (moduleCount && mods.length !== moduleCount) {
  console.error(`module count ${mods.length} != ${moduleCount} expected by patches/${version}.js - wrong source exe?`);
  process.exit(1);
}

const dict = loadDict();
console.log('Dictionary entries:', dict.length);

const newContents = [];
let transCount = 0;
let patchedCount = 0;
const compiled = compileDictionary(dict);
mods.forEach((m, idx) => {
  if (!patches[idx] && !moduleName(m).endsWith('.js')) return;
  let code = moduleSource(m);
  let modified = false;
  if (patches[idx]) {
    code = patches[idx](code);
    patchedCount++;
    modified = true;
  }
  if (moduleName(m).endsWith('.js')) {
    const { code: out, count } = translate(code, compiled, { displayOnly });
    if (count > 0) {
      code = out;
      transCount += count;
      modified = true;
    }
  }
  if (modified) newContents[idx] = Buffer.from(asciiEscape(code), 'latin1');
});
console.log(`Applied ${patchedCount} patches, translated ${transCount} literals.`);

const compared = comparedLiterals(mods);
const offenders = dict.filter((e) => !e.sources && compared.has(e.from)).map((e) => e.from);
if (offenders.length) {
  console.error('GATE FAIL: ' + offenders.length + ' dictionary entries collide with compared/cased literals:');
  offenders.slice(0, 40).forEach((o) => console.error('  ! ' + JSON.stringify(o)));
  console.error('Remove or narrow these entries before building (docs/dictionary.md).');
  process.exit(3);
}
console.log('Gate OK: no dictionary entry collides with ' + compared.size + ' compared/cased literals.');
const argLike = argumentLiterals(mods);
const argOffenders = dict.filter((e) => argLike.has(e.from)).map((e) => e.from);
if (argOffenders.length)
  console.log('Advisory: ' + argOffenders.length + ' entries sit in argument/tag positions; verify each is a label, not an identifier (docs/dictionary.md).');

const translated = newContents.map((c, i) => c ? { index: i, text: c.toString('latin1') } : null).filter(Boolean);
const overAll = scanOverTranslation(translated);
// Name-based membership resolution ignores variable scope (a different `u` elsewhere in the same
// module can trigger it), so that kind is reported, not enforced. Real instances are covered by
// the per-release verify checks for parsed surfaces (changelog headings, enum tables).
const over = overAll.filter((v) => v.kind !== 'membership array');
const overAdvisory = overAll.filter((v) => v.kind === 'membership array');
if (overAdvisory.length)
  console.log('Advisory: ' + overAdvisory.length + ' literal(s) in a membership array — check the identifier really is a lookup set (docs/dictionary.md).');
if (over.length) {
  console.error('GATE FAIL: ' + over.length + ' translated literals sit in code positions (over-translation):');
  over.slice(0, 25).forEach((v) => console.error('  ! mod ' + v.module + ' [' + v.kind + '] ' + v.literal));
  console.error('Delete or narrow the offending dictionary entries (docs/dictionary.md).');
  process.exit(3);
}
console.log('Gate OK: no translated literal sits in a code position (' + translated.length + ' modules scanned).');

const out = rebuild(buf, newContents);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
const sha = crypto.createHash('sha256').update(out).digest('hex');
console.log(`Built: ${path.relative(process.cwd(), OUT)} (size=${out.length}, sha256=${sha})`);
