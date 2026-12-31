# omp-zh

[![CI](https://github.com/Twelve-eight/omp-zh/actions/workflows/ci.yml/badge.svg)](https://github.com/Twelve-eight/omp-zh/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Twelve-eight/omp-zh?label=release)](https://github.com/Twelve-eight/omp-zh/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Oh My Pi](https://github.com/can1357/oh-my-pi)（`omp`）的非官方简体中文版，面向 Windows。

omp 是一个在终端里运行的编程代理（coding agent）。omp-zh 用官方发布的 Windows 可执行文件重新打包：界面文字改为「中文/English」双语对照，另加几处针对 Windows 的行为修正。功能、配置格式和数据目录与官方版一致。

> 本项目与 omp 官方没有关联。汉化版自身的问题请在本仓库提交；官方英文版也能复现的问题请提交到[上游](https://github.com/can1357/oh-my-pi/issues)。

## 安装

1. 从 [Releases](https://github.com/Twelve-eight/omp-zh/releases/latest) 下载 `omp-zh-<版本>.exe` 和 `SHA256SUMS.txt`。
2. 校验文件，输出的哈希应与 `SHA256SUMS.txt` 中的一致：

   ```powershell
   Get-FileHash .\omp-zh-18140.exe -Algorithm SHA256
   ```

3. 改名为 `omp.exe`，放进 `PATH` 中的任意目录，然后在项目目录里运行 `omp`。

omp-zh 与官方版共用 `%USERPROFILE%\.omp`，配置、会话和技能可以直接沿用，两者随时可以互换。目前只发布 Windows x64 版本。

汉化更新请从本项目 Releases 下载。19.9.1 起，汉化版只提示上游新版本，不自动安装英文版；`omp update --check` 可查询上游，`omp update --plugins` 可更新插件。旧版直接运行 `omp update` 会覆盖汉化版。

## 文档

- [使用教程](docs/guide/README.md)：从安装、登录模型到会话、配置、扩展和自动化，共十章。
- [汉化版说明](docs/guide/09-omp-zh.md)：翻译范围、行为补丁、与官方版的差异。
- [常见问题](docs/guide/10-faq.md)

## 与官方版的差异

| 方面 | 内容 |
|---|---|
| 界面文字 | CLI 帮助、TUI、设置、斜杠命令说明和登录向导等采用中英对照。19.9.1 起按源码位置区分同词异义，如布局的“紧凑”和循环操作的“压缩上下文”。 |
| 保持英文 | 发给模型的文字（系统提示、工具说明、工具结果）、代码里用来比较的字符串、HTTP 头和对象键。翻译它们会改变程序行为。 |
| 行为补丁 | 子进程不再弹出或借用控制台窗口；自动续跑与重试不在固定次数后放弃；部分网关的加密推理错误按可重试处理；Claude 历史思考不再让自动压缩提前触发；OpenAI 兼容端点不再强制 `tool_choice`（DeepSeek 推理模型经第三方网关时会因此返回 400）。详见 [docs/patches.md](docs/patches.md)。 |
| 保持兼容 | 权限与审批决策、会话格式、配置格式。汉化版忽略官方整包自动安装选项，不修改共享配置。 |

## 从源码构建

需要 Node.js 20 或更高版本，以及 `curl`。只能构建 `patches/` 下已有补丁集的上游版本。

```powershell
git clone https://github.com/Twelve-eight/omp-zh.git
cd omp-zh
node scripts/fetch-upstream.js 19.9.1   # 下载官方 exe 并校验官方摘要
node build.js 19.9.1                    # 输出 work/omp-zh-1991.exe
node verify.js 19.9.1                   # 运行该版本的全部检查
```

本地化改变了文件内容，产物不带上游数字签名。请校验对应版本的 SHA-256，不要把官方原版的摘要当作汉化版摘要。安装到现有路径时，`scripts/install-local.js` 会在替换前保留 `.bak-<任务号>` 备份；文件被占用时暂存为 `.new`，不强退现有会话。

适配上游新版本的步骤见 [docs/updating.md](docs/updating.md)，代码结构见 [docs/architecture.md](docs/architecture.md)。

## 参与

欢迎提交错译、漏译和术语问题，也欢迎补丁与工具改进。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [字典规则](docs/dictionary.md)。

## 许可

[MIT](LICENSE)。omp 的版权归上游作者所有，汉化部分同样以 MIT 发布。
