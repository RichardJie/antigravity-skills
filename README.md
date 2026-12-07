# Antigravity Skills (`antigravity-skills`)

面向 Google Antigravity（兼容 Claude Code / Codex / Cursor）的轻量化模块化插件套件，聚焦最小化总耗时、推理轮次、工具调用次数与过度工程化。安装本仓库插件集即一键包含 **`fast-computer-use`**、**`native-fast-guard`** 与完整版 **`ponytail`**。

## 内置插件套件 (`plugins/`)

所有内置插件统一位于 `plugins/` 目录，一键安装脚本会全部装入 `~/.gemini/config/plugins/`，也可按需单个复制或在 `~/.gemini/config/plugins.json` 中零拷贝挂载整个 `plugins/` 目录：

| 模块 | 目录 | 类型 | 职责与核心设计 |
| :--- | :--- | :--- | :--- |
| **`fast-computer-use`** | [`plugins/fast-computer-use`](./plugins/fast-computer-use) | Plugin (`Skill` + MCP 模板) | 结合 `windows-mcp` 与 `mobile-mcp` 的桌面与安卓 GUI 执行协议：末步融合截图、2–5 步动作分块、0.5x 视觉缩放与低延迟推理配对；按需加载，零常驻规则开销（[配置指南](./plugins/fast-computer-use/README.md)）。 |
| **`native-fast-guard`** | [`plugins/native-fast-guard`](./plugins/native-fast-guard) | Plugin (`PreToolUse` Hook + 精简规则) | 零依赖 Node.js 执行前门禁 + 执行效率规则（核心 JS 判定 `< 1 ms`，Node 进程启动实测 Windows 约 `65–110 ms`、Linux/macOS 约 `20–40 ms`），支持 Antigravity（正常放行返回 `decision: "allow"`，不覆盖既有权限策略）与 Claude Code：**仅高置信度拦截**用于普通文件/JSON/正则/目录操作的内联 Python、`sed -i`/`perl -i`、裸 `cat` 读文件（Windows 下追加 `type`/`Get-Content`/`gc`，放行 `-Wait`/`-Tail`）及纯 `cat <<EOF > file`，并禁止通过写临时 `.py` 绕过拦截；**默认放行**科学计算/CUDA/环境检测（如 `torch.cuda.is_available()`、`sys.executable`、`__version__`）、正式 `.py` 脚本、`pytest` 及用途不明确命令。配套常驻规则约束避免重复读未改文件、减少无意义复检与失败死循环、并行合并独立调用。 |
| **`ponytail`** | [`plugins/ponytail`](./plugins/ponytail) | Plugin (`6 Skills` + 常驻规则) | 完整内置 [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail)（v4.9.0，MIT 许可，保留原作者完整署名与全部 6 个命令：`/ponytail`、`/ponytail-review`、`/ponytail-audit`、`/ponytail-debt`、`/ponytail-gain`、`/ponytail-help`），默认档位 `ultra`：YAGNI、先删后增、优先复用与标准库，从源头杜绝简单需求的过度工程化。 |

### 可选单进程合并钩子（降低串行冷启动）

Antigravity 会对同一事件下的多个插件 `PreToolUse` 钩子同步串行执行。如果同时启用了 `native-fast-guard` 与 [`cs-research-skill`](https://github.com/RichardJie/cs-research-skill) 的 `cs-experiment`、`cs-writing`，每次 `run_command` 会串行启动 3 个 Node.js 进程。可用 [`scripts/unified-pretool-guard.cjs`](./scripts/unified-pretool-guard.cjs) 作为单一入口在 1 个进程内按逻辑模块去重分发（同一模块仅加载首个命中路径、异常加载向 `stderr` 告警、正常命令返回 `decision: "allow"`），或将科研类插件放在项目级 `.agents/plugins/` 按工作区启用。

---

## 一键安装（含完整 Ponytail）

### Windows (`PowerShell`)

```powershell
$Plugins = "$HOME\.gemini\config\plugins"
$Tmp     = Join-Path $env:TEMP "agy-bootstrap-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Force -Path $Plugins, $Tmp, "$env:APPDATA\ponytail" | Out-Null

# 一键安装本仓全部 3 个插件（fast-computer-use + native-fast-guard + 完整版 ponytail）
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$Tmp\antigravity-skills"
foreach ($name in @('fast-computer-use', 'native-fast-guard', 'ponytail')) {
  Remove-Item -Recurse -Force (Join-Path $Plugins $name) -ErrorAction SilentlyContinue
  Copy-Item -Recurse -Force (Join-Path "$Tmp\antigravity-skills\plugins" $name) $Plugins
}
'{"defaultMode":"ultra"}' | Set-Content "$env:APPDATA\ponytail\config.json" -Encoding UTF8
Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
```

### macOS / Linux (`bash` / `zsh`)

```bash
set -euo pipefail
PLUGINS_DIR="$HOME/.gemini/config/plugins"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
mkdir -p "$PLUGINS_DIR" "$HOME/.config/ponytail"

# 一键安装本仓全部 3 个插件（fast-computer-use + native-fast-guard + 完整版 ponytail）
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$TMP_DIR/antigravity-skills"
for name in fast-computer-use native-fast-guard ponytail; do
  rm -rf "$PLUGINS_DIR/$name"
  cp -R "$TMP_DIR/antigravity-skills/plugins/$name" "$PLUGINS_DIR/"
done
printf '{\n  "defaultMode": "ultra"\n}\n' > "$HOME/.config/ponytail/config.json"
```

### 可选配套扩展（按需安装）

| 扩展 | 来源 | 说明 |
| :--- | :--- | :--- |
| **`impeccable`**（或 `frontend-design` 二选一） | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) / [`anthropics/skills`](https://github.com/anthropics/skills) | 前端设计/审计 Skill，避免同时全局挂载两个触发词重叠的同类插件 |
| **`chrome-devtools-plugin`** | 官方市场 `antigravity-plugins-official/plugin/chrome-devtools-plugin` | 在对话中通过 `search_marketplace` 卡片一键启用，勿手改 `config.json` |
| **`rtk`**（互补外部 CLI） | [`rtk-ai/rtk`](https://github.com/rtk-ai/rtk) | 压缩 `git`/`test`/`build` 冗长终端输出，与 `native-fast-guard` + `ponytail` 互补不重叠 |
| **MCP 服务** | `mcp_config.json` | 联网检索/抓取：`tavily-mcp`、`tinyfish-search`、`firecrawl-mcp`；GUI 操控：`windows-mcp`、`mobile-mcp`（模板见 [`plugins/fast-computer-use/mcp_config.example.json`](./plugins/fast-computer-use/mcp_config.example.json)） |

---

## 仓库结构

```text
antigravity-skills/
├── .claude-plugin/marketplace.json         # Claude Code 套件市场索引（含全部 3 个插件）
├── assets/logo.svg                         # 仓库图标
├── plugins/
│   ├── fast-computer-use/                  # 桌面 + 移动端低延迟 GUI 插件
│   │   ├── plugin.json
│   │   ├── assets/logo.svg
│   │   ├── mcp_config.example.json
│   │   ├── README.md
│   │   └── skills/fast-computer-use/SKILL.md
│   ├── native-fast-guard/                  # 跨平台 PreToolUse 门禁 + 执行效率规则插件
│   │   ├── plugin.json
│   │   ├── hooks.json                      # Antigravity 钩子配置
│   │   ├── .claude-plugin/plugin.json      # Claude Code 清单
│   │   ├── hooks/hooks.json                # Claude Code 钩子配置
│   │   ├── rules/AGENTS.md                 # 精简常驻效率规则
│   │   └── scripts/enforce-native.cjs      # 零依赖门禁脚本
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
│   └── enforce-native.test.cjs             # 门禁与合并分发器单元测试
├── LICENSE
└── README.md
```

## 自检与校验

```bash
# 单元测试（门禁正则/引号/Windows 路径/decision:allow/合并分发器）
node tests/enforce-native.test.cjs

# Antigravity 插件结构校验（校验套件内全部 3 个插件）
agy plugin validate plugins/fast-computer-use
agy plugin validate plugins/native-fast-guard
agy plugin validate plugins/ponytail
```

## License

本仓库自研部分采用 MIT License（[LICENSE](./LICENSE)）；内置的 [`plugins/ponytail`](./plugins/ponytail) 来自 [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail)，同样遵循 MIT License（见 [`plugins/ponytail/LICENSE`](./plugins/ponytail/LICENSE)）。
