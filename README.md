# Antigravity Skills (`antigravity-skills`)

面向 Google Antigravity（兼容 Claude Code / Codex / Cursor）的轻量化模块化插件仓，聚焦零膨胀上下文与低延迟工具执行，同时提供精简版全局装机清单。

## 内置插件模块 (`plugins/`)

所有内置模块统一位于 `plugins/` 目录，支持按需单个复制，也可在 `~/.gemini/config/plugins.json` 中零拷贝挂载整个 `plugins/` 目录：

| 模块 | 目录 | 类型 | 职责与核心设计 |
| :--- | :--- | :--- | :--- |
| **`fast-computer-use`** | [`plugins/fast-computer-use`](./plugins/fast-computer-use) | Plugin (`Skill` + MCP 模板) | 结合 `windows-mcp` 与 `mobile-mcp` 的桌面与安卓 GUI 执行协议：末步融合截图、2–5 步动作分块、0.5x 视觉缩放与低延迟推理配对；按需加载，零常驻规则开销（[配置指南](./plugins/fast-computer-use/README.md)）。 |
| **`native-fast-guard`** | [`plugins/native-fast-guard`](./plugins/native-fast-guard) | Plugin (`PreToolUse` Hook + 精简规则) | 零依赖 Node.js 执行前拦截钩子（`< 10 ms`），支持 Antigravity 与 Claude Code：拦截 `python -c`、无科学计算库的管道内联 Python、`sed -i`/`perl -i`、裸 `cat` 读文件（Windows 下追加 `type`/`Get-Content`/`gc`，macOS/Linux 放行 POSIX `type` 与 `gc`）及纯 `cat <<EOF > file`；正常放行 `.py` 脚本、`pytest` 及 `torch`/`numpy`/`pandas`。 |

### 可选单进程合并钩子（降低串行冷启动）

Antigravity 会对同一事件下的多个插件 `PreToolUse` 钩子同步串行执行。如果同时启用了 `native-fast-guard` 与 [`cs-research-skill`](https://github.com/RichardJie/cs-research-skill) 的 `cs-experiment`、`cs-writing`，每次 `run_command` 会串行启动 3 个 Node.js 进程。可用 [`scripts/unified-pretool-guard.cjs`](./scripts/unified-pretool-guard.cjs) 作为单一入口在 1 个进程内按工具名分发全部三个检查模块，或将科研类插件放在项目级 `.agents/plugins/` 按工作区启用。

---

## 轻量化开发装机清单（反臃肿配置）

原则：控制每轮常驻规则在极小配额内，避免技能描述碰撞与重复安装。

### 1. 全局插件清单（`~/.gemini/config/plugins/`）

| 插件目录名 | 来源 | 精简配置说明 |
| :--- | :--- | :--- |
| **`fast-computer-use`** | 本仓 [`plugins/fast-computer-use`](./plugins/fast-computer-use) | 仅按需加载 `SKILL.md`（~1,300 tok），零常驻上下文 |
| **`native-fast-guard`** | 本仓 [`plugins/native-fast-guard`](./plugins/native-fast-guard) | 5 行常驻规则（~150 tok）+ `< 10 ms` 跨平台钩子 |
| **`ponytail`** | GitHub: [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail) | 仅保留高频 `ponytail` + `ponytail-review`（裁剪低频 `debt`/`gain`/`help`/`audit` 减少目录噪音）；规则限定作用于代码与配置任务，非编码纯写作/问答免附末尾风险行；`~/.config/ponytail/config.json` 设为 `{"defaultMode":"ultra"}` |
| **`impeccable`**（或 **`frontend-design`**，按需二选一） | [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) / [`anthropics/skills`](https://github.com/anthropics/skills) | 避免同时全局挂载两个触发词高度重叠的前端设计 Skill；日常偏重构与审计装 `impeccable`，偏从零新建视觉定调装 `frontend-design` |
| **`chrome-devtools-plugin`** | 官方市场 `antigravity-plugins-official/plugin/chrome-devtools-plugin` | 在对话中通过 `search_marketplace` 卡片一键启用，勿手改 `config.json` |

### 2. 配套 MCP 服务（按需配置于 `mcp_config.json`）

- 联网检索与文档抓取：`tavily-mcp`、`tinyfish-search`、`firecrawl-mcp`
- 桌面与移动端 GUI 操控：`windows-mcp`、`mobile-mcp`（模板见 [`plugins/fast-computer-use/mcp_config.example.json`](./plugins/fast-computer-use/mcp_config.example.json)）

---

## 一键安装与更新命令

### macOS / Linux (`bash` / `zsh`)

```bash
set -euo pipefail
PLUGINS_DIR="$HOME/.gemini/config/plugins"
TMP_DIR="$(mktemp -d)"
mkdir -p "$PLUGINS_DIR" "$HOME/.config/ponytail"

# 1. 安装/覆盖本仓两个插件（fast-computer-use + native-fast-guard）
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$TMP_DIR/antigravity-skills"
rm -rf "$PLUGINS_DIR/fast-computer-use" "$PLUGINS_DIR/native-fast-guard"
cp -R "$TMP_DIR/antigravity-skills/plugins/fast-computer-use" "$PLUGINS_DIR/"
cp -R "$TMP_DIR/antigravity-skills/plugins/native-fast-guard" "$PLUGINS_DIR/"

# 2. Ponytail 精简版（ultra 默认 + 仅保留核心 2 个 Skill + 规则限定编码任务）
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$TMP_DIR/ponytail"
rm -rf "$PLUGINS_DIR/ponytail"
mkdir -p "$PLUGINS_DIR/ponytail/assets" "$PLUGINS_DIR/ponytail/rules" "$PLUGINS_DIR/ponytail/skills"
cp "$TMP_DIR/ponytail/assets/logo.png" "$PLUGINS_DIR/ponytail/assets/logo.png"
cp -R "$TMP_DIR/ponytail/skills/ponytail" "$TMP_DIR/ponytail/skills/ponytail-review" "$PLUGINS_DIR/ponytail/skills/"
sed 's/Default: \*\*full\*\*/Default: **ultra**/g' "$TMP_DIR/ponytail/skills/ponytail/SKILL.md" > "$PLUGINS_DIR/ponytail/skills/ponytail/SKILL.md"
cat > "$PLUGINS_DIR/ponytail/rules/AGENTS.md" <<'EOF'
# Ponytail (`ultra`, coding tasks only)

Applies to coding, refactoring, debugging, and config edits (skip on pure prose/paper/Q&A tasks):
- Take the smallest change that fully solves the task: reuse existing code/stdlib/installed deps, delete before adding, skip unrequested options/wrappers/configs.
- Finish every caller, fixture, and one small test or assert check for new non-trivial logic.
- Never cut trust-boundary validation, data-loss guards, security, or explicit user requirements.
- End coding replies with 1 line noting what you skipped or did not verify.
EOF
cat > "$PLUGINS_DIR/ponytail/plugin.json" <<'EOF'
{
  "name": "ponytail",
  "displayName": "Ponytail",
  "version": "4.9.0",
  "description": "Lazy senior dev mode (ultra, coding-scoped): YAGNI, stdlib first, minimal diffs.",
  "logo": "assets/logo.png"
}
EOF
printf '{\n  "defaultMode": "ultra"\n}\n' > "$HOME/.config/ponytail/config.json"

# 3. 前端设计插件（默认装 impeccable，避免与 frontend-design 触发碰撞）
git clone --depth 1 https://github.com/pbakaus/impeccable.git "$TMP_DIR/impeccable"
rm -rf "$PLUGINS_DIR/impeccable"
mkdir -p "$PLUGINS_DIR/impeccable/skills/impeccable"
cp -R "$TMP_DIR/impeccable/.agent/skills/impeccable/"* "$PLUGINS_DIR/impeccable/skills/impeccable/"
cat > "$PLUGINS_DIR/impeccable/plugin.json" <<'EOF'
{
  "name": "impeccable",
  "displayName": "Impeccable",
  "description": "Frontend UI design, critique, and polish guidance by Paul Bakaus."
}
EOF

rm -rf "$TMP_DIR"
```

### Windows (`PowerShell`)

```powershell
$Plugins = "$HOME\.gemini\config\plugins"
$Tmp     = Join-Path $env:TEMP "agy-bootstrap-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Force -Path $Plugins, $Tmp, "$env:APPDATA\ponytail" | Out-Null

git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$Tmp\antigravity-skills"
Remove-Item -Recurse -Force "$Plugins\fast-computer-use","$Plugins\native-fast-guard" -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force "$Tmp\antigravity-skills\plugins\fast-computer-use" "$Plugins\"
Copy-Item -Recurse -Force "$Tmp\antigravity-skills\plugins\native-fast-guard" "$Plugins\"
'{"defaultMode":"ultra"}' | Set-Content "$env:APPDATA\ponytail\config.json" -Encoding UTF8
```

---

## 仓库结构

```text
antigravity-skills/
├── .claude-plugin/marketplace.json         # Claude Code 插件市场索引
├── assets/logo.svg                         # 仓库图标
├── plugins/
│   ├── fast-computer-use/                  # 桌面 + 移动端低延迟 GUI 插件
│   │   ├── plugin.json
│   │   ├── assets/logo.svg
│   │   ├── mcp_config.example.json
│   │   ├── README.md
│   │   └── skills/fast-computer-use/SKILL.md
│   └── native-fast-guard/                  # 跨平台 PreToolUse 极速门禁插件
│       ├── plugin.json
│       ├── hooks.json                      # Antigravity 钩子配置
│       ├── .claude-plugin/plugin.json      # Claude Code 清单
│       ├── hooks/hooks.json                # Claude Code 钩子配置
│       ├── rules/AGENTS.md                 # 5 行精简常驻规则
│       └── scripts/enforce-native.cjs      # < 10 ms 零依赖门禁脚本
├── scripts/
│   └── unified-pretool-guard.cjs           # 可选单进程合并钩子分发器
├── tests/
│   └── enforce-native.test.cjs             # 门禁单元测试
├── LICENSE
└── README.md
```

## 自检

```bash
node tests/enforce-native.test.cjs
```

## License

MIT License ([LICENSE](./LICENSE)).
