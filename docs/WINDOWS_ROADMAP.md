# 🪟 Windows 适配评估与后续迭代任务清单（Roadmap）

> **当前状态**：`Antigravity Turbo v1.0` 已在 **macOS 15+ (Apple Silicon)** 上全套验证通过。本文件记录了上游兼容性实查结果、Windows 端可行性技术评估，以及准备在 Windows 真机上逐项验证落地的 **Phase 0 → Phase 4 执行清单**。
>
> **用法提示**：在 Windows 环境中打开本仓库后，直接把本文件交给 Antigravity，按 Phase 0 探针顺序实测后逐项推进即可。

---

## 一、上游与生态实查结论

1. **原项目 [hejingzhouai/geminidock](https://github.com/hejingzhouai/geminidock)（截至 v1.3.0）未适配 Windows**：
   - 其底层强依赖 macOS 原生 Swift 辅助功能助手（`ax_helper.swift` + `AXUIElement`）与 `/Applications/Gemini.app`，仅支持 Apple Silicon + macOS 15+。
2. **Windows 官方 Gemini 桌面客户端现状**：
   - Google 已推出原生 **Gemini Desktop App for Windows**（支持 Windows 10/11，x64 与 ARM64，提供 `Alt+Space` 快捷入口与桌面集成）。
   - **关键待实机核实点**：「Task（任务）模式」与「Connected Folders（直接授权读写本地目录）」在 Windows 客户端上处于分批灰度开放阶段（取决于版本、个人 Pro/Ultra 账号资格与地区）；并非所有 Windows 机器默认可见本地文件夹挂载。
3. **第三方开源协议隔离提醒**：
   - 社区基于 Gemini Web 的 Windows 工具（如 `DicSeek/gemlatch`）采用 **GPL-3.0** 协议，而本项目采用 **MIT** 协议。后续 Windows 后端必须坚持 **独立干净实现（Clean-Room MIT）**，严禁混入 GPL 源码。

---

## 二、模块跨平台兼容度盘点（80% 已接近开箱即用）

| 模块 | 当前实现 | Windows 兼容度 | 适配改造点 |
| :--- | :--- | :--- | :--- |
| **1. 左侧会话双语看板** (`tools/conv-cli/conv-cli.mjs`) | 纯 Node.js + 本机 HTTP API | 🟢 **95% 就绪** | 仅需新增 `ag-turbo.cmd` / PowerShell 入口，并在 Windows 版 Antigravity 终端实测环境变量（`ANTIGRAVITY_LS_ADDRESS` / `ANTIGRAVITY_CSRF_TOKEN`）一致 |
| **2. 双核自动分诊雷达** (`plugin/ga-auto-router/`) | 纯 Node.js `PreInvocation` Hook（Antigravity 官方支持 Windows `cmd /c`） | 🟢 **90% 就绪** | 新增 `hook.cmd` 启动器；将 `pgrep -x Gemini` 改为跨平台探测（Windows 用 `tasklist`）；兼容反斜杠路径与大小写盘符比较 |
| **3. 增效规则包与战报账本** (`prompts/` + `stats`) | 纯 Markdown + JSONL | 🟢 **100% 天然跨平台** | 补写 `install.ps1` / `uninstall.ps1` / `doctor.ps1` 幂等安装与无痕卸载脚本 |
| **4. 后台 GA 驱动底座** (`core/`) | macOS Swift `AXUIElement` + `fcntl` 文件锁 | 🟡 **核心攻坚模块** | 抽象统一 Backend 接口，按 Windows 真机实测情况落地 **路线 W1（原生 UIA）** 与 **路线 W2（Web 兜底）** |

---

## 三、Windows 后台双核打通架构（双保险路线）

为了避免单点受限于客户端灰度进度，Windows 端采用 **Backend Provider 解耦架构**——上层 `ga-auto-router`、`dispatch_async` / `collect` / `stats`、`conv-cli` 与 `ag-turbo` 全部保持一致，底层按探测结果自动选择：

```mermaid
flowchart LR
    H["ga-auto-router Hook<br/>(hook.cmd -> hook.mjs)"] --> MCP["core/mcp_server.py v2<br/>(dispatch_async / collect / stats)"]
    MCP --> R["Backend Selector"]
    R -->|"macOS"| M["macos-ax<br/>(Swift AXUIElement)"]
    R -->|"Windows 路线 W1 (首选)"| W1["windows-uia<br/>(Win32/COM UI Automation -> Gemini App)"]
    R -->|"Windows 路线 W2 (兜底)"| W2["windows-web-bridge<br/>(本地用户浏览器正常登录态 + 沙盒落盘)"]
```

### 路线 W1（首选 · Windows 原生 Gemini Desktop App + UI Automation）
*适用条件：Windows 真机上已安装官方 Gemini App，且账号已开启 Task 模式与本地文件夹关联。*
- **底层等价替换**：用 **C# (.NET 8 AOT 单文件) 或原生 Windows UI Automation (`IUIAutomation`)** 编写 `gemini-uia-helper.exe`，对应 macOS 的 `gemini-ax-helper`：
  - 零反代、零抓包、零凭据提取，纯官方桌面端本地 UIA 驱动；
  - 利用 UIA `ValuePattern` / `InvokePattern` 向后台/非焦点窗口控件树投递任务书，实现**低打扰/不抢键鼠**；
  - 复用 `conv_pool.json` 多槽池设计，将 `fcntl.flock` 替换为跨平台文件锁（Windows `msvcrt.locking` / 锁文件），状态目录迁移至 `%LOCALAPPDATA%\antigravity-turbo\state`。

### 路线 W2（通用兜底 · 当 Windows 客户端暂未灰度 Task 本地目录时）
*适用条件：Windows 端仅有 Chat 桌面端或仅有网页版 Gemini，无本地目录挂载能力。*
- 保持 MIT 洁净实现：利用用户本机已登录的 Chromium/Edge 实例（CDP 复用正常登录态，**零反代、零提取 Cookie**）执行高 Token 调研/方案起草/代码生成任务，并通过 Antigravity 宿主侧安全写回 `result.md` 或沙盒补丁，让 Windows 用户立刻享受「免 `/ga` 自动分流 + 双核战报 + 左侧双语看板」。

---

## 四、Windows 真机验证与迭代任务清单（Next Milestone）

### Phase 0 · Windows 真机环境侦察（预计 30 分钟，第一步必做）
- [ ] **0.1 验证 Antigravity Windows 端基础契约**
  - 核对全局规则路径（`%USERPROFILE%\.gemini\GEMINI.md`）、MCP 配置路径（`%USERPROFILE%\.gemini\config\mcp_config.json`）、插件目录（`%USERPROFILE%\.gemini\config\plugins\`）与 `hooks.json` 的 `cmd /c` 调用行为。
  - 在 Antigravity 内置终端运行 `node tools/conv-cli/conv-cli.mjs list`，验证 `ANTIGRAVITY_LS_ADDRESS`、`ANTIGRAVITY_CSRF_TOKEN`、`ANTIGRAVITY_CONVERSATION_ID` 是否完全一致。
- [ ] **0.2 侦察本机 Windows Gemini Desktop App 真实形态**
  - 确认安装包来源（Microsoft Store / 官方安装包）、进程名（如 `Gemini.exe`）、UI 框架类型（WinUI 3 / WebView2 / Electron / PWA）。
  - 使用 Windows SDK `Inspect.exe` 或 `Accessibility Insights for Windows` 抓一遍 UI Automation 控件树，确认：
    1. 是否已开放 **Task（任务）模式** 与 **本地关联文件夹**；
    2. 侧边栏会话列表、输入框、发送按钮、停止按钮、确认卡片在 UIA 树中是否可读、可无焦点触发。
- [ ] **0.3 拍板后端主路线**：若 0.2 具备 Task + 本地目录 → 优先攻克 **Phase 2A（路线 W1）**；否则先落地 **Phase 1（跨平台基础套件立即可用）+ Phase 2B（路线 W2 兜底）**。

### Phase 1 · 零阻塞先行交付（让 Windows 用户当天先用上 80% 能力）
- [ ] **1.1 跨平台包装层与 PowerShell 安装器**
  - 新增 `ag-turbo.cmd` / `ag-turbo.ps1`、`install.ps1`、`doctor.ps1`、`uninstall.ps1`。
  - 实现与 `install.sh` 对等的标记块无损注入（`<!-- BEGIN ANTIGRAVITY-TURBO -->`）、自动 `.bak` 备份与无痕卸载。
- [ ] **1.2 跨平台改造 `ga-auto-router` Hook 插件**
  - 新增 `plugin/ga-auto-router/hook.cmd`，并按系统在 `hooks.json` 适配启动命令（或统一用 `node hook.mjs` 跨平台执行测试）。
  - 修改 `hook.mjs` 中的进程探测（macOS `pgrep` / Windows `tasklist`）、状态目录（`os.tmpdir()` / `%LOCALAPPDATA%`）与路径盘符大小写归一化比对。
- [ ] **1.3 在 Windows 上实测通过左侧双语看板（`conv-cli`）+ 增效规则包**
  - 跑通中文/英文一句话切换、状态图标更新与分组统计。

### Phase 2A · 路线 W1：Windows 原生 Gemini App UIA 后端（若 Phase 0.2 确认支持 Task 模式）
- [ ] **2A.1 抽象 `core/backends/` 平台接口**
  - 把 `gemini-app-run` 中平台相关逻辑（`fcntl` 文件锁、进程检查、状态目录、helper 调用）拆分为可插拔模块，保持 macOS 零回归。
- [ ] **2A.2 实现 `gemini-uia-helper`（MIT 原创）**
  - 实现 5 个最小原语：`dump`（读侧边栏与当前窗口状态）、`dispatch`（向指定槽位投递提示词）、`conv-status`（读运行中/已完成/需确认状态）、`continue-conv`（自动续跑）、`click-confirm`（点击工具运行确认卡）。
- [ ] **2A.3 预热 4 槽并发池与后台零抢焦点实测**
  - 在 Windows 11 真机上验证 2 路 `dispatch_async` 真并发、`collect` 自动收菜与 `stats` 战报入账。

### Phase 2B · 路线 W2：Windows 通用 Web 桥接后端（当桌面端未开放本地目录 Task 模式时）
- [ ] **2B.1 设计洁净 MIT 的本地浏览器会话桥接（CDP）**
  - 复用用户正常登录的 Chrome/Edge 配置文件，不提取 Cookie/Token、不做反代；专注承接高 Token 的深度调研、代码分析、单测生成与方案起草。
- [ ] **2B.2 接入统一 `mcp_server.py` 异步接口**
  - 保持与 `dispatch_async` / `collect` / `stats` 完全一致的返回契约，自动写入 `result.md` 与双核战报账本。

### Phase 3 · 跨平台自动化测试、CI 与一键 AI 安装剧本同步
- [ ] **3.1 新增 Windows 沙盒往返测试（`tests/run_all.ps1`）**
  - 覆盖：单元单测 + 沙盒安装/幂等重装/无痕卸载 + 隐私防泄密红线扫描。
- [ ] **3.2 更新 `INSTALL_BY_AI.md` 与双语 `README`**
  - 让 AI 一句话自动识别 `macOS` vs `Windows`，自动走对应安装脚本与体检指引。
- [ ] **3.3 添加 GitHub Actions 双平台 CI（`macos-latest` + `windows-latest`）**
  - 每次提交自动跑全量测试与防泄密门禁，确保双端长期稳定不退化。
