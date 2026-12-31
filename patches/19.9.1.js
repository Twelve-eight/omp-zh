'use strict';

// Upstream v19.9.1 (a1f4b256). All replacements must resolve exactly, including repeated probes.
function replace(s, anchor, value, expected = 1) {
  const parts = s.split(anchor);
  if (parts.length !== expected + 1) throw new Error(`Expected ${expected} occurrence(s) of ${anchor}, found ${parts.length - 1}`);
  return parts.join(value);
}

const hide = (s, start, count = 1) => replace(s, start, start + ' windowsHide: true,', count);

module.exports = {
  version: '19.9.1',
  officialSha256: '5321ed6bc0b3b83a5ee5bbc5fe780cfdbad949507b4f4561856731db1f6e8877',
  moduleCount: 5308,
  displayOnly: true,
  patches: {
    // FTP + command uploader; upstream already hides tunnel, SSH and Puppeteer windows.
    110: s => hide(hide(s, 'Bun.spawn(f, {'), 'Bun.spawn(c, {'),
    136: s => replace(s, 'return !o.hostHasInheritableConsole;', 'return true;'),
    // ai/error/flags: only classify provider errors. Do not rewrite any payload.
    153: s => replace(s,
      String.raw`var se = [/\bItem with id ['"][^'"]+['"] not found\.?/i, /previous[ _]?response/i];`,
      String.raw`var se = [/\bItem with id ['"][^'"]+['"] not found\.?|\bencrypted content\b[^\n]{0,512}?could not be (?:verified|decrypted|parsed)\b/i, /previous[ _]?response/i];`),
    205: s => replace(s,
      'supportsForcedToolChoice: !n.requiresEnabledThinking && !(n.isOpenCodeHost && n.isDeepseekReasoning),',
      'supportsForcedToolChoice: false,'),
    // Keep shouldDropTruncatedThinkingOnlyAssistant and isSurvivingAssistant consistent.
    260: s => {
      s = replace(s, 'function Fne(n) {', 'function Fne(n) {\n  if (n.stopReason === "stop" && Array.isArray(n.content) && n.content.length === 0) return true;');
      return replace(s, 'if (n.content.length === 0)\n    return !r;', 'if (n.content.length === 0)\n    return !r && n.stopReason !== "stop";');
    },
    // #m is replaysReasoningNatively, not #y (rebuildsThinking). Keep the native Responses token price.
    523: s => replace(s, '    return {\n      thinking: this.#b(n, p),',
      '    const replay = this.#b(n, p);\n    return {\n      thinking: e && !a && (replay === JL.Native || replay === JL.SignatureGated) && this.#m(n) ? JL.Dropped : replay,'),
    // Only background helpers with redirected pipes, never an editor, browser window or restart.
    847: s => hide(s, 'Bun.spawn([e, "--version"], {', 2),
    1217: s => hide(s, 'Bun.spawn(a, {'),
    1429: s => hide(hide(s, 'Bun.spawn(e, {'), 'Bun.spawn(["powershell.exe", ...e], {'),
    // turn-recovery: preserve 15 s judge timeout, schema enforcement (Qe=3) and generic abort (ze=2).
    1329: s => replace(s,
      'var Te = 3;\nvar Ve = 15000;\nvar ce = 3;\nvar Ie = 3;\nvar Qe = 3;\nvar xe = 3;\nvar ze = 2;',
      'var Te = 1000000;\nvar Ve = 15000;\nvar ce = 1000000;\nvar Ie = 1000000;\nvar Qe = 3;\nvar xe = 1000000;\nvar ze = 2;'),
    1348: s => replace(s, '// packages/coding-agent/src/task/yield-driver.ts\nvar l = 3;', '// packages/coding-agent/src/task/yield-driver.ts\nvar l = 1000000;'),
    1545: s => replace(s, 'var dp = 8;', 'var dp = 1000000;'),
    // Keep the upstream version check and plugin updates. The official updater installs an English binary.
    1758: s => replace(s, 'async function Mxe(e) {',
      'async function Mxe(e) {\n  if (!e.check) throw new Error("omp-zh 不会用官方英文版覆盖汉化版。请前往 https://github.com/Twelve-eight/omp-zh/releases 查看汉化更新。/Use omp-zh Releases to update.");'),
    2002: s => {
      s = replace(s, 'var xe = "omp update";', 'var xe = "https://github.com/Twelve-eight/omp-zh/releases";');
      s = replace(s, 'New version ${s.version} is available. Run: ', '上游已发布 ${s.version}。汉化版请查看：');
      return replace(s, 'New version ${s.version} is available. Run ', '上游已发布 ${s.version}。汉化版请查看：');
    },
    2140: s => {
      s = replace(s, 'if (!TXe.get(G) && !H6.get(G)) {', 'if (!TXe.get(G)) {');
      return replace(s, `    if (H6.get(G)) {
      const { runAutoUpdate: D } = import.meta.require("B:/~BUN/root/chunks/packages/coding-agent/src/cli/auto-update-1gj1qwve.js");
      D(P, {
        show: (Te) => m.showVersionUpdate(Te),
        notify: notifyNewVersion
      });
    } else {
      P.then((D) => {
        if (D)
          notifyNewVersion(D);
      });
    }`, '    P.then((version) => { if (version) notifyNewVersion(version); });');
    },
    // Do not offer the English auto-update opt-in or write to the user's shared update.auto setting.
    2515: s => replace(s, 'var J = [\n  re,\n  oe,\n  te,\n  ee,\n  ce,\n  ue\n];', 'var J = [re, oe, te, ee, ce];'),
  },
};
