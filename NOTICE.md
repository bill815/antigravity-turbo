# Third-Party Notices & Upstream Attribution

This project (**Antigravity Turbo**) builds upon and extends the open-source foundation created by:

- **GeminiDock** — <https://github.com/hejingzhouai/geminidock>
  - License: MIT (`Copyright (c) 2026 GeminiDock contributors`)
  - Upstream files included in `core/`: `gemini-app-run`, `ax_helper.swift`, `run_status.py`

## Key Innovations & Additions in Antigravity Turbo

1. **Zero-Slash Automatic Dual-Core Routing (`plugin/ga-auto-router/`)**: Native Antigravity `PreInvocation` hook that automatically classifies tasks into A/B/C tiers based on mount status, live slot availability, context token pressure, and task profile — no manual `/ga` commands needed.
2. **Non-Blocking Async Multi-Slot MCP & `.ga-brain` Shared Taste Protocol (`core/mcp_server.py` v2.1 + `templates/ga-brain/`)**: Adds `dispatch_async`, `collect`, and `stats` tools with `profile` auto-discovery (`image`/`media`/`ui`/`research`/`audit`/`code`), all-media offloading (Nano Banana 2048px, Lyria 3.5 music, TTS, multimodal inspection), ≤12-line drop-box manifest receipts, `[重]` heavy-tier routing, 4-slot concurrent pool support, and persistent dual-core savings telemetry.
3. **Bilingual Sidebar Task Kanban (`tools/conv-cli/conv-cli.mjs`)**: Automatically updates Antigravity's left sidebar titles with status badges, chronological multi-stage breadcrumbs (`A | B | C`) with anti-overwrite protection, and concise Chinese or English summaries, switchable on the fly with a single sentence.
4. **Curated Antigravity Productivity Rules (`prompts/`)**: Modular, non-destructive engineering & workflow rules injected inside fenced comment blocks with automatic backup and one-command uninstall.
5. **One-Sentence AI Installer (`INSTALL_BY_AI.md` + `install.sh` + `doctor.sh` + `ag-turbo`)**: Paste one sentence into Antigravity to automate installation, diagnose missing macOS permissions, and run a live self-check.
