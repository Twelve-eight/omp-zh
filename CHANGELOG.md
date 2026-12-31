# 更新日志

本文件记录 omp-zh 各版本的变化。版本号与上游 [oh-my-pi](https://github.com/can1357/oh-my-pi/releases) 一致，标签格式为 `v<上游版本>-zh`。上游自身的改动请看上游的发布说明。

## 19.9.1-zh（2026-12-31）

- 增补模型选择、用量、会话、计划审阅和命令帮助；按显示位置区分同一英文词的含义。保留命令名、工具参数、模型输入和第三方组件原文。
- Windows 后台浏览器探测和剪贴板助手不借用当前终端。升级时保留现有会话和旧版备份，等待期间若文件已变更会停止替换。
- 校验官方输入文件；本地化产物不沿用官方数字签名。
- 计划审阅明确区分清空、压缩、保留上下文；配置确认区分临时与持久更改。阻止官方整包更新覆盖汉化版，保留版本查询和插件更新。

## 18.20.0-zh（2026-11-14）

- 适配上游 v18.20.0（3747 个模块，较 18.19.0 增加 9 个）。补丁 P1–P11 全部按新版本源码重新定位：P1/P11 在模块 49（空回复判定函数更名为 `FY`），P2 在 332（上限簇 `se/Ae/ie/ne/oe` 名称未变），P3/P4 在 475（`var $x = 8`、`var Ic = 3`），P5 在 43（`cwd: R$()`），P6 在 1184（puppeteer 的 `os.spawn`），P7 在 25（helper `Ose`），P8 在 46（`_e` / `Yt`），P9 在 127，P10 在 61。
- 上游重写了 `--help` 的工具清单：旧的「Available Tools」文本块被 `Yvt` 摘要表（模块 91）+ `help-extra.ts`（模块 594）渲染取代，13 条旧条目随上游删除清出字典；新增 30 条工具摘要翻译。该表只被 help 渲染器（`help-extra.ts`，模块 594）消费，工具 schema 用的是各自的长描述；30 条里有 2 条（grep、reflect）同时是工具类字段（模块 475/399，TUI 工具列表用），1 条（learn）与 `prompts/tools/learn.md` 首行同文——`.md` 模块不参与翻译，产物里该提示保持英文。help 中文 2045 → **2555** 字符。
- 新增 41 条翻译（11 条 flag/示例说明 + 30 条工具摘要）与 2 条 sub 替换：`Encourage Edits`、find 校验模型、SSH 别名开关说明、OAuth 账号选择不可用、snapcompact 活动模型切换提示、优先服务回退警告、worker 线程内联扩展提示等。
- **修掉一条真实的提示词泄漏**（对抗性复核发现）：字典里 `Search the web` 是 `sub` 条目，会替换所有包含它的字面量，结果把中文写进了 `web/search/providers/codex.ts` 的系统提示（"You are a helpful assistant with web search capabilities. 搜索网络/Search the web to answer…"）。改为 `full` 条目（help 表里的字面量只出现一次），重建后该提示恢复纯英文，verify 新增「codex web-search system prompt stays English」守卫。
- 按同一条规则清掉三条会进错误/工具结果的 `sub` 条目：`not configured`（SearXNG provider 的 `throw new Error`，搜索失败时作为工具错误回给模型）、`add another`（`ai/src/auth/policy.ts` 的配置异常文案）、`Plan file not found at `（plan-mode 审批错误）。审计方法改为「非精确匹配一律列出、按 `throw`/`return …text()` 判定」，余下命中都是 help/设置模板里的界面文字。复核还指出提供商错误文案属工具错误：再删 5 条——Sofya/Keenable/Synthetic 的「credentials not found」「returned invalid JSON / unexpected response shape」（经 `CTe()` 变成 `Error: …` 回给模型），verify 新增「provider search errors stay English」守卫（双语包裹也能被抓到）。
- 术语按成熟 zh-CN locale 收敛（open-webui 的 `translation.json` 为主表、LobeChat 为次表）：`prompt cache` 统一「提示词缓存」（原 8 条写「提示缓存」）、`system prompt` 统一「系统提示词」（2 条写「系统提示」）；`系统提示词`/`上下文窗口`/`压缩`/`子代理`/`工具调用`/`会话`/`对话`/`检查点`/`技能`/`钩子` 与对照表一致，未改。来源与方法写进 [docs/dictionary.md](docs/dictionary.md)。
- 把「被翻译的字面量变成错误文本」的审计扩到全部条目（不只 `sub`）：在官方包里提取 2645 处 `throw new X("…")` 字面量，与字典求交，命中 86 条；其中落在工具/提供商/提示词区的 3 条（OpenAI 流提前关闭、shell 可视化无效、OAuth token 过期）已删除，其余 83 条是 protobuf/catalog/composer 等内部错误，不经工具结果。
- P10 增加行锚定负检查（对抗性复核指出：旧检查只看子串，"插了护栏但没删旧的裸 push" 这种错打不会被抓到；新检查统计 12 空格裸 push = 0、14 空格受护栏 push = 1，官方包上该检查 FAIL）。
- 撤销两条越界翻译：截图工具结果里的 ` The image decoder failed, so this is the original image.` 与 `No matches in text files`（grep 工具的 `useless().done()` 结果）都会原样进模型上下文，按「模型可见保持英文」删除。
- 产物 `work/omp-zh-18200.exe` sha256 `23fa0525a8058be9a1f0738c62f017bdec40f8a99d7fb405ee5aa3294b15b250`，翻译 5276 条字面量，验证 **41/41 PASS**，对官方包负对照 24 FAIL / 15 PASS，`scan-gaps` 死条目 0。
## 18.19.0-zh（2026-11-12）

- 适配上游 v18.19.0（3738 个模块，较 18.18.0 增加 107 个）。补丁 P1–P11 全部按新版本源码重新定位：P1/P11 在模块 50（空回复判定函数由 `tY` 更名 `CY`），P2 在 341（上限簇改为 `se/Ae/ie/ne/oe`，其中 `Ae = 15000` 是意外停止超时、不是重试上限，不动），P3/P4 在 482（`var Ex = 8`、`var Rc = 3`），P5 在 44，P7 在 26（helper 更名 `kse`），P8 在 47（`var pe` / `var Yt`），P9 在 135，P10 在 62。
- P6 换了落点：上游把浏览器启动交给 puppeteer（`launcher.launch`），原来的 `Bun.spawn` 站点消失；补丁改打在 `@puppeteer/browsers` 的 launch 实现（模块 1184）里，它经 `child_process.spawn` 创建浏览器进程，加同样的 `windowsHide: true`（见 [docs/patches.md](docs/patches.md#p6-在-18190-换了落点)）。
- 字典按上游文案变化更新：Smithery 系列条目（上游整块移除该功能，18.19.0 里 `Smithery` 出现 0 次）全部删除；12 条按新英文重写锚点并同步改写中文（询问自动提交、浏览器后端与 WebKit 选项、Tern 说明、headless 说明、冻结标签页、自动兑换 5 小时/每周设置、AST 工具说明等）；新增 69 条界面翻译（浏览器后端选项、自动并行、Fable 与每周重置设置、询问表单控件、TUI 动作与提示、`/gc` 空闲剥离设置等）。`scan-gaps` 死条目 0。
- 一条被上游重写的字符串保持英文：`Server name cannot be empty` 位于 MCP 配置写入器，属模型可见范围（summer 规则）。
- 产物 `work/omp-zh-18190.exe` sha256 `01fa15f8b2941199c7a3667f780a56cd2f5507ecb214d699add6614aa6b253cf`，翻译 5271 条字面量，验证 **38/38 PASS**，对官方包负对照 23 FAIL / 15 PASS，过度汉化门 OK。

以下四项原记在「未发布」，其改动随本版一起发行（18.18.0 的发行前复核完成后合入）：

- 删除 63 条「英文重复」条目：`to` 的中文半区是纯 ASCII（多数等于原文），界面会显示成 `Glob/Glob`、`1 KB/1 KB`、`OpenAI API/OpenAI API`。删除后这些标签回到纯英文，`check-dict` 警告 88 → 35。
- 删除条目 `Security`：它落在 Keep-a-Changelog 小节名数组里（`["Breaking Changes", …, "Security"]`），被 `!v.includes(h)` 与 `new Set(…)` 当查找集用，导致 `/changelog` 的安全分类永远不匹配（对抗性复核发现）。过度汉化门新增「成员数组」规则。
- P11 加固：`content` 为 `null` 或缺失时不再抛 TypeError，仅对真正的空数组生效。
- 新增过度汉化硬门：`build.js` 写盘前扫描对象键、计算索引（含 `?.[`）、比较值、Map/Set 键、匹配实参、成员数组、`new RegExp` 实参与 `key/code/type/id/role` 结构字段，命中即 `GATE FAIL`（退出码 3）。对已构建/已安装产物可用 `node scripts/check-overtranslation.js <版本>` 复查（`--self-test` 是门自身的负对照）。判据与排查步骤写入 [docs/dictionary.md](docs/dictionary.md#过度汉化每个版本都要排查) 与 [docs/updating.md](docs/updating.md)。

## 18.18.0-zh（2026-11-05）

- 适配上游 v18.18.0（3631 个模块，较 18.16.0 增加 56 个；上游这一版新增 42 万行）。补丁 P1–P11 全部按新版本源码重新定位：P1/P11 在模块 47（判定函数由 `N9` 更名 `tY`），P2 在 330（上限簇改为 `te/be/re/ie/ne`，其中 `be = 15000` 是 `UNEXPECTED_STOP_TIMEOUT_MS`、不是重试上限，不动），P3/P4 在 465（`var Ix = 8`、`var wc = 3`），P5 在 40，P6 在 240，P7 在 23，P8 在 44（`var Gt` 取代 `Xt`），P9 在 118，P10 在 59。
- 新增 77 条界面翻译：自动更新（设置、首次引导、状态与失败提示）、动效与帧率设置（No animation / 转圈间隔 / 最大帧率 / 彩色 Markdown）、Shell 可视化、子代理工作线程、OpenAI Responses WebSockets、Spotlight 实验、扩展转录呈现器、提示词缓存原因说明、Windsurf 与 Keenable 登录错误等。
- 删除条目 `Power`：它把 puppeteer 键盘布局里的 `key: "Power"` / `code: "Power"` 改成了中文，会破坏 CDP 键盘描述符（设置页的分组标签随之回到英文）。验证新增两项：`key/code/type/id` 字段不含中文、键盘布局保持 ASCII。
- 发行前复核补齐（详见 18.19.0-zh 一节）：删除 63 条英文重复标签与 `Security` 条目、P11 增加 `Array.isArray` 护栏、过度汉化门新增成员数组判据。
- 修复 13 条失效字典条目（上游改写文案：动效说明、edit 工具变体、WebSocket 策略、PAL 后端说明、转录呈现器、扩展链接选择器等），删除 1 条已被上游移除的条目（`Hover`）；13 条改锚点的条目同时按新文案重写了中文（其中「动画样式」「PAL 后端」两条的旧中文因英文里含 `/` 被截断，已修复）。

## 18.16.0-zh（2026-11-05）

- 适配上游 v18.16.0（3575 个模块）。模块继续合并：会话续跑上限（现为 `var im = 8`）与子代理让出上限（`var Ar = 3`）在同一个模块里相距一万多行；空回复判定函数由 `K7` 更名为 `N9`，紧随其后的 `L9` 有相似的首行，锚点按完整函数体断言唯一。
- 补丁内容未变：P1–P11 全部按新版本源码重新定位（P1 与 P11 同处模块 35，P2 在 414，P3/P4 在 553，P5 在 27，P6 在 350，P7 在 99，P8 在 32，P9 在 168，P10 在 47）。
- 新增 26 条界面翻译：Mistral 登录流程（10 条）、`/btw` 引导注入（6 条）、Hindsight 全局作用域（4 条）、预测备选、`gh` 远端检查失败、中继分离报告超时、没有可恢复的内容。
- 删除 1 条失效且属模型可见范围的条目（浏览器工具说明 `release every managed tab`，上游改写为 `… this agent opened`）。

## 18.15.0-zh（2026-11-03）

- 适配上游 v18.15.0。上游这一版把大量模块合并成大文件（3557 → 3570 个模块，若干模块上万行），全部补丁按源码语义重新定位：`turn-recovery` 的重试上限现在是 `ee/te/re/se` 四个（`Z` 变成字符串、`ye` 是流卡顿超时，都不再改）；会话续跑与子代理让出上限在 `agent-session` 同一模块的第 10935、21861 行。
- 新增补丁 P11：中转返回空回复（`content: []`、`stopReason: "stop"`）时，该消息被当作历史反复重放，会话从此永远空转。补丁只丢弃这种真正为空的消息；带思考的 `stop` 消息上游有意保留（思考回放往返），不受影响（见 [docs/patches.md](docs/patches.md#p11空回复不再留在历史里)）。
- 新增 40 条界面翻译：单次调用模型及其白名单、提示词后刷新标题、作业标题与排队压缩的提示、`session lease` 子命令、ACP 句柄记录失败提示等。
- 删除 3 条会改坏代码的条目：`Message`（AWS 错误 XML 的标签名）、`Read`/`Write`（压缩摘要的读写标记）——它们同时用作界面标签与代码取值，保留翻译会让查表失败。构建新增 "Advisory: N entries sit in argument/tag positions" 提示，验证新增两项常量检查。
- 修复 16 条失效字典条目：`--model` 说明、git 保护说明、snapcompact 四类提示、Ultrafast 与服务层级说明、计划模型交接、本地快捷方式（改为 `sub`，随模板插值）、超时自动选择（上游改用 `\u2014` 转义）；删除 4 条上游已移除的文案（OAuth 粘贴提示、`Selected model`、`Returned to main session` 等）。

## 未发布

- 常见问题新增“运行中部分输出暂时不见”一条（`tui.completeScrollback`，上游 [#17423](https://github.com/can1357/oh-my-pi/issues/17423)）。
- `scripts/release.js`：上次运行在推送标签前中断时，重跑会检查远端并补推标签。
- P10 的问题已报告上游：[#17422](https://github.com/can1357/oh-my-pi/issues/17422)。

## 18.14.0-zh（2026-10-30）

- 适配上游 v18.14.0，全部补丁按新版本源码重新定位。
- 新增补丁 P10：Claude 系列模型的历史思考文本不再计入自动压缩的本地下限。修复经第三方网关使用 Claude 时，上下文远低于阈值就触发 shake 和自动交接的问题（见 [docs/patches.md](docs/patches.md#p10claude-思考文本不计入压缩下限)）。
- 新增 43 条界面翻译：首次运行设置向导、预检（prewalk）规划模型与目标、扩展链接选择、会话置顶、out:// 回复设置、从文件读取任务说明等；`--model` 与 git 保护设置的说明随上游更新。

### 仓库

- 构建改为通用入口：`node build.js <版本>` 与 `node verify.js <版本>`。每个版本的补丁放在 `patches/<版本>.js`，检查放在 `verify/<版本>.js`，不再为每个版本复制一份构建脚本。
- 新增 `scripts/fetch-upstream.js`（下载并校验官方 exe）、`scripts/scan-gaps.js`（扫描全部模块的未译文字与失效条目）、`scripts/check-dict.js`（字典检查）、`scripts/extract.js`（导出模块）、`scripts/install-local.js`（安装到本机）、`scripts/release.js`（发布）。
- 字典移入 `dict/`；删除 392 条在 v18.13.3 中已不匹配任何文字的条目、292 条重复条目和 1 条含裸换行的条目。构建产物与 v18.13.3-zh 逐字节相同。
- 新增使用教程 `docs/guide/`（十章）、补丁说明 `docs/patches.md`、字典规则 `docs/dictionary.md`、适配新版本步骤 `docs/updating.md`、工作原理 `docs/architecture.md`。
- 新增 CI（字典检查、安装脚本测试、语法检查）、issue 与 PR 模板、行为准则。

## 18.13.3-zh（2026-10-29）

- 适配上游 v18.13.3，全部补丁重新定位。
- 新增 44 条界面翻译：扩展模式控制、xd:// 挂载通知、会话恢复的工作树范围、速率限制回退、新的上下文查看器分类等。

## 18.13.1-zh（2026-10-27）

- 适配上游 v18.13.1。
- 新增 15 条设置翻译。
- 吸收社区译文约 850 条（来自 summer-omp-cn 的 zh-CN 词表，只收多词长句，排除模型可见文字和与现有译法冲突的条目）。
- 修正：todo 工具返回给模型的 `Remaining items: none.` 不再被翻译；新增检查防止外部译文进入工具、代理与提供商源码。
- 修正：字典门禁收窄为只跳过真正的对象键与索引，此前误跳过的三元表达式与数组中的界面文字恢复翻译；字符串匹配方法的实参与成员判断数组保持英文。

## 18.12.6-zh（2026-10-22）

- 适配上游 v18.12.4 至 v18.12.6。
- 修正：`/stats` 刷新时报 `Invalid header name`。HTTP 头名 `Cache-Control` 曾被当作界面文字翻译，现在对象键、索引和 header 方法的实参一律不翻译。

## 18.12.3-zh（2026-10-20）

- 适配上游 v18.12.3。
- 翻译上游新增的 17 个子命令与 5 个选项的帮助文字，以及约 160 条新设置项。
- 发布流程自动化，版本号以构建产物自报的版本为准。
- 补译字典纳入版本控制，干净克隆即可复现发布产物。

## 18.12.1-zh（2026-10-18）

- 适配上游 v18.12.1。
- 翻译设置界面、模型角色页与状态行。
- 新增比较值门禁：字典中不允许出现代码用来比较的字面量，删除 10 条与枚举值冲突的条目。
