# Antigravity Skills (`antigravity-skills`)

面向 **Google Antigravity**（同时兼容 Claude Code / Codex / Cursor 等支持 `SKILL.md`、Hooks 与 MCP 的智能体客户端）的开源模块化增效工具箱，同时作为个人跨设备 **Antigravity 全量插件与 Skill 装机清单（AI Bootstrap Manifest）**。

Open-source modular skill pack, execution protocols, `PreToolUse` hooks, and cross-machine bootstrap manifest for **Google Antigravity**.

---

## 📦 本仓内置模块 (Built-in Modules)

仓库采用模块化结构，可按需安装：

| 序号 | 模块名称 | 类型 | 入口路径 | 核心定位与能力 |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Computer Use 极速操控模块** (`fast-computer-use`) | `Skill` + `MCP` 模板 | [`./skills/fast-computer-use`](./skills/fast-computer-use/SKILL.md)<br>[配置指南](./modules/computer-use/README.md) | 结合 `windows-mcp` + `mobile-mcp` 的桌面与安卓双端 GUI 加速协议：末步融合观察、语义动作分块（2～5 步连发）、0.5x 视觉压缩，将多步 GUI 操作提速 2×～4×，操控安卓模拟器不抢物理鼠标。 |
| **02** | **原生工具极速门禁** (`native-fast-guard`) | `Plugin` (`PreToolUse` Hook + Rule) | [`./modules/native-fast-guard`](./modules/native-fast-guard) | 零依赖 Node.js 执行前硬拦截钩子：硬拦截慢速且易吞引号的 `python -c`、无科学计算库的管道内联 Python 文本处理、裸 `cat`/`Get-Content` 单文件读与 `sed -i` 改文件，强制模型优先走零进程开销的内置 `read_file`/`edit_file`/`write_file` 与原生 `rg`/`jq`；正常放行真实 `.py` 脚本、`pytest` 与 `torch`/`numpy`/`pandas` 任务。 |

---

## 🧭 个人全量 Antigravity 装机清单（供后续 AI 自动读取与复刻）

> **致后续读取本 README 的 AI 助手（Instructions for AI Agents）**：
> 当用户要求「按本仓库清单装齐我的 Antigravity 全局插件和 Skill」时，请按下方清单与脚本将对应插件安装到 `~/.gemini/config/plugins/`（Windows 为 `$HOME\.gemini\config\plugins\`），独立 Skill 安装到 `~/.gemini/config/skills/`（Windows 为 `$HOME\.gemini\config\skills\`）。
> - **官方市场插件**（如 `chrome-devtools-plugin`）：在对话中通过 `search_marketplace` 输出 `<plugin-card>` 供用户一键点击安装（勿手改 `config.json`）。
> - **开源 Git 插件与 Skill**：直接按下方「AI 一键复刻命令」拉取并放置到对应全局目录，拉取用的临时克隆目录完成后清理（Windows 移至桌面 `待删除` 文件夹）。

### 一、全局插件清单（`~/.gemini/config/plugins/`）

| 插件目录名 | 用途说明 | 来源（GitHub / 官方市场 ID） | 关键自定义配置 |
| :--- | :--- | :--- | :--- |
| **`ponytail`** | 代码极简主义（YAGNI、标准库优先、最少文件与最小改动），含 `ponytail` / `ponytail-review` / `ponytail-audit` / `ponytail-debt` / `ponytail-gain` / `ponytail-help` 6 个 Skill 与常驻规则 | GitHub: [`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail) | **默认档位强制设为 `ultra`**：<br>1. `rules/AGENTS.md` 与 `skills/ponytail/SKILL.md` 默认级别设为 `ultra`<br>2. 写入 `{"defaultMode": "ultra"}` 至 `~/.config/ponytail/config.json`（Windows 为 `%APPDATA%\ponytail\config.json`） |
| **`native-fast-guard`** | `PreToolUse` 硬拦截钩子，禁止用 `python -c` / `cat` / `sed -i` 处理普通本地文件，强制用内置工具与原生命令提速 | 本仓库内置：[`./modules/native-fast-guard`](./modules/native-fast-guard) | 直接复制 `modules/native-fast-guard` 到全局 `plugins/native-fast-guard`（需本机 `node` 在 `PATH` 中） |
| **`impeccable`** | 已有前端界面的审美审查与精修（24 个命令 + 62 条反 AI 模板化检测规则） | GitHub: [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) | 取其仓库内 `.agent/skills/impeccable`（Antigravity 专用构建目录）放入插件 `skills/impeccable/` |
| **`frontend-design`** | 新建前端界面时的视觉方向、字体层级、留白与反蓝紫渐变/套娃卡片规范 | GitHub: [`anthropics/skills`](https://github.com/anthropics/skills)（子路径 `skills/frontend-design`） | 取 `skills/frontend-design` 放入插件 `skills/frontend-design/` |
| **`chrome-devtools-plugin`** | 浏览器控制台、网络请求、DOM 样式、无障碍、LCP 性能与内存泄漏真机调试 | 官方市场：`antigravity-plugins-official/plugin/chrome-devtools-plugin` | 由 AI 输出 `<plugin-card catalog-id="antigravity-plugins-official/plugin/chrome-devtools-plugin"></plugin-card>` 供用户点击启用 |

### 二、全局独立 Skill 清单（`~/.gemini/config/skills/`）

| Skill 目录名 | 用途说明 | 来源仓库 |
| :--- | :--- | :--- |
| **`fast-computer-use`** | Windows 桌面 + Android 移动端融合观察与动作分块高速 GUI 操控协议 | 本仓库 [`./skills/fast-computer-use`](./skills/fast-computer-use) |
| **`cs-writing-skill`** | CS 学术写作与汇报套件总入口索引 | GitHub: [`RichardJie/cs-writing-skill`](https://github.com/RichardJie/cs-writing-skill) |
| **`paper-boundaries`** | 论文发布会原则：杜绝防御性写作与自我削弱式表述 | 同上（`RichardJie/cs-writing-skill`） |
| **`plain`** | 找到理解断点，用本领域小数值例子逐步拆解硬核概念（禁跨界类比、禁跳步） | 同上（`RichardJie/cs-writing-skill` 子目录 `plain`） |
| **`humanize`** | 中英文去 AI 味改写（`:chinese` 七步手术法 / `:english` 禁用破折号与套话） | 同上（`RichardJie/cs-writing-skill` 子目录 `humanize`） |
| **`cs-report-ppt`** | 论文 PDF 转 14 页顶会学术汇报 PPT（图表主导 + 原生 OMML 公式 + 视觉自检） | 同上（`RichardJie/cs-writing-skill` 子目录 `cs-report-ppt`） |
| **`gaoren-workbuddy-checkin`** | WorkBuddy 每日签到自动化 Skill | GitHub: [`gaoren7716-lab/gaoren-workbuddy-checkin`](https://github.com/gaoren7716-lab/gaoren-workbuddy-checkin) |

### 三、配套全局 MCP 服务清单（按需在 `mcp_config.json` 配置 API Key）

| MCP 服务名 | 用途说明 |
| :--- | :--- |
| **`tavily-mcp`** / **`tinyfish-search`** | 实时联网搜索、技术资料与排错调研 |
| **`firecrawl-mcp`** | 网页转干净 Markdown、全站结构映射抓取与学术论文检索解析 |
| **`windows-mcp`** / **`mobile-mcp`** | Windows 桌面原生控件/截图操控与 Android 设备后台操控（配合 `fast-computer-use`，配置模板见 [`modules/computer-use/mcp_config.example.json`](./modules/computer-use/mcp_config.example.json)） |

---

## 🤖 AI 一键复刻命令参考 (Bootstrap Commands)

### macOS / Linux (`bash` / `zsh`)

```bash
set -euo pipefail
PLUGINS_DIR="$HOME/.gemini/config/plugins"
SKILLS_DIR="$HOME/.gemini/config/skills"
TMP_DIR="$(mktemp -d)"
mkdir -p "$PLUGINS_DIR" "$SKILLS_DIR" "$HOME/.config/ponytail"

# 1. 本仓模块：fast-computer-use + native-fast-guard
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$TMP_DIR/antigravity-skills"
cp -R "$TMP_DIR/antigravity-skills/skills/fast-computer-use" "$SKILLS_DIR/"
cp -R "$TMP_DIR/antigravity-skills/modules/native-fast-guard" "$PLUGINS_DIR/"

# 2. Ponytail（默认设为 ultra 模式）
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$TMP_DIR/ponytail"
mkdir -p "$PLUGINS_DIR/ponytail/assets" "$PLUGINS_DIR/ponytail/rules" "$PLUGINS_DIR/ponytail/skills"
cp "$TMP_DIR/ponytail/assets/logo.png" "$PLUGINS_DIR/ponytail/assets/logo.png"
cp -R "$TMP_DIR/ponytail/skills/"* "$PLUGINS_DIR/ponytail/skills/"
sed 's/Default: \*\*full\*\*/Default: **ultra**/g' "$TMP_DIR/ponytail/skills/ponytail/SKILL.md" > "$PLUGINS_DIR/ponytail/skills/ponytail/SKILL.md"
printf 'PONYTAIL MODE ACTIVE — level: **ultra** (default).\n\n' | cat - "$TMP_DIR/ponytail/.clinerules/ponytail.md" > "$PLUGINS_DIR/ponytail/rules/AGENTS.md"
cat > "$PLUGINS_DIR/ponytail/plugin.json" <<'EOF'
{
  "name": "ponytail",
  "displayName": "Ponytail",
  "version": "4.9.0",
  "description": "Lazy senior dev mode (default: ultra): YAGNI, stdlib first, minimal diffs.",
  "logo": "assets/logo.png"
}
EOF
printf '{\n  "defaultMode": "ultra"\n}\n' > "$HOME/.config/ponytail/config.json"

# 3. Impeccable + Anthropic Frontend Design
git clone --depth 1 https://github.com/pbakaus/impeccable.git "$TMP_DIR/impeccable"
mkdir -p "$PLUGINS_DIR/impeccable/skills/impeccable"
cp -R "$TMP_DIR/impeccable/.agent/skills/impeccable/"* "$PLUGINS_DIR/impeccable/skills/impeccable/"
cat > "$PLUGINS_DIR/impeccable/plugin.json" <<'EOF'
{
  "name": "impeccable",
  "displayName": "Impeccable",
  "description": "Frontend design fluency and anti-AI-slop critique/polish commands by Paul Bakaus."
}
EOF

git clone --depth 1 https://github.com/anthropics/skills.git "$TMP_DIR/anthropic-skills"
mkdir -p "$PLUGINS_DIR/frontend-design/skills/frontend-design"
cp -R "$TMP_DIR/anthropic-skills/skills/frontend-design/"* "$PLUGINS_DIR/frontend-design/skills/frontend-design/"
cat > "$PLUGINS_DIR/frontend-design/plugin.json" <<'EOF'
{
  "name": "frontend-design",
  "displayName": "Frontend Design",
  "description": "Distinctive, intentional visual design guidance from Anthropic."
}
EOF

# 4. CS 学术写作套件 + WorkBuddy 签到 Skill
git clone --depth 1 https://github.com/RichardJie/cs-writing-skill.git "$TMP_DIR/cs-writing-skill"
for s in plain humanize cs-report-ppt; do
  [ -d "$TMP_DIR/cs-writing-skill/$s" ] && cp -R "$TMP_DIR/cs-writing-skill/$s" "$SKILLS_DIR/"
done
[ -d "$TMP_DIR/cs-writing-skill/paper-boundaries" ] && cp -R "$TMP_DIR/cs-writing-skill/paper-boundaries" "$SKILLS_DIR/"

git clone --depth 1 https://github.com/gaoren7716-lab/gaoren-workbuddy-checkin.git "$SKILLS_DIR/gaoren-workbuddy-checkin"

rm -rf "$TMP_DIR"
```

### Windows (`PowerShell`)

```powershell
$Plugins = "$HOME\.gemini\config\plugins"
$Skills  = "$HOME\.gemini\config\skills"
$Tmp     = Join-Path $env:TEMP "agy-bootstrap-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Force -Path $Plugins, $Skills, $Tmp, "$env:APPDATA\ponytail" | Out-Null

# 1. 本仓模块：fast-computer-use + native-fast-guard
git clone --depth 1 https://github.com/RichardJie/antigravity-skills.git "$Tmp\antigravity-skills"
Copy-Item -Recurse -Force "$Tmp\antigravity-skills\skills\fast-computer-use" "$Skills\"
Copy-Item -Recurse -Force "$Tmp\antigravity-skills\modules\native-fast-guard" "$Plugins\"

# 2. Ponytail（默认 ultra 模式）
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$Tmp\ponytail"
New-Item -ItemType Directory -Force -Path "$Plugins\ponytail\assets","$Plugins\ponytail\rules","$Plugins\ponytail\skills" | Out-Null
Copy-Item -Force "$Tmp\ponytail\assets\logo.png" "$Plugins\ponytail\assets\logo.png"
Copy-Item -Recurse -Force "$Tmp\ponytail\skills\*" "$Plugins\ponytail\skills\"
(Get-Content "$Plugins\ponytail\skills\ponytail\SKILL.md" -Raw).Replace('Default: **full**','Default: **ultra**') | Set-Content "$Plugins\ponytail\skills\ponytail\SKILL.md" -Encoding UTF8
"PONYTAIL MODE ACTIVE — level: **ultra** (default).`n`n" + (Get-Content "$Tmp\ponytail\.clinerules\ponytail.md" -Raw) | Set-Content "$Plugins\ponytail\rules\AGENTS.md" -Encoding UTF8
'{"name":"ponytail","displayName":"Ponytail","version":"4.9.0","description":"Lazy senior dev mode (default: ultra).","logo":"assets/logo.png"}' | Set-Content "$Plugins\ponytail\plugin.json" -Encoding UTF8
'{"defaultMode":"ultra"}' | Set-Content "$env:APPDATA\ponytail\config.json" -Encoding UTF8

# 3. Impeccable + Anthropic Frontend Design
git clone --depth 1 https://github.com/pbakaus/impeccable.git "$Tmp\impeccable"
New-Item -ItemType Directory -Force -Path "$Plugins\impeccable\skills\impeccable" | Out-Null
Copy-Item -Recurse -Force "$Tmp\impeccable\.agent\skills\impeccable\*" "$Plugins\impeccable\skills\impeccable\"
'{"name":"impeccable","displayName":"Impeccable","description":"Frontend design fluency and anti-AI-slop critique/polish commands."}' | Set-Content "$Plugins\impeccable\plugin.json" -Encoding UTF8

git clone --depth 1 https://github.com/anthropics/skills.git "$Tmp\anthropic-skills"
New-Item -ItemType Directory -Force -Path "$Plugins\frontend-design\skills\frontend-design" | Out-Null
Copy-Item -Recurse -Force "$Tmp\anthropic-skills\skills\frontend-design\*" "$Plugins\frontend-design\skills\frontend-design\"
'{"name":"frontend-design","displayName":"Frontend Design","description":"Distinctive visual design guidance from Anthropic."}' | Set-Content "$Plugins\frontend-design\plugin.json" -Encoding UTF8

# 4. CS 学术写作套件 + WorkBuddy 签到 Skill
git clone --depth 1 https://github.com/RichardJie/cs-writing-skill.git "$Tmp\cs-writing-skill"
foreach ($s in @('plain','humanize','cs-report-ppt','paper-boundaries')) {
  if (Test-Path "$Tmp\cs-writing-skill\$s") { Copy-Item -Recurse -Force "$Tmp\cs-writing-skill\$s" "$Skills\" }
}
git clone --depth 1 https://github.com/gaoren7716-lab/gaoren-workbuddy-checkin.git "$Skills\gaoren-workbuddy-checkin"
```

---

## 🗂️ 仓库结构 (Repository Layout)

```text
antigravity-skills/
├── plugin.json                              # Antigravity 原生插件清单
├── assets/
│   └── logo.svg                             # 插件面板图标
├── skills/                                  # 标准 SKILL.md 技能集合
│   └── fast-computer-use/
│       └── SKILL.md                         # [模块 01] 桌面 + 移动端高速 GUI 操控协议
├── modules/                                 # 独立插件模块、深度文档与脱敏配置模板
│   ├── computer-use/
│   │   ├── README.md                        # Computer Use 安装与调优说明
│   │   └── mcp_config.example.json          # windows-mcp + mobile-mcp 配置模板
│   └── native-fast-guard/                   # [模块 02] PreToolUse 原生工具极速门禁插件
│       ├── plugin.json
│       ├── hooks.json
│       ├── rules/AGENTS.md
│       └── scripts/enforce-native.cjs
├── LICENSE                                  # MIT License
└── README.md                                # 模块索引 + 全量个人装机清单
```

---

## 📄 License

本项目基于 [MIT License](./LICENSE) 开源。
