[简体中文](README.md) | **English**

# ⚡ Antigravity Turbo

[![Platform: macOS 15+ Apple Silicon](https://img.shields.io/badge/macOS-15%2B%20(Apple%20Silicon)-000000?logo=apple&logoColor=white)](#requirements)
[![Zero Proxy](https://img.shields.io/badge/Security-Zero%20Proxy%20%7C%20Official%20App-10B981)](#security--compliance-why-this-is-not-a-reverse-proxy)
[![Dual-Core Async](https://img.shields.io/badge/Engine-Zero--Slash%20Router%20%2B%204--Slot%20Async-3B82F6)](#whats-new-vs-upstream-geminidock)
[![Bilingual Sidebar](https://img.shields.io/badge/Sidebar-Auto%20ZH%2FEN%20Task%20Kanban-8B5CF6)](#bilingual-sidebar-task-kanban)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Follow on X](https://img.shields.io/badge/X-@Keep__Liu-000000?logo=x&logoColor=white)](https://x.com/Keep_Liu)

> **Turn Antigravity (Foreground Presentation CPU) + Local Gemini App (4-Slot Background GPU Pool) into a zero-friction, self-routing dual-core powerhouse.**
> Forget manual `/ga` slash commands. Offload heavy codebase scans, deep web research, refactoring, and unit tests asynchronously while Antigravity stays 100% responsive on foreground UI & verification — plus an **auto-updating Chinese/English sidebar task kanban** and **curated Antigravity productivity rules**.

> [!NOTE]
> **Upstream Attribution**: Built upon and extending **[hejingzhouai/geminidock](https://github.com/hejingzhouai/geminidock)** (MIT License; see [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md)). Antigravity Turbo adds zero-slash `PreInvocation` auto-routing, non-blocking multi-slot async MCP (`dispatch_async` / `collect` / `stats`), bilingual sidebar kanban, modular productivity rules, and one-sentence AI-assisted installation.

---

## 🤖 Fastest Setup: Paste One Sentence into Antigravity

Skip reading long manuals. Copy and send this single prompt to **Antigravity** — it will clone, compile, configure MCP & plugins, run diagnostics, and only walk you through the 1–2 macOS toggles that require a human click:

```text
Please read INSTALL_BY_AI.md from https://github.com/keepliu28/antigravity-turbo, clone and install Antigravity Turbo with `--lang en`, run the doctor check, automate everything possible, and only guide me step-by-step for the macOS Accessibility or Gemini App folder settings that require manual clicks. Then warm up a 4-slot pool and verify everything is ready.
```

---

## Architecture: Foreground CPU × Background 4-Slot GPU Pool

```mermaid
flowchart LR
    U["Natural Language Prompt<br/>(No /ga needed)"] --> H["ga-auto-router<br/>PreInvocation Hook (<80ms)"]
    H -->|"Tier A: Quick Q&A / UI / Browser / Host Ops"| AGY["Antigravity Foreground<br/>(Presentation & Verification)"]
    H -->|"Tier B: Audits / Web Research / Tests / Refactor"| GA["Gemini App 4-Slot Pool<br/>(Async Background Compute)"]
    H -->|"Tier C: Composite Dual-Core"| PAR["Scatter-Gather"]
    PAR -->|"5ms Async Fan-Out (1-3 jobs)<br/>Auto [重] Heavy Tier"| GA
    PAR -->|"0-Blocking UI / Scaffolding"| AGY
    GA -->|"Structured result.md + Stats"| AGY
    AGY -->|"Auto-update Sidebar Title"| SB["Bilingual Task Kanban<br/>🔄 ✅ ⏸️ ❌ ❔"]
```

---

## What's New vs. Upstream GeminiDock

| Capability | Upstream ([GeminiDock](https://github.com/hejingzhouai/geminidock)) | ⚡ Antigravity Turbo |
| :--- | :--- | :--- |
| **Invocation** | Manual `/ga` or explicit request | **Zero-Slash `PreInvocation` Auto-Router** aware of mounts, live free slots, workload class, and >60k context pressure |
| **Concurrency** | Synchronous blocking wait | **Non-Blocking 4-Slot Async MCP (`dispatch_async` / `collect` / `stats`)** with automatic `[重]` heavy-think tier |
| **Sidebar Organization** | None | **Bilingual Sidebar Kanban (`conv-cli`)**: automatic status icons + concise titles, switchable between EN/ZH in one sentence |
| **Antigravity Rules** | Minimal dispatch snippet | **Modular Curated Boost Rules** injected inside fenced markers (never overwrites your rules, automatic `.bak` backups) |
| **Onboarding UX** | 4 manual terminal steps | **One-Sentence AI Installer** (`INSTALL_BY_AI.md` + `doctor.sh --json` + auto-open macOS settings) |
| **Telemetry** | Raw task log | **Dual-Core Savings Card (`ag-turbo stats`)**: completed GA jobs, compute minutes, estimated Antigravity tokens saved |

---

## Security & Compliance (Why This Is Not a Reverse Proxy)

- **Zero reverse proxy, zero traffic interception, zero cookie/token extraction.**
- Runs 100% locally against the official macOS `/Applications/Gemini.app` via Apple's native Accessibility API (`AXUIElement`).
- Fully respects official subscription quotas and rate limits (usage appears normally in Gemini App → Settings → Usage Limits).
- **Responsible use**: Use strictly within your personal legitimate subscription limits; do not multi-account farm or bypass official quotas.

---

## Bilingual Sidebar Task Kanban

Every turn automatically updates Antigravity's left sidebar with a status icon and concise summary:
- **English**: `🔄 Refactor auth middleware`, `✅ Add dual-core tests`, `⏸️ Explore mobile UI`
- **Chinese**: `🔄 重构登录鉴权模块`, `✅ 补齐双核并发测试`, `⏸️ 调研移动端适配`
- Switch anytime by saying **"Switch sidebar titles to English"** / **"切回中文"**, or run `ag-turbo lang en|zh`.

---

## Manual Installation

### Requirements
- **Currently Verified**: **Apple Silicon Mac** (M1–M4+ `arm64`) & **macOS 15 (Sequoia)+**
- **🪟 Windows Roadmap**: Upstream GeminiDock is macOS-only. Over 80% of Antigravity Turbo (bilingual sidebar kanban, auto-router hook, productivity rules) is already near-portable, and we have a full dual-backend plan (Windows UI Automation + fallback bridge) ready for Windows hardware testing — see **[docs/WINDOWS_ROADMAP.md](docs/WINDOWS_ROADMAP.md)**.
- Official `/Applications/Gemini.app` signed in with **Task mode** enabled
- macOS Python 3.9+ (zero pip dependencies), Node.js 18+, Xcode Command Line Tools (`xcode-select --install`)

### Steps
```bash
git clone https://github.com/keepliu28/antigravity-turbo.git
cd antigravity-turbo
bash install.sh --lang en
```

1. **Grant macOS Accessibility once**: Run `ag-turbo doctor --open-settings`, then enable `~/.local/share/antigravity-turbo/core/gemini-ax-helper` and `/Applications/Antigravity.app`.
2. **Connect your top-level workspace once**: Open **Gemini.app → Settings → Tasks → Connected Folders** and add your root workspace folder (e.g., `~/work` or `~/Projects`).
3. **Warm up 4 slots & restart Antigravity (`⌘Q`)**:
   ```bash
   ag-turbo doctor
   ag-turbo pool 4
   ```

### Clean Uninstall
```bash
bash ~/.local/share/antigravity-turbo/uninstall.sh
```

---

## License & Credits

- **Author**: Follow **[@Keep_Liu on X](https://x.com/Keep_Liu)** for Antigravity workflows, dual-core optimization tips, and Windows support updates.
- Built upon **[hejingzhouai/geminidock](https://github.com/hejingzhouai/geminidock)** (MIT License).
- Released under the **[MIT License](LICENSE)**.
