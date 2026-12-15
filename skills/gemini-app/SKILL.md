---
name: gemini-app
description: Antigravity × Gemini App dual-core async scheduler: offload coding, refactoring, unit tests, codebase audits, and deep web research to local Gemini App Task mode (4-slot parallel pool, [重] heavy-think tier, zero-slash auto-routing, and dual-core savings stats).
---

# Antigravity × Local Gemini App (GA) Dual-Core Scheduler

Offload high-token, file-verifiable compute workloads to the local official Gemini Desktop App Task mode (macOS `/Applications/Gemini.app` via `AXUIElement`, or Windows `Gemini.exe` via native `UIAutomation`, up to 4 concurrent background slots), keeping Antigravity focused on high-impact visual presentation, interactive UX, host-privileged commands, and final verification.

> **Anti-Recursion Guard**: Never invoke this skill or the `gemini-app` MCP when running inside Gemini App Task mode itself.

## 1. Automatic Three-Tier Routing (No `/ga` Required)

Paired with the global `ga-auto-router` `PreInvocation` plugin:

| Tier | Workload | Execution |
| :--- | :--- | :--- |
| **Tier A · Foreground** | <30s Q&A, 1–3 file quick fixes, UI previews/charts/browser/images, host privileged cmds (`install`/`git push`/`gh`), high-risk ops, or user says "do it yourself / no GA". | Antigravity directly. |
| **Tier B · Background** | >5 file audits, long logs, deep web research (uses GA built-in search/browse), standalone modules/refactors/unit tests, long doc drafts, or medium work when context >60k tokens. | `dispatch_async` → single status line → `collect` & verify. |
| **Tier C · Dual-Core Parallel** | Composite deliverables (research + interactive dashboard, backend refactor + UI upgrade, multi-option arena). | Fire 1–3 parallel `dispatch_async` jobs to GA while Antigravity stays 0-blocking on foreground UI/scaffolding/tests → `collect` & integrate. |

## 2. MCP Tools (`gemini-app` v2.0)

1. **`dispatch_async(dir, brief_text, label, heavy, timeout, conv_id)`** *(Preferred default — 0-blocking)*
   - Set `heavy=true` for architecture, deep research, root-cause debugging, or audits (auto-prepends `[重]` for GA strongest thinking tier).
   - Call multiple times in one turn to saturate the 4-slot pool.
2. **`collect(job_id, wait_sec, include_full_result)`**
   - `wait_sec=0` polls immediately; `wait_sec=120` waits up to 2 minutes and returns full `result.md`. Omit `job_id` to list all recent async jobs.
3. **`stats(days=7)`**
   - Returns dual-core metrics: completed jobs, success rate, total GA compute seconds, estimated Antigravity tokens saved, and live pool slots.
4. **`dispatch` / `followup` / `status`**
   - Fully backwards-compatible synchronous dispatch, conversation follow-up (auto-lookup recent `conv_id` via `status(all=true)`), and status checks.

### Seamless Fallback (If Old Session Has Not Reloaded New MCP Tools Yet)
Use Antigravity's native background command (`WaitMsBeforeAsync=500`, `NotificationTimeoutSeconds=300`):
```bash
# macOS
GEMINI_APP_RUN_MAX_IDLE_PER_MOUNT=4 gemini-app-run --dir "<abs-project-dir>" --brief /tmp/ga-brief.md --timeout 15
```
```powershell
# Windows (PowerShell)
$env:GEMINI_APP_RUN_MAX_IDLE_PER_MOUNT="4"; gemini-app-run --dir "<abs-project-dir>" --brief "$env:TEMP\ga-brief.md" --timeout 15
```

## 3. Zero-Friction Brief & Fallback Rules
- **No manual paths**: Default to the active workspace directory.
- **Auto-complete brief**: Always specify Goal, Allowed File Scope, Verification Commands, and instruct GA to write structured sections (`结果 / 改动 / 验证 / 没做完 / 要我接手`) into `result.md` ending with `DONE`.
- **Silent local fallback**: On auto-routing, if GA is offline, unmounted, or returns exit code 10/11/13, silently fall back to Antigravity local execution without interrupting the user. On explicit user request, run `ag-turbo doctor` and guide the missing OS permission, first-run Task onboarding dialog, or folder mount.
