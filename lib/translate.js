// JS string/template literal scanner and dictionary-driven replacement engine.
//
// translate(src, dict) applies `full` entries (whole literal) and `sub` entries (substring) to every
// literal that is not code (object keys, index access, membership arrays, string-match arguments).
// Rules: docs/dictionary.md.
//
// CLI: node lib/translate.js <in.js> <out.js> <dict.json>
const fs = require('fs');

function makeScanner(code) {
  const n = code.length;
  const results = [];
  function isRegexStart(i) {
    if (code[i] !== '/') return false;
    if (code[i + 1] === '/' || code[i + 1] === '*') return false; // comment
    let j = i - 1;
    while (j >= 0 && /\s/.test(code[j])) j--;
    if (j < 0) return true;
    const c = code[j];
    if ('([{:;,=!&|?+-*%^~<>'.includes(c)) return true;
    const wm = code.slice(Math.max(0, j - 8), j + 1).match(/[A-Za-z_$][\w$]*$/);
    if (wm && ['return', 'typeof', 'instanceof', 'delete', 'void', 'new', 'case', 'in', 'of', 'do', 'else', 'yield', 'await'].includes(wm[0])) return true;
    return false;
  }
  function skipRegex(i) {
    // i at regex start '/'
    let j = i + 1;
    let inClass = false;
    while (j < n) {
      const c = code[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) return j + 1;
      j++;
    }
    return n;
  }
  function skipRegexAt(i) {
    return isRegexStart(i) ? skipRegex(i) : -1;
  }
  function skipString(i) {
    // i at opening quote; returns index after closing quote (or n)
    const q = code[i];
    let j = i + 1;
    while (j < n) {
      if (code[j] === '\\') { j += 2; continue; }
      if (code[j] === q) return j + 1;
      j++;
    }
    return n;
  }
  function findTemplateEnd(tickPos) {
    // returns index after the template's closing tick
    let j = tickPos + 1;
    while (j < n) {
      const c = code[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return j + 1;
      if (c === '$' && code[j + 1] === '{') {
        j = skipInterpolation(j + 2);
        continue;
      }
      j++;
    }
    return n;
  }
  function skipInterpolation(i) {
    // i = first char after ${ ; returns index after matching }
    let depth = 1;
    while (i < n) {
      const c = code[i];
      if (c === '`') { i = findTemplateEnd(i); continue; }
      if (c === '"' || c === "'") { i = skipString(i); continue; }
      if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '/' && code[i + 1] === '/') { const e = code.indexOf('\n', i); i = e < 0 ? n : e + 1; continue; }
      if (c === '/' ) { const e = skipRegexAt(i); if (e > 0) { i = e; continue; } }
      if (c === '\\') { i += 2; continue; }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return i + 1; }
      i++;
    }
    return n;
  }
  // scan region [start,end) for string literals (used inside interpolations)
  function scanRegion(start, end) {
    let i = start;
    while (i < end) {
      const c = code[i];
      if (c === '"' || c === "'") {
        const q = c;
        let j = i + 1;
        let content = '';
        let closed = false;
        while (j < end) {
          const ch = code[j];
          if (ch === '\\') { content += code[j] + (code[j + 1] ?? ''); j += 2; continue; }
          if (ch === q) { results.push({ start: i, end: j + 1, quote: q, content }); i = j + 1; closed = true; break; }
          content += ch; j++;
        }
        if (!closed) { results.push({ start: i, end, quote: q, content }); i = end; }
      } else if (c === '`') {
        const e = findTemplateEnd(i);
        if (e <= i) { i++; continue; }
        scanTemplate(i, e);
        i = e;
      } else if (c === '/' && code[i + 1] === '/') {
        const e = code.indexOf('\n', i); i = e < 0 || e >= end ? end : e + 1;
      } else if (c === '/' && code[i + 1] === '*') {
        const e = code.indexOf('*/', i + 2); i = e < 0 || e >= end ? end : e + 2;
      } else if (c === '/') {
        const e = skipRegexAt(i);
        if (e > 0 && e <= end) { i = e; continue; }
        i++;
      } else { i++; }
    }
  }
  // main scan
  function scanTemplate(i, end) {
    const spans = [];
    results.push({ start: i, end, quote: '`', content: code.slice(i + 1, end - 1), isTemplate: true, spans });
    let start = i + 1;
    for (let k = start; k < end - 1;) {
      if (code[k] === '\\') { k += 2; continue; }
      if (!code.startsWith('${', k)) { k++; continue; }
      if (start < k) spans.push([start, k]);
      const next = skipInterpolation(k + 2);
      scanRegion(k + 2, next - 1);
      start = k = next;
    }
    if (start < end - 1) spans.push([start, end - 1]);
  }
  let i = 0;
  const sections = [];
  while (i < n) {
    const c = code[i];
    if (c === '"' || c === "'") {
      const e = skipString(i);
      if (e > n || code[e - 1] !== c) break;
      results.push({ start: i, end: e, quote: c, content: code.slice(i + 1, e - 1) });
      i = e;
    } else if (c === '`') {
      const e = findTemplateEnd(i);
      if (e > n || code[e - 1] !== '`') break;
      scanTemplate(i, e);
      i = e;
    } else if (c === '/' && code[i + 1] === '/') {
      const e = code.indexOf('\n', i);
      if (i === 0 || code[i - 1] === '\n') {
        const path = code.slice(i + 3, e < 0 ? n : e).trimEnd();
        if (path.startsWith('packages/') || path.startsWith('node_modules/')) sections.push({ start: i, path });
      }
      i = e < 0 ? n : e + 1;
    } else if (c === '/' && code[i + 1] === '*') {
      const e = code.indexOf('*/', i + 2); i = e < 0 ? n : e + 2;
    } else if (c === '/') {
      const e = skipRegexAt(i);
      if (e > 0) { i = e; continue; }
      i++;
    } else { i++; }
  }
  results.sort((a, b) => a.start - b.start);
  const out = [];
  let prev = null;
  for (const r of results) {
    if (prev && prev.start === r.start && prev.end === r.end) continue;
    out.push(r);
    prev = r;
  }
  // Annotate each literal that sits in a code-contract position where
  // translation corrupts runtime behaviour:
  //   - object key        { "FROM": ... }  /  , "FROM": ...   (left delimiter { or ,)
  //   - index             x["FROM"]  /  f()["FROM"]  /  a[0]["FROM"]
  //   - header-ish call   get/set/has/append/delete("FROM")
  // A label `label: "Cache-Control"` is a VALUE (translate); a header key
  // `{"Cache-Control": v}` is a KEY (must NOT translate). The dictionary is
  // position-blind, so the scanner must refuse the code-position literals.
  // NOT keys: ternary branches `c ? "A" : "B"`, `x || "A" : ...`, and array
  // elements `["Submit", fn]` / `return ["A", ...]` - these are UI values.
  const KW = new Set(['return', 'typeof', 'case', 'in', 'of', 'yield', 'await', 'void', 'delete', 'new', 'throw', 'else', 'do']);
  const protectedCalls = new Set(['get', 'set', 'has', 'append', 'delete', 'getHeader', 'setHeader', 'split', 'RegExp',
    'DOMException', 'startsWith', 'endsWith', 'includes', 'indexOf', 'lastIndexOf']);
  // Bun preserves JS names through compact helper calls such as D(n4t,"Composer").
  const nameHelpers = new Set(Array.from(code.matchAll(/^var ([\w$]+)=\(f,value\)=>\(Reflect\.defineProperty\(Object\(f\),"name",\{value\}\),f\);/gm), m => m[1]));
  let section = -1;
  for (const r of out) {
    while (section + 1 < sections.length && sections[section + 1].start < r.start) section++;
    r.source = sections[section]?.path || '';
    let q = r.start - 1;
    while (q >= 0 && /\s/.test(code[q])) q--;
    let p = r.end;
    while (p < code.length && /\s/.test(code[p])) p++;
    if (code[q] === ',' && nameHelpers.size && code[p] === ')') {
      const call = /([\w$]+)\([\w$]+,$/.exec(code.slice(Math.max(0, q - 64), q + 1));
      if (call && nameHelpers.has(call[1])) { r.codeKey = true; continue; }
    }
    if ((code[q] === '=' && /[!=]/.test(code[q - 1])) || code.startsWith('==', p) || code.startsWith('!=', p) ||
        /\bcase\s*$/.test(code.slice(Math.max(0, q - 5), q + 1)) ||
        (code[q] === ':' && /\b(?:key|code|type|id|role|value|kind|name|act)\s*:$/.test(code.slice(Math.max(0, q - 16), q + 1)))) {
      r.codeKey = true;
      continue;
    }
    if (code[p] === ':' && (code[q] === '{' || code[q] === ',')) { r.codeKey = true; continue; }
    if (code[q] === '[') {
      let b = q - 1;
      while (b >= 0 && /\s/.test(code[b])) b--;
      if (code[b] === ')' || code[b] === ']' || (code[b] === '.' && code[b - 1] === '?')) { r.codeKey = true; continue; }
      let e = b;
      while (e >= 0 && /[\w$]/.test(code[e])) e--;
      const word = code.slice(e + 1, b + 1);
      if (word && !KW.has(word)) { r.codeKey = true; continue; }
      // Array literal used as a membership set: [ "A", "B" ].includes(x) / .indexOf(x)
      // compares against runtime strings (DOM text, API values), so translating any
      // element silently breaks the match. Find the closing ']' and check what follows.
      let d = 0, k = q;
      for (; k < code.length; k++) {
        const ch = code[k];
        if (ch === '"' || ch === "'" || ch === '`') { const lit = out.find((x) => x.start === k); if (lit) { k = lit.end - 1; continue; } }
        if (ch === '[') d++;
        else if (ch === ']' && --d === 0) break;
      }
      if (/^\s*\.\s*(includes|indexOf|lastIndexOf)\s*\(/.test(code.slice(k + 1, k + 40))) {
        for (const x of out) if (x.start > q && x.end <= k) x.codeKey = true;
      }
      continue;
    }
    if (code[q] === '(') {
      let e = q - 1;
      while (e >= 0 && /[\w$.]/.test(code[e])) e--;
      const fn = code.slice(e + 1, q).split('.').pop();
      if (protectedCalls.has(fn)) r.codeKey = true;
    }
  }
  return out;
}

// A chunk mixes many source files. Only accept markers seen by the scanner in real line comments.
function displaySource(path) {
  if (/^packages\/(?:utils\/src\/cli|tui\/src\/term\/painters\/prefs)\.ts$/.test(path)) return true;
  if (!path.startsWith('packages/coding-agent/src/')) return false;
  const file = path.slice('packages/coding-agent/src/'.length);
  return /^(?:ui|commands|slash-commands|autocomplete|capability)\//.test(file) ||
    /^(?:cli\/(?!gallery-fixtures)|modes\/(?!rpc\/|acp\/)|config\/(?:keybindings\/|service-tier\.|model-settings\.|settings-defs\.))/.test(file) ||
    /(?:^|[/-])settings\.ts$/.test(file) ||
    /^(?:main|tiny\/(?:device|dtype|models)|blob-broker\/destinations|stt\/(?:models|submit-trigger)|thinking\/levels|session\/(?:usage-display|context-view-model|context-usage|compaction\/(?:labels|registry))|tools\/builtin-names|debug\/menu|cleanse\/picker)\.ts$/.test(file);
}

function compileDictionary(dict) {
  const full = new Map(), scoped = new Map(), subs = [];
  for (const entry of dict) {
    if (entry.mode === 'sub') subs.push(entry);
    else if (entry.sources) {
      if (!scoped.has(entry.from)) scoped.set(entry.from, []);
      scoped.get(entry.from).push(entry);
    } else if (!full.has(entry.from)) full.set(entry.from, entry);
  }
  subs.sort((a, b) => b.from.length - a.from.length);
  const fragments = new Map(subs.map(e => [e.from, e]));
  const pattern = subs.length && new RegExp(subs.map(e => e.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  function match(lit, src) {
    const choices = scoped.get(lit.content);
    if (choices) {
      for (const entry of choices) {
        if (entry.sources.includes(lit.source) && (!entry.after || src.startsWith(entry.after, lit.end))) return entry;
      }
    }
    return full.get(lit.content);
  }
  function fragment(text, onHit) {
    if (!pattern) return text;
    return text.replace(pattern, key => {
      const entry = fragments.get(key);
      onHit?.(entry);
      return entry.to;
    });
  }
  return { match, fragment };
}

function translate(src, dict, { displayOnly = false, onHit, onMiss } = {}) {
  const { match, fragment } = Array.isArray(dict) ? compileDictionary(dict) : dict;
  const edits = [];
  let blockedUntil = 0;
  for (const lit of makeScanner(src)) {
    if (lit.start < blockedUntil) continue;
    if (lit.codeKey || (displayOnly && !displaySource(lit.source))) {
      blockedUntil = lit.end;
      continue;
    }
    const entry = match(lit, src);
    if (entry) {
      onHit?.(entry);
      edits.push({ start: lit.start + 1, end: lit.end - 1, text: entry.to });
      blockedUntil = lit.end;
      continue;
    }
    // Apply fragments only to literal spans, never to the expressions in ${...}.
    // Nested strings inside an expression have their own scanner entries.
    if (!lit.isTemplate) {
      const text = fragment(lit.content, onHit);
      if (text !== lit.content) edits.push({ start: lit.start + 1, end: lit.end - 1, text });
      else onMiss?.(lit);
      continue;
    }
    const previous = edits.length;
    const spans = lit.spans;
    for (const [start, end] of spans) {
      const part = src.slice(start, end);
      const text = fragment(part, onHit);
      if (text !== part) edits.push({ start, end, text });
    }
    if (previous === edits.length) onMiss?.(lit);
  }
  const count = edits.length;
  if (!count) return { code: src, count, changed: 0 };
  edits.sort((a, b) => a.start - b.start);
  const out = [];
  let last = 0;
  for (const { start, end, text } of edits) {
    out.push(src.slice(last, start), text);
    last = end;
  }
  out.push(src.slice(last));
  return { code: out.join(''), count, changed: count };
}

if (require.main === module) {
  const [src, dst, dictFile] = process.argv.slice(2);
  const dict = JSON.parse(fs.readFileSync(dictFile, 'utf8'));
  const { code, count, changed } = translate(fs.readFileSync(src, 'utf8'), dict);
  fs.writeFileSync(dst, code);
  console.log('strings changed:', count, '/ literals', changed);
}
module.exports = { translate, compileDictionary, displaySource, scanStrings: makeScanner };
