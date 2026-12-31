# ![omp-zh · Oh My Pi 非官方简体中文版，Windows x64](docs/omp-zh.svg)

<p align="center">
  <a href="https://github.com/Twelve-eight/omp-zh/actions/workflows/ci.yml"><img alt="Windows CI" src="https://github.com/Twelve-eight/omp-zh/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Twelve-eight/omp-zh/releases/latest"><img alt="最新可下载版本" src="https://img.shields.io/github/v/release/Twelve-eight/omp-zh?label=exe&amp;color=168576"></a>
  <a href="package.json"><img alt="主分支源码版本" src="https://img.shields.io/github/package-json/v/Twelve-eight/omp-zh?label=source&amp;color=4273ad"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-64748b"></a>
</p>

<p align="center">
  <a href="https://github.com/Twelve-eight/omp-zh/releases/latest"><strong>下载 Windows 版</strong></a> ·
  <a href="docs/guide/README.md">中文教程</a> ·
  <a href="CHANGELOG.md">更新日志</a> ·
  <a href="https://github.com/Twelve-eight/omp-zh/issues/new/choose">报告问题</a>
</p>

**用中文读懂终端，按英文原名查文档。** omp-zh 是 [Oh My Pi](https://github.com/can1357/oh-my-pi) 的非官方 Windows x64 汉化版。设置、会话、模型选择和审批提示采用中英对照；快捷键提示优先用简短中文。命令、配置键和模型 ID 保留原名。

> **选版本：** `exe` 是已发布的可执行文件，`source` 是主分支适配的上游版本。两者可能不同。需要 **19.9.1** 时，请先看 [Releases](https://github.com/Twelve-eight/omp-zh/releases) 的版本号；没有对应附件时，可按下方步骤从源码构建。

## 安装：和官方版并排使用

1. 从同一条 Release 下载 `omp-zh-<版本>.exe` 和 `SHA256SUMS.txt`，放进一个空目录。
2. 在该目录打开 PowerShell，粘贴下面的完整命令块。只有文件名和 SHA-256 都匹配时才会改名并显示版本。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'omp-zh-*.exe')
    if ($files.Count -ne 1) { throw '请只保留一个待安装的 omp-zh 安装包' }
    $exe = $files[0]
    $hash = [Security.Cryptography.SHA256]::Create()
    $stream = $exe.OpenRead()
    try { $sha = [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $hash.Dispose() }
    $pattern = '^' + $sha + '\s+\*?' + [regex]::Escape($exe.Name) + '$'
    if (-not (Get-Content .\SHA256SUMS.txt | Where-Object { $_.Trim() -match $pattern })) {
        throw '文件名或摘要不匹配，请重新下载并核对版本'
    }
    Rename-Item -LiteralPath $exe.FullName -NewName 'omp-zh.exe'
    .\omp-zh.exe --version
}
```

3. 把 `omp-zh.exe` 放进 `PATH` 中的目录，保留官方的 `omp.exe`。在新终端中选择需要的版本：

| 想做什么 | 命令 |
| --- | --- |
| 启动汉化版 | `omp-zh` |
| 启动已安装的官方版 | `omp` |
| 使用独立配置、登录信息和会话 | `omp-zh --profile zh` |
| 核对实际启动路径 | `where.exe omp-zh` 和 `where.exe omp` |

默认共用 `%USERPROFILE%\.omp`，切换版本无需复制会话。**汉化版更新请走本项目 Releases**。旧版运行 `omp update` 可能被英文版覆盖；19.9.1 起阻止官方整包替换，保留 `omp-zh update --check` 查询上游版本和 `omp-zh update --plugins` 更新插件。

## 第一次打开

| 输入 | 可以做什么 | 详解 |
| --- | --- | --- |
| `/login` | 登录模型提供商 | [模型与提供商](docs/guide/02-models-and-providers.md) |
| `/model` | 选模型，切换提供商，查看推理能力 | [交互界面](docs/guide/03-interactive.md) |
| `/settings` | 搜索设置，调整主题、输入框和状态栏 | [配置与项目上下文](docs/guide/05-config-and-context.md) |
| `/tree` | 回看历史，切换到另一轮或另一分支 | [会话管理](docs/guide/04-sessions.md) |

[安装与首次对话](docs/guide/01-getting-started.md) · [扩展与 MCP](docs/guide/06-extending.md) · [工具与子代理](docs/guide/07-tools-and-subagents.md) · [自动化](docs/guide/08-automation.md) · [常见问题](docs/guide/10-faq.md)

## 汉化范围与行为差异

- **同词按场景翻译。** `Compact` 在状态栏布局里是“紧凑”，在会话操作里是“压缩上下文”。`/memory clear` 清除的是已保存的记忆，不是释放内存。
- **审批写清后果。** 区分仅允许这一次、本会话内免询问，以及保存到配置。计划执行前，清空、压缩或保留上下文分别说明。
- **保留程序协议。** 不把界面译文写进工具标识、枚举值或模型提示词。汉化版另有 Windows 后台窗口、自动续跑、上下文估算和兼容网关等行为调整。长任务可能重试更多次，也可能增加调用费用。详见[行为补丁与取舍](docs/patches.md)。

## 从源码构建 19.9.1

需要 Windows x64、Git、Node.js 20 或更新版本及 `curl`。不需要克隆上游源码。

```powershell
git clone https://github.com/Twelve-eight/omp-zh.git
cd omp-zh
node scripts/fetch-upstream.js 19.9.1
npm test
node build.js 19.9.1
node verify.js 19.9.1
node scripts/check-overtranslation.js 19.9.1
.\work\omp-zh-1991.exe --help
```

产物在 `work/omp-zh-1991.exe`。构建会校验官方输入文件；本地化后文件内容已变，不带上游数字签名。发布包请以对应 Release 的摘要为准。

## 参与维护

遇到错译或按键提示不符，请附上**版本号、进入界面的步骤、原文及实际动作**。截图请先遮盖密钥、账户和项目路径。安全问题请按 [安全政策](SECURITY.md) 反馈。

[贡献指南](CONTRIBUTING.md) · [词典与语境规则](docs/dictionary.md) · [适配新版](docs/updating.md) · [打包原理](docs/architecture.md)

本项目与上游官方无隶属关系。汉化代码采用 [MIT](LICENSE) 许可；上游作品的权利归原作者所有。
