'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { loadModules, moduleName, moduleSource, unescapeU, asciiEscape } = require('../lib/bundle');
const { parseExe } = require('../lib/rebuild');
const { officialSha256, patches } = require('../patches/19.9.1');

module.exports = function checks({ exe, official }) {
  const upstream = fs.readFileSync(official);
  if (crypto.createHash('sha256').update(upstream).digest('hex') !== officialSha256) throw Error('Wrong official binary');
  const buf = exe === official ? upstream : fs.readFileSync(exe);
  const orig = loadModules(upstream);
  const { mods, modLen, modOff, ds, O } = loadModules(buf);
  const { bun, peOff } = parseExe(buf);
  const raw = i => moduleSource(mods[i]);
  const text = i => unescapeU(raw(i));
  const argv = ds + buf.readUInt32LE(O + 20);
  const checks = [];
  const check = (name, pass) => checks.push([name, Boolean(pass)]);
  check('5308 complete module records and correct entry point', mods.length === 5308 && modLen === 5308 * 52 &&
    buf.readUInt32LE(O + 16) === upstream.readUInt32LE(orig.O + 16));
  check('argv points at this release', buf.toString('ascii', argv, argv + buf.readUInt32LE(O + 24)) === '--user-agent=omp/19.9.1');
  check('localized image is unsigned with no stale security directory or overlay', buf.readBigUInt64LE(peOff + 24 + 144) === 0n && bun.rawPtr + bun.rawSize === buf.length);
  check('shared payload preserved', ds === orig.ds && buf.subarray(ds, ds + orig.modOff).equals(upstream.subarray(orig.ds, orig.ds + orig.modOff)));
  let changed = 0, protectedCount = 0;
  const broken = [];
  for (const [i, m] of mods.entries()) {
    const base = orig.mods[i];
    if (!base || !m.name.equals(base.name)) { broken.push(i); continue; }
    if (m.contents.equals(base.contents)) {
      if (!m.rest.equals(base.rest)) broken.push(i);
      continue;
    }
    changed++;
    const offset = buf.readUInt32LE(ds + modOff + i * 52 + 8);
    if (!moduleName(m).endsWith('.js') || m.contents.at(-1) !== 0 || m.rest.readBigUInt64LE(8) !== 0n ||
        offset < orig.modOff || offset + m.contents.length > modOff || !base.rest.subarray(16).equals(m.rest.subarray(16))) broken.push(i);
    // Compare the complete source sections, independent of dictionary entries and scanner annotations.
    const split = s => s.split(/\n(?=\/\/ (?:packages|node_modules)\/)/);
    const original = moduleSource(base);
    const before = split(asciiEscape(patches[i] ? patches[i](original) : original));
    const after = split(raw(i));
    if (before.length !== after.length) broken.push(i);
    for (const [j, part] of before.entries()) {
      if (!/^\/\/ (?:node_modules\/|packages\/(?:ai|agent|wire|stats|catalog)\/|packages\/coding-agent\/src\/(?:prompts|internal-urls|modes\/(?:acp|rpc)|tools|task|mcp|lsp|eval|archive|web\/search|commit)\/)/.test(part)) continue;
      if (/^\/\/ packages\/coding-agent\/src\/(?:[\w/-]+\/settings|tools\/builtin-names)\.ts\b/.test(part)) continue;
      protectedCount++;
      if (part !== after[j]) broken.push(i);
    }
  }
  check(`modified modules (${changed}), bytecode and protected sections (${protectedCount}); invalid: ${broken.slice(0, 12)}`, changed > 0 && protectedCount > 0 && !broken.length);
  for (const [index, patch] of Object.entries(patches)) {
    const base = moduleSource(orig.mods[index]);
    const expected = asciiEscape(patch(base)).split('\n');
    const old = new Set(base.split('\n'));
    const lines = new Set(raw(index).split('\n'));
    const additions = expected.filter(line => !old.has(line));
    const expectedSet = new Set(expected);
    check(`patch ${index}: new lines present and obsolete lines absent`, additions.length && additions.every(line => lines.has(line)) && [...old].every(line => expectedSet.has(line) || !lines.has(line)));
  }
  check('compat: only OpenAI-compatible endpoint changed', raw(205).includes('supportsForcedToolChoice: false,') && raw(205).includes('supportsForcedToolChoice: !r && !n.family'));
  check('retry policies: schema, timeout, generic abort and budget-stop preserved', /Te = 1000000;\nvar Ve = 15000;\nvar ce = 1000000;\nvar Ie = 1000000;\nvar Qe = 3;\nvar xe = 1000000;\nvar ze = 2;/.test(raw(1329)) && raw(1348).includes('n = l - 1;') && raw(1545).includes('cap: dp'));
  check('helper windows hidden, including both browser probes and both uploaders', [[110,2],[847,2],[1217,1],[1429,2]].every(([i,n]) => (raw(i).match(/Bun\.spawn\(.*?\{ windowsHide: true,/g) || []).length === n));
  check('upstream already hides SSH, tunnel and Chrome', (raw(111).match(/windowsHide: true/g) || []).length >= 2 && /detached: e\.detached,\s+windowsHide: true/.test(raw(2390)));
  check('usage always flushed at end of transcript', raw(2002).includes('\n    flushPendingUsage();\n    sealReadGroup();\n    resolveWaitingPoll();'));
  const pattern = raw(153).match(/var se = \[\/(.+?)\/i, \/previous/);
  const re = pattern && new RegExp(pattern[1], 'i');
  check('gateway errors: quoted and long blobs; unrelated errors excluded', re && ['', "'gAA.A-_z' ", 'A'.repeat(280) + ' '].every(s => re.test('The encrypted content ' + s + 'could not be verified.')) && re.test('Item with id "abc" not found.') && !re.test('Rate limit reached'));
  // Only run functions from the pinned reference patched locally, never evaluate arbitrary candidate fragments.
  const reference = i => patches[i](moduleSource(orig.mods[i]));
  const funcs = reference(260).match(/function Fne\(n\) \{[\s\S]+?function AL\(n, e, o\) \{[\s\S]+?\n\}/)[0];
  const [drop, keep] = new Function('me', 'oe', funcs + ';return [Fne, AL]')(() => ({}), () => false);
  check('drop only genuinely empty stop turns; paired survivor selection agrees', raw(260).includes(funcs) && [
    ['stop', [], true], ['error', [], true], ['toolUse', [], false], ['stop', [{ type: 'thinking' }], false],
    ['stop', [{ type: 'text' }], false], ['stop', [{ type: 'toolCall' }], false],
  ].every(([stopReason, content, expected]) => drop({stopReason, content}) === expected && keep({stopReason, content}) === !expected));
  const expression = reference(523).match(/thinking: (e && !a && .*?),\n/)[1];
  const modes = { Native: 1, SignatureGated: 2, Dropped: 3, Text: 4, Demoted: 5 };
  const floor = new Function('JL','e','a','replay','native', 'return ' + expression.replace('this.#m(n)', 'native'));
  check('compaction excludes native thinking only for output-priced native replay', raw(523).includes(expression) && raw(523).includes('n.provider === e.provider && (n.model === e.id || this.#g)') &&
    [0,1,2,3,4,5,6,7].every(mask => Object.values(modes).every(mode => floor(modes,mask & 1,mask & 2,mode,mask & 4) === (mask === 5 && mode <= 2 ? modes.Dropped : mode))));
  check('model-facing search, todo, tool descriptions and RPC intact', [2397,1092,1490,3673,3674,2532,1629].every(i => mods[i].contents.equals(orig.mods[i].contents)) && raw(1092).includes('Remaining items: none.'));
  check('enum keys, XML, write markers, keyboard layout and changelog', raw(15).includes('["Low"] = "low"') && raw(232).includes('S(w, "Message")') && raw(520).includes('"RW" : "Write"') && raw(2390).includes('Power: { key: "Power", code: "Power" }') && raw(1903).includes('=== "Breaking Changes"') && raw(1979).includes('startsWith("Retry budget exhausted")'));
  check('same word differentiated in context, including same-file Compact', text(729).includes('紧凑/Compact') && text(729).includes('压缩上下文/Compact') && text(729).includes('完整名称/Text') && text(2064).includes('文本文件/Text') && text(1728).includes('编辑/Edit') && text(1826).includes('修改/Edit'));
  check('buttons describe separate Tab and Enter actions', text(1894).includes('补全路径/Accept') && text(1894).includes('确认移动/Confirm'));
  const interactive = text(2100);
  check('plan choices describe actual context effects', interactive.includes('id: "execute", label: "批准并清空上下文执行/Approve and execute", detail: "清空当前上下文') &&
    /id: "compact",\s+label: "批准并压缩上下文执行[^\n]+\s+detail: "先总结当前对话/.test(interactive) &&
    /id: "keep",\s+label: "批准并保留上下文/.test(interactive) && interactive.includes('compactBeforeExecute: Ne === "compact"'));
  check('permission prompts: save vs temporary, once vs session vs deny', interactive.includes('n.save ? `代理请求保存配置') && interactive.includes('代理请求临时修改配置') &&
    interactive.includes('var In = "仅允许这一次/Allow once"') && interactive.includes('var da = "拒绝/Deny"') && interactive.includes('if (P === In)\n      return "once";') &&
    text(1984).includes('仅批准这一次/Approve Once') && raw(1984).includes('onDeny: () => I("Deny")'));
  check('memory maintenance is not RAM', text(1911).includes('clear: "清除已保存的记忆及相关文件') && text(1964).includes('内存会话'));
  check('no official auto-install; keep check and plugins', !raw(2140).includes('runAutoUpdate:') && !raw(2140).includes('H6.get(G)') &&
    raw(2002).includes('https://github.com/Twelve-eight/omp-zh/releases') && !raw(2002).includes('"omp update"') &&
    raw(1758).includes('async function Mxe(e) {\n  if (!e.check) throw') && raw(1794).includes('if (a.plugins)') && raw(2515).includes('var J = [re, oe, te, ee, ce];'));
  check('login, presets, usage, picker, agent models and plan review', text(2071).includes('选择连接方式/Choose how to connect') && ['搜索设置/Search settings','保存预设/Save preset','最紧张的配额/Tightest quota','批量切换代理模型/Switch Agent Models'].every(x => text(2073).includes(x)) && text(2042).includes('恢复会话/Resume Session') && text(2100).includes('计划审阅/Plan review'));
  check('terminal shortcuts reflect navigation, not counts', text(1579).includes('跳转分组') && text(2037).includes('选提供商') && text(2037).includes('上一轮/下一轮'));
  check('JS names, native provider values and risk controls preserved', raw(1723).includes('D(n4t,"Composer")') && mods[347].contents.equals(orig.mods[347].contents) &&
    /default: false,\s+ui: \{\s+tab: "context",\s+group: "[^"]+",\s+label: "高风险：允许执行回复文本中的工具调用[^\n]+\s+condition: "textToolCallsNotProject"/.test(text(581)));
  const run = arg => execFileSync(exe, [arg], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  check('version', run('--version').trim() === 'omp/19.9.1');
  const help = run('--help');
  check('help: bilingual, including new safety flags and tools', (help.match(/[\u4e00-\u9fff]/g) || []).length >= 2500 && ['用法/USAGE','内置工具（--tools 接受的名称）','# 默认启用','忽略项目提供的所有配置','即使指定 --no-tools','按绝对路径加载'].every(x => help.includes(x)));
  return checks;
};
