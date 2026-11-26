# Antigravity Skills (`antigravity-skills`)

面向 **Google Antigravity**（同时兼容 Claude Code / Codex / Cursor 等支持 `SKILL.md` 与 MCP 的智能体客户端）的开源模块化增效工具箱：沉淀实战打磨的高效 `Skill` 指令集、多代理工作流协议与开箱即用的 `MCP` 调优模板。

Open-source modular skill pack, execution protocols, and tuned MCP configurations built to supercharge **Google Antigravity** and cross-harness coding agents.

---

## 📦 模块目录 (Modules)

仓库采用模块化演进结构，既可整包作为 Antigravity 插件挂载，也可按需单独挑取某个模块安装：

| 序号 | 模块名称 | 包含 Skill | 核心定位与能力 | 文档入口 |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Computer Use 极速操控模块** (`computer-use`) | [`fast-computer-use`](./skills/fast-computer-use/SKILL.md) | 结合 `windows-mcp` + `mobile-mcp` 的桌面与安卓双端 GUI 加速协议：通过**末步融合观察**、**语义动作分块（2～5 步连发）**、**0.5x 视觉压缩**与**低思考档位配对**，保持 100% 模型实时看图决策的同时将多步 GUI 操作提速 **2×～4×**，且操控安卓模拟器完全不抢物理鼠标。 | [模块详情与配置指南](./modules/computer-use/README.md) |
| *02+* | *持续扩展中...* | *Planned* | *后续将陆续合入更多 Antigravity 实战辅助 Skill、自动化巡检与多代理协作模块* | — |

---

## 🚀 快速安装 (Quick Start)

### 方式一：作为 Antigravity 插件整包安装（推荐）

直接克隆到 Antigravity 全局插件目录，`skills/` 下的所有模块会自动生效并可在 Customizations 面板一键启停：

```powershell
# Windows (PowerShell)
git clone https://github.com/RichardJie/antigravity-skills.git "$HOME\.gemini\config\plugins\antigravity-skills"
```

```bash
# macOS / Linux
git clone https://github.com/RichardJie/antigravity-skills.git ~/.gemini/config/plugins/antigravity-skills
```

### 方式二：仅按需安装单个 Skill 模块

如果你只需要其中的 `fast-computer-use` 模块，直接复制对应文件夹到全局 `skills` 目录即可：

```powershell
git clone https://github.com/RichardJie/antigravity-skills.git
Copy-Item -Recurse .\antigravity-skills\skills\fast-computer-use "$HOME\.gemini\config\skills\fast-computer-use"
```

> **配置底层 MCP 服务**：使用 `fast-computer-use` 操控桌面或安卓设备前，请参照 [modules/computer-use/README.md](./modules/computer-use/README.md) 与 [mcp_config.example.json](./modules/computer-use/mcp_config.example.json) 将 `windows-mcp` / `mobile-mcp` 合入你的 `~/.gemini/config/mcp_config.json`。

---

## 🗂️ 仓库结构 (Repository Layout)

```text
antigravity-skills/
├── plugin.json                              # Antigravity 原生插件清单
├── assets/
│   └── logo.svg                             # 插件面板图标
├── skills/                                  # 标准 SKILL.md 技能集合（自动被 Antigravity 发现）
│   └── fast-computer-use/
│       └── SKILL.md                         # [模块 01] 桌面 + 移动端高速 GUI 操控协议
├── modules/                                 # 各模块配套的深度文档、脚本与脱敏配置模板
│   └── computer-use/
│       ├── README.md                        # Computer Use 安装、调优参数解析与对比基准
│       └── mcp_config.example.json          # windows-mcp + mobile-mcp 零冷启动配置模板
├── LICENSE                                  # MIT License
└── README.md
```

---

## 📄 License

本项目基于 [MIT License](./LICENSE) 开源。
