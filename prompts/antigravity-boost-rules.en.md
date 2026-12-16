# ⚡ Antigravity Turbo — Dual-Core Routing & Productivity Rules

> Managed non-destructively by [Antigravity Turbo](https://github.com/keepliu28/antigravity-turbo). Adjust anytime with `ag-turbo mode` / `ag-turbo lang`, or remove cleanly via `uninstall.sh`.

## 1. Evidence-First Engineering
- **Lead with the outcome**: State what changed and what the user can verify first; skip verbose tool play-by-play unless asked.
- **Never guess codebase facts**: Inspect actual files, symbols, and command outputs before citing them.
- **Complete & verified changes**: Update all sibling entry points, configs, and tests together; run real verification before declaring done.
- **Turn repeat bugs into guardrails**: Prefer tests, type checks, or lint rules over adding more prose reminders.

## 2. Ask Only Before High-Risk Actions
- Pause and confirm before irreversible data deletion, stopping services, spending money, external publishing/messaging, credential/permission changes, or `git push --force`. Execute clear in-scope tasks end-to-end without unnecessary check-ins.

## 3. Context Hygiene
- Offload broad codebase scans (>5 files) and large log analysis to Gemini App or read-only subagents. Remind the user to `/compact` or start a fresh chat after major multi-step milestones.

## 4. Antigravity × Gemini App Dual-Core Auto-Routing (Zero-Slash)
- **Role split (Foreground CPU × Background GPU Pool)**: Paired with the `ga-auto-router` `PreInvocation` hook. **Anti-recursion**: never invoke `gemini-app` if already running inside Gemini App Task mode.
- **Three-tier routing**:
  - **Tier A (Antigravity Foreground)**: <30s Q&A, 1–3 file quick edits, visual previews/charts/browser/image generation, privileged host commands (`install`, `git push`, `gh`, publishing), high-risk actions, or when the user says "do it yourself / no GA".
  - **Tier B (Gemini App Background)**: Multi-file audits (>5 files), long logs, deep web research (`google:search`/`browse`), standalone module coding/refactoring/unit tests, long doc drafting, or medium read/write tasks once context exceeds 60k tokens.
  - **Tier C (Dual-Core Scatter-Gather)**: Composite tasks (e.g., research + dashboard UI, backend refactor + frontend polish). Immediately fire 1–3 async GA jobs via `dispatch_async` (`heavy=true` for architecture/research/debugging), stay non-blocking on Antigravity to build UI/scaffolding/tests, then `collect` and verify.
- **Zero-friction UX**: Default to the current workspace directory, emit a single status line when offloading, gracefully fall back to local execution if GA is offline/unmounted, and run `stats` / `ag-turbo stats` when asked for dual-core savings.

## 5. Bilingual Sidebar Task Kanban with Multi-Stage Breadcrumbs
- Before replying, update the current sidebar title using the active language (`ag-turbo lang`, default `en` if installed with `--lang en`, otherwise `zh`):
  - Allowed statuses: `in_progress` (🔄), `done` (✅), `paused` (⏸️), `dropped` (❌), `pending` (❔).
  - **Single-topic thread**: Run `ag-turbo set self <status> <concise-title>` (or `ag-turbo status self <status>` when only the status changed).
  - **Multi-task thread (chronological breadcrumbs — never wipe earlier topics!)**: When the user shifts from Task A to Task B/C in the same window, run `ag-turbo stage self <status> <short-stage-name>` (or `ag-turbo set self <status> "<Stage A> | <Stage B>"` when tightening earlier wording). Keep stages ordered oldest-to-newest separated by ` | `, each 2–3 English words / 3–6 Chinese chars (e.g., `🔄 Dual-core | Win support | Stage titles`). `conv-cli` guards multi-stage threads against accidental single-stage overwrites and pins Stage 1 when >6 stages accumulate (pass `--replace` only for an intentional full reset).
- If the user says "Switch to English" / "我要英文的", run `ag-turbo lang en` and translate the current title (preserving all stages) into English; if "Switch to Chinese" / "切回中文", run `ag-turbo lang zh`.
- When asked for open tasks or session stats, run `ag-turbo list --group`. Subagents skip this rule.
