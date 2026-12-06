# Module 01: Fast Computer Use (`computer-use`)

低延迟、100% 模型实时决策的 **Windows 桌面 + Android 模拟器/真机** Computer Use 加速模块。

针对大模型操作 GUI 时常见的单步 20–30 秒瓶颈（点击一轮、截图一轮、冗长思考、全屏高清图编码），本模块通过 `windows-mcp` 与 `mobile-mcp` 双通道驱动配合 [`fast-computer-use`](./skills/fast-computer-use/SKILL.md) 执行协议，保持每一步由模型看图决策，将单步耗时压至 2–4 秒，多步确定性交互提速 2×–4×。

---

## 1. 架构与三端路由设计

| 目标界面类型 | 调度通道 | 核心优势 |
| :--- | :--- | :--- |
| **网页与本地 Web 服务 (`http/https`, `localhost`)** | Antigravity 内置 `browser` 子代理 | 原生 DOM 级控制与隔离沙箱，无需抢占系统鼠标 |
| **Android 模拟器 / 手机真机** | [`@mobilenext/mobile-mcp`](https://github.com/mobile-next/mobile-mcp) | 走 `adb` / `mobilecli` 底层注入，**零鼠标焦点抢占**（模拟器在后台或被遮挡照样操控），支持 `mobile_batch_commands` 批量连发 |
| **Windows 原生 / Win32 / Electron 桌面软件** | [`Windows-MCP`](https://github.com/CursorTouch/Windows-MCP) | `dxcam` 高速帧缓冲抓屏（~120 ms）+ UIAutomation 无障碍树（~350 ms），0.5x 视觉压缩大幅降低 ViT Token 开销 |

---

## 2. 四大核心加速机制

1. **末步融合观察（Fused Act-and-Observe）**  
   告别「第 1 轮发点击 -> 第 2 轮读截图」的双倍往返。在 `mobile_batch_commands` 末尾固定追加 `delay(400ms) + mobile_take_screenshot`，一次工具调用同时完成「执行动作 + 带回新画面」。
2. **语义动作分块（Semantic Action Chunking）**  
   在模型看清当前界面后，将同一意图下的 2～5 个确定性子动作（如：`点击输入框 -> 输入文本 -> 点击提交 -> 等待 400ms -> 截图`）合并为单次调用，遇到动态跳转或不确定分支立即停下重新观察。
3. **视觉压缩与坐标精确映射（Visual Token Compression & Scale Mapping）**  
   - `windows-mcp` 默认启用 `WINDOWS_MCP_SCREENSHOT_SCALE=0.5`（图像像素体积缩减 75%）与 `WINDOWS_MCP_MERGE_WORD_NODES=1`（精简 UI 树节点）。
   - `mobile-mcp` 自动下采样为轻量 JPEG（约 68 KB）并返回精确缩放倍率（如 `multiply x by 1.563`），零误点重试。
   - 针对 WebView / Unity / Canvas 游戏自动跳过无效的 UI 树查询，直走纯视觉帧 + 缩放坐标。
4. **精简推理与模型思考档位配对（Reasoning Tier Pairing）**  
   常规点击将内部思维链控制在 1～2 句以内；在 `/swarm` 或多代理编排中将 GUI 执行器固定在 `Low` / `Medium` 思考档位，把 `High` / `XHigh` 留给前期规划与最终视觉 QA。

---

## 3. 安装与配置指南

### 第一步：安装底层开源 MCP 驱动

```powershell
# 1. 安装 Windows-MCP（推荐使用 uv）
uv tool install windows-mcp

# 2. 全局安装 Mobile-MCP（需已安装 Node.js 与 Android SDK Platform-Tools）
npm install -g @mobilenext/mobile-mcp
```

> **提示**：直接调用全局安装后的二进制文件（`windows-mcp.exe` 与 `node.exe .../lib/index.js`），可彻底规避 Windows 下每次启动 `uvx` / `npx` 带来的 2～5 秒冷启动卡顿。

### 第二步：合并 MCP 配置

打开 `~/.gemini/config/mcp_config.json`（Windows 路径为 `C:\Users\<你的用户名>\.gemini\config\mcp_config.json`），参考 [mcp_config.example.json](./mcp_config.example.json) 将 `windows-mcp` 与 `mobile-mcp` 合入 `mcpServers` 字段，并把 `<YOUR_USERNAME>` 及 `ANDROID_HOME` 替换为你本机的实际路径。

**关键参数说明**：
- `--no-control --exclude-tools PowerShell,Registry`：禁用高风险系统注册表与重复 Shell 工具（Antigravity 自带终端工具更强更安全），最小化工具列表噪音。
- `WINDOWS_MCP_DISABLE_FLASH=1`：关闭截图边框闪烁，避免干扰视觉识别与日常使用。
- `WINDOWS_MCP_EXCLUDE_PROCESSES=Antigravity.exe,Code.exe`：排除编辑器自身窗口，防止模型误点宿主机 IDE。
- `MOBILECLI_PATH`：显式指定 `mobilecli-windows-amd64.exe` 绝对路径，防止工作目录切换时找不到驱动二进制。

### 第三步：启用 `fast-computer-use` Skill

- **插件安装**：将本仓库 [`plugins/fast-computer-use`](./) 复制到 `~/.gemini/config/plugins/fast-computer-use`，或在 `~/.gemini/config/plugins.json` 中挂载仓库的 `plugins/` 目录。
- **单 Skill 安装**：将 [`skills/fast-computer-use`](./skills/fast-computer-use) 复制到 `~/.gemini/config/skills/fast-computer-use`。
- **完整装机清单**：见仓库根目录 [README.md](../../README.md)。

---

## 4. 与 Codex 内置 Computer Use (`@oai/sky`) 的对比

| 对比维度 | Codex 内置 Computer Use (`@oai/sky`) | 本模块 (`windows-mcp` + `mobile-mcp` + `fast-computer-use`) |
| :--- | :--- | :--- |
| **多步执行速度** | 严格限制每轮仅允许 **1 个动作**，点击后强制清空状态重新截图思考 | 支持 **2～5 步动作分块 + 末步融合截图**，确定性流程减少 50%～75% 往返 |
| **窗口遮挡抓屏** | 基于 `Windows.Graphics.Capture` 句柄抓屏，窗口被遮挡仍可截取 | 基于 `dxcam` 桌面区域抓屏，操作桌面软件时需保持目标窗口可见 |
| **Android 模拟器 / 真机** | 当作普通桌面窗口处理，点击会**抢占宿主机物理鼠标焦点** | 走 `adb` / `mobilecli` 后台直连，**完全不碰物理鼠标**，最小化也能点 |
| **模型与宿主自由度** | 私有命名管道绑定在 Codex 客户端与 OpenAI 模型内 | 标准开源 MCP + Skill，无缝适配 **Gemini 4**、Claude、GPT 等任意模型 |
