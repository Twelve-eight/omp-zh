'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { translate, compileDictionary } = require('../lib/translate');
const { loadDict } = require('../lib/dict');
const dict = compileDictionary(loadDict());
const ui = '// packages/coding-agent/src/';
const render = src => translate(src, dict, { displayOnly: true }).code;

test('same chunk, different consumers: display, metadata, protocol and vendor', () => {
  const src = `${ui}ui/dock/queue.tsx\n({text: "Edit", key: "Edit"});\n${ui}ui/tools/edit.tsx\n({title: "Edit"});\n${ui}tools/read.ts\nconst s = "Search settings";\n// node_modules/ui.js\nf("Edit");`;
  assert.equal(render(src), src.replace('text: "Edit"', 'text: "编辑/Edit"').replace('title: "Edit"', 'title: "修改/Edit"'));
});

test('Compact means layout density or a context operation even in a single settings module', () => {
  const src = `${ui}modes/settings.ts\n[{ label: "Compact", description: "x" }, { label: "Compact",\n        description: "Compact the session context, then re-submit the prompt" }]`;
  assert.match(render(src), /label: "紧凑\/Compact".*label: "压缩上下文\/Compact"/);
});

test('code positions and unknown paths survive even when the displayed label is localized', () => {
  const src = `${ui}modes/settings.ts\nif (x === "Text" || "Text" != x) f(o?.["Text"], ["X", "Text"].includes(k), m.get("Text"));\nconst a = { "Text": 1, value: "Text", label: "Text" }`;
  assert.equal(render(src), src.replace('label: "Text"', 'label: "完整名称/Text"'));
  const opaque = 'const x = `\n// packages/coding-agent/src/ui/dock/queue.tsx\n`; f("Edit");';
  assert.equal(render(opaque), opaque);
});

test('a composer label is localized without renaming JS objects or cancellation reasons', () => {
  const src = `${ui}ui/composer/composer.tsx\nvar D=(f,value)=>(Reflect.defineProperty(Object(f),"name",{value}),f);\nD(n4t,"Composer"); new DOMException("Aborted", "AbortError"); render({label: "Composer"});`;
  assert.equal(render(src), src.replace('label: "Composer"', 'label: "输入框/Composer"'));
});

test('template fragments cannot enter nested JS or duplicate interpolation side effects', () => {
  const d = [{from: 'Next', to: '下一步', mode: 'sub'}, {from: 'Send', to: '发送', mode: 'full'}];
  const s = '`Next ${f({k: 1}, obj.Next, `Next ${ok ? "Send" : obj?.["Send"]}`)} Next`';
  assert.equal(translate(s, d).code, '`下一步 ${f({k: 1}, obj.Next, `下一步 ${ok ? "发送" : obj?.["Send"]}`)} 下一步`');
  assert.equal(translate('"Next"', d).code, '"下一步"');
});
