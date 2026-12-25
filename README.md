# Antigravity Skills (`antigravity-skills`)

面向 Google Antigravity（兼容 Claude Code / Codex / Cursor）的轻量化模块化插件套件，聚焦最小化总耗时、推理轮次、工具调用次数与过度工程化。安装本仓库插件集即一键包含 **`fast-computer-use`**、**`native-fast-guard`** 与完整版 **`ponytail`**。

## 内置插件套件 (`plugins/`)

所有内置插件统一位于 `plugins/` 目录，一键安装脚本会全部装入 `~/.gemini/config/plugins/`，也可按需单个复制或在 `~/.gemini/config/plugins.json` 中零拷贝挂载整个 `plugins/` 目录：

| 模块 | 目录 | 类型 | 职责与核心设计 |
| :--- | :--- | :--- | :--- |
| **`fast-computer-use`** | [`plugins/fast-computer-use`](./plugins/fast-computer-use) | Plugin (`Skill` + MCP 模板) | 结合 `windows-mcp` 与 `mobile-mcp` 的桌面与安卓 GUI 执行协议：末步融合截图、2-5 步动作分块、0.5x 视觉缩放与低延迟推理配对；按需加载，零常驻规则开销（[配置指南](./plugins/fast-computer-use/README.md)）。 |
| **`native-fast-guard`** | [`plugins/native-fast-guard`](./plugins/native-fast-guard) | Plugin（**默认 `"enabled": true` 装好即启用硬拦截** + 精简常驻规则） | **v1.4.0 起出厂即启用三合一 `PreToolUse` 硬门禁 [`scripts/fast-exec-gate.cjs`](./plugins/native-fast-guard/scripts/fast-exec-gate.cjs)**（单次零依赖 Node 启动同时执行 3 层拦截）：1. `enforce-native` 硬拒普通单文件/简单 JSON/正则/目录类内联 `python -c`、`sed -i`/`perl -i`、裸读文件与纯 heredoc 覆写（自动放行科研/CUDA/环境检测、批量多文件处理循环、编码/二进制回退及正式 `.py` 脚本）；2. `dedup-guard` 跟踪每个文件多段已读区间（最多 16 段，`mtimeMs` 与 `size` 未变时禁止重读已覆盖区间），限制 `>4 KB` 文件在未修改前最多只允许 2 次 `<=200` 行碎片化小切片读取（第 3 次起强制一次读满 300-800 行窗口或先用 `rg` / `Select-String` 定位），并在无写文件/变更命令时硬拒 60s 内重复执行的只读命令；3. 检测到本机已安装 `rtk` 时自动通过 `overwrite` 把 `git`/`npm`/`pytest`/`cargo`/`docker`/`rg` 等 CLI 改写为 `rtk ...` 压缩输出（安全跳过 PowerShell 专有语法与 PS 5.1 不兼容的 `&&`/`||`）。 |
| **`ponytail`** | [`plugins/ponytail`](./plugins/ponytail) | Plugin (`6 Skills` + 常驻规则) | 完整内置 [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail)（v4.9.0，MIT 许可，保留原作者完整署名与全部 6 个命令：`/ponytail`、`/ponytail-review`、`/ponytail-audit`、`/ponytail-debt`、`/ponytail-gain`、`/ponytail-help`），默认档位 `ultra`：YAGNI、先删后增、优先复用与标准库，从源头杜绝简单需求的过度工程化。 |

### 硬拦截默认开启与旧版升级检查

> **重要**：**v1.4.0 起 `native-fast-guard` 装好即默认启用硬拦截**，[`plugins/native-fast-guard/hooks.json`](./plugins/native-fast-guard/hooks.json) 出厂已设为 `"enabled": true`，挂载三合一门禁 `node ./scripts/fast-exec-gate.cjs`（Matcher 为 `read_file|write_file|edit_file|run_command`）。

此前 v1.3.0 版本曾默认把 `hooks.json` 设为 `"enabled": false`（纯规则软提示模式）。在真实多步排障中，仅靠软规则容易出现被模型无视、重复读未改文件、碎片化分段读取同一大文件以及乱拉起 `python -c` 等问题。因此 v1.4.0 改为装好直接启用硬门禁：

1. **从 v1.3.0 及更早版本升级**：重新运行下方一键安装脚本覆盖 `~/.gemini/config/plugins/native-fast-guard`，并确认安装后的 `hooks.json` 中 `"enabled"` 为 `true` 且 `command` 指向 `node ./scripts/fast-exec-gate.cjs`（安装脚本末尾会自动打印核验结果）。
2. **生效时机**：写入或覆盖 `hooks.json` 后，重启 Antigravity 或新建会话即可自动加载生效。
3. **如确需临时关闭**：手动把 `~/.gemini/config/plugins/native-fast-guard/hooks.json` 中 `"enabled"` 改为 `false` 即可退回纯规则模式（0 ms 子进程开销）。

### 可选单进程合并钩子（降低串行冷启动）

Antigravity 会对同一事件下的多个插件 `PreToolUse` 钩子同步串行执行。如果同时启用了 `native-fast-guard` 与 [`cs-research-skill`](https://github.com/RichardJie/cs-research-skill) 的 `cs-experiment`、`cs-writing`，每次工具调用会串行启动多个 Node.js 进程。可用 [`scripts/unified-pretool-guard.cjs`](./scripts/unified-pretool-guard.cjs) 作为单一入口在 1 个进程内按逻辑模块去重分发（优先加载 `fast-exec-gate.cjs` 并回退兼容 `enforce-native.cjs`，保留 `overwrite` 改写字段，异常加载向 `stderr` 告警，正常放行返回 `decision: "allow"`），或将科研类插件放在项目级 `.agents/plugins/` 按工作区启用。

---

## 一键安装（装好即启用硬拦截 + 完整 Ponytail）

### Windows (`PowerShell`)

```powershell
$Plugins = "$HOME\.gemini\config\plugins"
$Tmp     = Join-Path $env:TEMP "agy-bootstrap-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Force -Path $Plugins, $Tmp, "$env:APPDATA\ponytail" | Out-Null

# 1. 一键安装本仓全部 3 个插件（fast-computer-use + native-fast-guard + 完整版 ponytail）
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$Tmp\antigravity-skills"
foreach ($name in @('fast-computer-use', 'native-fast-guard', 'ponytail')) {
  Remove-Item -Recurse -Force (Join-Path $Plugins $name) -ErrorAction SilentlyContinue
  Copy-Item -Recurse -Force (Join-Path "$Tmp\antigravity-skills\plugins" $name) $Plugins
}
'{"defaultMode":"ultra"}' | Set-Content "$env:APPDATA\ponytail\config.json" -Encoding UTF8
Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue

# 2. 核验 native-fast-guard 硬拦截已处于启用状态（enabled: true）
$hookCfg = Get-Content (Join-Path $Plugins "native-fast-guard\hooks.json") -Raw | ConvertFrom-Json
if ($hookCfg.'native-fast-guard'.enabled -ne $true) {
  throw "native-fast-guard hooks.json enabled is not true!"
}
Write-Output "[OK] native-fast-guard PreToolUse hard gate enabled: true (fast-exec-gate.cjs)"
```

如需同步启用 `rtk` 终端大输出自动压缩，可从 [`rtk-ai/rtk` Releases](https://github.com/rtk-ai/rtk/releases/latest) 下载 `rtk-x86_64-pc-windows-msvc.zip`，将 `rtk.exe` 解压放入 `$HOME\.local\bin\rtk.exe`（确保该目录在用户 `PATH` 中），无需额外配置，`fast-exec-gate.cjs` 会自动检测并生效。

### macOS / Linux (`bash` / `zsh`)

```bash
set -euo pipefail
PLUGINS_DIR="$HOME/.gemini/config/plugins"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
mkdir -p "$PLUGINS_DIR" "$HOME/.config/ponytail"

# 1. 一键安装本仓全部 3 个插件（fast-computer-use + native-fast-guard + 完整版 ponytail）
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$TMP_DIR/antigravity-skills"
for name in fast-computer-use native-fast-guard ponytail; do
  rm -rf "$PLUGINS_DIR/$name"
  cp -R "$TMP_DIR/antigravity-skills/plugins/$name" "$PLUGINS_DIR/"
done
printf '{\n  "defaultMode": "ultra"\n}\n' > "$HOME/.config/ponytail/config.json"

# 2. 核验 native-fast-guard 硬拦截已处于启用状态（enabled: true）
grep -q '"enabled"[[:space:]]*:[[:space:]]*true' "$PLUGINS_DIR/native-fast-guard/hooks.json"
echo "[OK] native-fast-guard PreToolUse hard gate enabled: true (fast-exec-gate.cjs)"
```

macOS / Linux 用户将 `rtk` 安装到 `~/.local/bin/rtk`、`/opt/homebrew/bin/rtk` 或任意 `PATH` 目录后，`fast-exec-gate.cjs` 同样会自动检测并透明改写支持的 CLI 命令。

### 可选配套扩展（按需安装）

| 扩展 | 来源 | 说明 |
| :--- | :--- | :--- |
| **`rtk`**（推荐搭配） | [`rtk-ai/rtk`](https://github.com/rtk-ai/rtk) | 压缩 `git`/`test`/`build` 冗长终端输出；安装到 `~/.local/bin` 或 `PATH` 后会被 `fast-exec-gate.cjs` 自动识别启用 |
| **`impeccable`**（或 `frontend-design` 二选一） | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) / [`anthropics/skills`](https://github.com/anthropics/skills) | 前端设计/审计 Skill，避免同时全局挂载两个触发词重叠的同类插件 |
| **`chrome-devtools-plugin`** | 官方市场 `antigravity-plugins-official/plugin/chrome-devtools-plugin` | 在对话中通过 `search_marketplace` 卡片一键启用，勿手改 `config.json` |
| **MCP 服务** | `mcp_config.json` | 联网检索/抓取：`tavily-mcp`、`tinyfish-search`、`firecrawl-mcp`；GUI 操控：`windows-mcp`、`mobile-mcp`（模板见 [`plugins/fast-computer-use/mcp_config.example.json`](./plugins/fast-computer-use/mcp_config.example.json)） |

---

## 仓库结构

```text
antigravity-skills/
├── .claude-plugin/marketplace.json         # Claude Code 套件市场索引（含全部 3 个插件，v1.4.0）
├── assets/logo.svg                         # 仓库图标
├── plugins/
│   ├── fast-computer-use/                  # 桌面 + 移动端低延迟 GUI 插件
│   │   ├── plugin.json
│   │   ├── assets/logo.svg
│   │   ├── mcp_config.example.json
│   │   ├── README.md
│   │   └── skills/fast-computer-use/SKILL.md
│   ├── native-fast-guard/                  # 跨平台三合一 PreToolUse 硬门禁 + 执行效率规则插件
│   │   ├── plugin.json
│   │   ├── hooks.json                      # Antigravity 钩子配置（默认 enabled: true）
│   │   ├── .claude-plugin/plugin.json      # Claude Code 清单
│   │   ├── hooks/hooks.json                # Claude Code 钩子配置
│   │   ├── rules/AGENTS.md                 # 精简常驻效率规则
│   │   └── scripts/
│   │       ├── fast-exec-gate.cjs          # 三合一门禁（enforce-native + dedup/微切片拦截 + rtk 自动改写）
│   │       └── enforce-native.cjs          # 慢速内联 Python / Shell 读写识别引擎
│   └── ponytail/                           # 完整内置 Ponytail 插件（MIT，by Dietrich Gebert）
│       ├── plugin.json
│       ├── LICENSE
│       ├── README.md
│       ├── assets/logo.png
│       ├── rules/AGENTS.md                 # 默认 ultra 档位规则
│       └── skills/                         # 完整 6 个 Skill（ponytail / review / audit / debt / gain / help）
├── scripts/
│   └── unified-pretool-guard.cjs           # 可选单进程合并钩子分发器
├── tests/
│   └── enforce-native.test.cjs             # 门禁、去重、微切片拦截与合并分发器单元测试
├── LICENSE
└── README.md
```

## 自检与校验

```bash
# 单元测试（门禁正则 / 多段去重 / 碎片化切片上限 / rtk 兼容 / 合并分发器）
node tests/enforce-native.test.cjs

# Antigravity 插件结构校验（校验套件内全部 3 个插件）
agy plugin validate plugins/fast-computer-use
agy plugin validate plugins/native-fast-guard
agy plugin validate plugins/ponytail
```

## License

本仓库自研部分采用 MIT License（[LICENSE](./LICENSE)）；内置的 [`plugins/ponytail`](./plugins/ponytail) 来自 [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail)，同样遵循 MIT License（见 [`plugins/ponytail/LICENSE`](./plugins/ponytail/LICENSE)）。
