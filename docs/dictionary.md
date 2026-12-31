# 字典规则

omp-zh 不修改上游源码，而是在官方 exe 里逐个替换字符串字面量。替换以字典为准，规则写错就会改坏程序。本文说明字典格式、构建如何使用字典，以及哪些文字不能翻译。

## 格式

字典是 `dict/` 下的 JSON 数组，每条三个字段：

```json
{ "from": "Show hidden files", "to": "显示隐藏文件/Show hidden files", "mode": "full" }
```

| 字段 | 含义 |
|---|---|
| `from` | 上游源码里的字面量内容，逐字符一致，包括首尾空格和 `\u2026` 这类转义（JSON 里写成 `\\u2026`）。 |
| `to` | 替换后的内容。界面文字统一写成「中文/English」双语形式，英文部分照抄原文。 |
| `mode` | `full`：整个字面量等于 `from` 时替换。`sub`：字面量包含 `from` 时只替换这一段，用于带插值的模板字符串。 |

`dict/*.json` 按主题分文件；`dict/staging/*.json` 存放按版本追加的条目。按文件名排序加载，以模式、原文、来源及相邻文字区分规则。`node scripts/check-dict.js` 检查重复、错误字段及换行。

### 按语境选译（19.9.1 起）

同一个分块可能同时包含按钮、工具协议和第三方库。只翻译可识别的界面、帮助和设置源码段；未知来源保持原样。`full` 可加 `sources` 精确列出上游源码路径，优先于通用条目。若同一文件中仍有歧义，可用 `after` 限定原字面量结束引号后紧接的原文。例如：

```json
{ "from": "Compact", "to": "压缩上下文/Compact", "mode": "full", "sources": ["packages/coding-agent/src/modes/settings.ts"], "after": ",\n        description: \"Compact the session context" }
```

布局选项仍显示“紧凑”。不要用模块编号作语境键；上游更新后重新核对描述和触发动作。`scan-gaps.js` 按源码位置列出未匹配项，包含单词标签。未命中不等于应删，旧版可能仍需这些词条。

## 构建怎样使用字典

`lib/translate.js` 扫描每个 JS 模块的字符串和模板字面量，对每个字面量先查 `full` 条目，再按长度从长到短应用 `sub` 条目。翻译后的模块中所有非 ASCII 字符写成 `\uXXXX`，原因是 Bun standalone 加载器按 latin1 解码模块源码。

扫描器会跳过以下位置的字面量，它们是代码的一部分：

- 对象键：左边是 `{` 或 `,`，右边是 `:`，例如 `{ "Cache-Control": v }`。
- 索引：`[` 前面是标识符、`)` 或 `]`，例如 `o["Low"]`。
- 成员判断数组：`[...]` 后面紧跟 `.includes(`、`.indexOf(` 或 `.lastIndexOf(`。
- 字符串匹配方法的实参：`startsWith`、`endsWith`、`includes`、`indexOf`、`lastIndexOf`。

比较值、可选链索引、结构字段、查找键不会按显示标签处理。全局词条仍禁止与比较值冲突。遇到 `Edit`、`Text` 等同名标签应指定显示来源，并同时检查原协议值和渲染结果。

## 不能翻译的文字

**发给模型的文字。** 系统提示、提示词模板（`*.md`、`*.txt`）、工具说明，以及工具返回给模型的结果。它们是模型与程序之间的协议，翻译后模型看到的内容会变，有时还会导致程序无法识别模型的输出。源码位置主要在 `packages/agent`、`packages/ai`，以及 `packages/coding-agent/src/` 下的 `tools`、`prompts`、`commit`、`lsp`、`task`、`hub`、`advisor`、`session`、`mcp`、`acp`。例如 todo 工具返回的 `Remaining items: none.` 曾被误译，每个版本的 `verify/<版本>.js` 里都有一项检查专门防止这类回归。

**代码使用的值。** 枚举值、设置项的取值（`auto`、`off`、`high` 这类小写词）、HTTP 头名、模型名、提供商 ID。同一个英文词可能既是界面标签又是比较值，例如 `"removed"` 被 `sub` 条目 `remove → 移除` 改成 `"移除d"` 之后，`type === "removed"` 的分支就不再命中。

**作为参数或映射值出现的单个词。** 同一个词既可能是界面标签，也可能是代码使用的值：`xmlTag(xml, "Message")` 的 `"Message"` 是 XML 标签名，`map.set(path, "Read")` 的 `"Read"` 是压缩摘要里的读写标记。这类位置不在扫描器的跳过范围里，构建会打印 "Advisory: N entries sit in argument/tag positions" 提示；确认是标签还是标识符，标识符一律不译。

**专有名词。** 产品名和协议名保持英文，例如 Bash、LSP、MCP、Amazon S3。

## 批量改字典时的做法

批量删除或改写条目不要手写大括号扫描去切 JSON——一次拼接失手就会产出非法 JSON（`JSON.parse` 只在写盘前拦得住语法错误，拦不住两条条目被合并）。安全路径：

1. `JSON.parse` 读入、按 `(mode, from)` 过滤、`JSON.stringify(arr, null, 2)` 写回；格式变化是一次性 diff，比字符串切片安全。
2. 改完用 `node scripts/dict-diff.js --ref <改前的提交>` 对照：输出的 `removed` 必须正好是预期条目，`added` 与 `modified in place` 必须为 0。
3. 再跑 `node scripts/check-dict.js` 与 `node build.js <版本>`。

## 过度汉化（每个版本都要排查）

同一个英文词常常既是界面标签又是代码取值。字典按文本匹配，无法按位置区分，于是把代码取值也译了。典型例子：`Power` 既是设置页的分节标题，又是 puppeteer 键盘布局里的键名。

```js
// 错：key/code 是发给浏览器的按键标识，译了之后 keyboard.press("Power") 送错键
Power: { key: "电源/Power", code: "电源/Power" },
```

**同一个词也可能既是界面文字又是模型可见的工具输出。** 例：`Recent projects, newest first:` 出现在 `packages/coding-agent/src/archive/archive.ts`，是 `return { text: u.join("\n") }` 拼给模型的结果；同一函数里还有 `No projects with sessions yet.`。这类字符串在字典里看只是普通句子，翻译后模型收到的是中文工具输出。判定方法：回到模块里找最近的 `// packages/<pkg>/src/<file>` 注释，落在 `tools/`、`commit/`、`prompt`、`archive`、`session` 等模型可见目录里就不译。同批里 `Recent Commits` 是 `tools/recent-commits.ts` 的工具 schema `label`，同样不译；而 `Recent Logs`、`Recent activity`、`Recent Changes`、`Switch Model`、`Task model`、`Apply role` 都在 `tui/` 的界面描述符里，可以译。

**`sub` 条目是子串替换，会命中所有包含它的字面量。** 2026-11-14 抓到一例真实泄漏：`Search the web` 作为 `sub` 条目，被替换进 `packages/coding-agent/src/web/search/providers/codex.ts` 的系统提示，产物里变成 "You are a helpful assistant with web search capabilities. 搜索网络/Search the web to answer…"。规则：

- 只要精确字面量存在，优先写 `full`；`sub` 只用于带插值的模板片段或必须嵌在长句中间的情形。
- 短句（3 个词以内、常见搭配）不要写成 `sub` —— 它几乎必然在别处长句里也出现。
- 加完 `sub` 条目后，跑一次泄漏审计：对每条 `sub`，找所有「包含它但不等于它」的字面量，看落点是否在 `packages/ai/src`、`packages/agent/src`、`coding-agent/src/{tools,prompts,task,session,mcp}/` 等提示词/工具 schema 区域；命中即改 `full` 或删除。verify 里每个版本至少保留一条针对已知提示词的守卫（如 `model-visible: codex web-search system prompt stays English`）。

**术语以成熟的 zh-CN locale 为准，不靠散文文档。** 2026-11-14 建立的对照源（均为机器可读，按 JSON 键取值）：

| 来源 | 位置 | 用途 |
|---|---|---|
| open-webui | `src/lib/i18n/locales/zh-CN/translation.json`（英文原文作键，中文作值） | 主 EN→zh 表，覆盖面最广 |
| LobeChat | `locales/zh-CN/{common,chat,setting}.json` | 次级对照，确认用法 |
| OpenAI 官方 zh-Hans 文档 | platform.openai.com | 只裁决 API 术语（context window、tool call、reasoning） |

已收敛的高频词：`system prompt` = 系统提示词（不写「系统提示」）、`prompt cache` = 提示词缓存（不写「提示缓存」）、`context window` = 上下文窗口、`compaction` = 压缩、`subagent` = 子代理、`tool call` = 工具调用、`session` = 会话、`conversation` = 对话、`checkpoint` = 检查点、`skill` = 技能、`hook` = 钩子。新增或修改条目时按此表取词；`reasoning effort` 参考 open-webui 用「推理强度」，现有条目按句意微调。

判据是位置，不是词义。以下位置出现中文一定是缺陷：

| 位置 | 例子 |
|---|---|
| 对象键 | `{ "已启用/Enabled": 1 }` |
| 计算索引 | `o["已启用/Enabled"]`、`o?.["已启用/Enabled"]` |
| 比较值 | `x === "已启用/Enabled"`、`case "…"` |
| Map/Set 键 | `.set("…")`、`.get("…")`、`.has("…")` |
| 匹配实参 | `.includes("…")`、`.startsWith("…")`、`.split("…")` |
| 正则来源 | `new RegExp("…")` |
| 结构字段 | `key`/`code`/`type`/`id`/`role: "…"` |
| 成员数组（**advisory，不阻断**） | 纯字面量数组被 `new Set`/`new Map`、`.includes`/`.indexOf`/`.has` 当查找集；按变量名解析、不分作用域，可能误报（同名变量在别处做布尔查找），所以只提示；真正的实例由各版本的 verify 常量检查兜底 |

`build.js` 在写盘前跑 `lib/overtranslation.js` 的扫描，命中即 `GATE FAIL` 退出（退出码 3），不会产出带缺陷的 exe。对已构建或已安装的产物可以单独复查：

```powershell
node scripts/check-overtranslation.js <版本> [--exe <本地化.exe>]
```

门本身要能证明会响：`node scripts/check-overtranslation.js --self-test` 内置负对照，9 种缺陷形态（结构字段、对象键、计算索引、可选链、比较值、Map 键、匹配实参、正则来源、枚举键写入）必须全部命中，5 种显示形态（数组字面量、`keys:` 数组、`label:`、`action:`、`value:`）必须全部不命中；任何一条不符即退出码 1。改过 `lib/overtranslation.js` 之后必须跑它——只对一个干净产物跑扫描，和门被判据写空了的表现一模一样。

发现命中时不要改补丁，删掉或收窄对应的字典条目（英文标签优于错代码值）。上面 `Power` 一例就是删掉条目解决的。

注意：数组字面量 `return ["…"]`、`keys: ["…"]` 和 `label: "…"` 是显示文本，扫描器不会误报（索引规则要求 `[` 前紧邻标识符/`)`/`]`）。

## 新增条目

1. 运行 `node scripts/scan-gaps.js <版本>`，在 `work/gaps-<版本>.txt` 里找到要翻译的英文。报告按模块列出，模块名能看出它属于界面还是提示词。
2. 确认原文出现在上游源码的界面代码里（`packages/coding-agent/src/modes`、`packages/tui`、`slash-commands`、设置定义等），不在上面“不能翻译”的范围内。
3. 把条目写进合适的 `dict/*.json`，或写进 `dict/staging/out-<版本>.json`。
4. 运行 `node scripts/check-dict.js`、`node build.js <版本>`、`node verify.js <版本>`。构建报 `GATE FAIL` 时删掉列出的条目。
5. 启动构建出的 exe，到对应界面确认显示正确。

## 术语

同一个英文概念只用一个译名。常用译名：

| 英文 | 译名 |
|---|---|
| provider | 提供商 |
| session | 会话 |
| agent / subagent | 代理 / 子代理 |
| skill | 技能 |
| hook | 钩子 |
| extension / plugin | 扩展 / 插件 |
| compaction | 压缩 |
| thinking level | 思考层级 |
| slash command | 斜杠命令 |
| model role | 模型角色 |
| prompt | 提示词 |
