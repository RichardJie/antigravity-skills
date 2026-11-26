---
name: fast-computer-use
description: High-speed desktop and mobile Computer Use execution protocol combining Windows-MCP, Mobile-MCP, fused act-and-observe calls, semantic action chunking, and visual token compression. Activate whenever controlling Windows desktop GUI applications, Android emulators, or mobile devices.
---

# Fast Computer Use Skill (Windows Desktop + Android/Mobile)

Use this skill whenever operating local Windows desktop GUI software or Android/iOS emulators and devices so every step remains **100% model-decided** while eliminating multi-turn GUI latency.

---

## 1. Channel Routing (Pick the Right Surface First)

1. **Websites & Web Apps (`http/https`, `localhost`)**:
   - Delegate directly to the built-in **`browser` subagent** (do NOT click a desktop browser window via OS mouse simulation unless specifically testing browser chrome).
2. **Android Emulators & Mobile Devices**:
   - Use **`mobile-mcp`** (`call_mcp_tool` with `ServerName: "mobile-mcp"`).
   - Call `mobile_list_available_devices` once at the start of a session to obtain the exact `device` identifier (e.g., `"Pixel_8_API_35"`, rather than assuming the raw `emulator-5554` ADB serial unless listed).
   - **Key advantage**: Sends input directly via `adb` / `mobilecli` with zero interference on the host Windows mouse/keyboard focus, working even when the emulator window is occluded or minimized.
3. **Windows Desktop Native / Electron / Win32 Apps**:
   - Use **`windows-mcp`** (`call_mcp_tool` with `ServerName: "windows-mcp"`).
   - Inspect tool schemas in `<appDataDir>/mcp/windows-mcp/` before the first call.
   - Requires an unlocked interactive Windows desktop session. When launching known executables, prefer `App` with `mode="launch_executable"` (e.g., `calc.exe`) over fuzzy window-title matching.

---

## 2. Four Core Speed Rules (Eliminate the 30s/Click Bottleneck)

### Rule 1: Fused Act-and-Observe (1 Turn Instead of 2)
Never spend two separate LLM turns doing *"Turn 1: click -> Turn 2: take screenshot"*.
- **On `mobile-mcp`**: Always use **`mobile_batch_commands`** and append `{"name": "delay", "arguments": {"milliseconds": 400}}` followed by `{"name": "mobile_take_screenshot", "arguments": {}}` (or `listElementsAtEnd: true` for standard native XML views) as the final step of the batch. One tool call executes your decision **and** returns the updated screen!
- **On `windows-mcp`**: Prefer `Snapshot` (`use_vision=false`, ~350 ms) when interacting with standard Windows controls, or `Screenshot` (~120 ms warm `dxcam`) with `region=[left, top, right, bottom]` scoped to the target window instead of capturing a full multi-monitor desktop.

### Rule 2: Semantic Action Chunking (Batch 1 Complete Intent per Turn)
Every action must be decided by the model from observed state—never write blind infinite loops—but **group deterministic sub-steps of one intent into a single call**:
- *Slow (anti-pattern)*: Click input box -> wait 1 turn -> type text -> wait 1 turn -> click Submit -> wait 1 turn (3 LLM round-trips).
- *Fast (Action Chunking)*: Inspect the screen once, then in a single `mobile_batch_commands` (or chained `windows-mcp` calls) execute: `click input -> type text -> click Submit -> delay -> take screenshot` (1 LLM round-trip, **2×–4× faster**).
- **Hard boundary**: Stop a batch immediately at any point where the next UI state is unpredictable (e.g., dynamic search results, async network load, dialog branch, or game RNG).

### Rule 3: Coordinate Scaling & Precision (Zero Misclick Retries)
A single misclick doubles turn latency. Always verify coordinate space before clicking:
- **`mobile-mcp`**: `mobile_take_screenshot` compresses high-DPI frames (~68 KB JPEG) and returns an explicit scale multiplier in text (e.g., `multiply x by 1.563, y by 1.562`). Always multiply visual coordinates read from the screenshot by the reported scale factors before calling `mobile_click_on_screen_at_coordinates`.
- **`windows-mcp`**: Setting `WINDOWS_MCP_SCREENSHOT_SCALE=0.5` halves image dimensions for fast vision encoding while `Snapshot` reports logical desktop coordinates (`DisplayInventory` reports DPI scale). Prefer `Snapshot` element bounds for standard UI controls, and scoped `region` screenshots for custom-rendered canvases.
- **WebView / Canvas / Game Surfaces**: Accessibility trees (`Snapshot` / `mobile_list_elements_on_screen`) only expose the outer container on Canvas/WebGL/Unity/WebView games. Skip accessibility tree queries on game canvases and rely directly on compressed screenshots + scaled coordinates.

### Rule 4: Concise Per-Step Reasoning & Model Tier Pairing
In interactive GUI loops, 70%+ of wall-clock time comes from verbose chain-of-thought on routine clicks:
- Keep per-step internal reasoning to **1–2 concise sentences** (*"Tap Confirm at (x, y), wait 400 ms, and capture next frame"*) unless diagnosing an unexpected screen state or planning multi-step strategy.
- When delegating GUI execution to subagents or `/swarm` workers, pair interactive executors with **`Low` or `Medium` reasoning tiers** for 2–4 s step latency, reserving `High` / `XHigh` tiers for upfront architecture planning and final visual QA auditing.
