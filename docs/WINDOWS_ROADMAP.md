# 🪟 Windows 适配评估与后续迭代任务清单（Roadmap）

> **当前状态**：✅ **`Antigravity Turbo` 已完成 Windows 10/11 真机实测适配（Phase 0 → Phase 3 全部落地）**！
> - **新手图文配置教程**：👉 **[docs/WINDOWS_SETUP.md](WINDOWS_SETUP.md)**（含 6 张红框重点标注的 Windows 实机配置截图）
> - **真机实查结论**：官方 Windows 版 Gemini 桌面客户端（Electron `v1.27.4`）已内置 `GeminiConnector.exe` 与 `connected_folders.json`，但本地关联目录开关 `ENABLE_LOCAL_FILE_SYSTEM` 处于官方分批灰度状态；我们已落地 **MIT 原创原生 Windows UI Automation 驱动（`core/uia_helper.cs`）**，通过系统自带 `.NET Framework csc.exe` 零依赖 1 秒编译，同时支持 **W1-Local（原生关联目录直读写）** 与 **W1-Bridge（免灰度等待的 UIA 自动采回答落盘 `result.md`）** 双模自适应！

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

### Phase 0 · Windows 真机环境侦察（已完成 ✅）
- [x] **0.1 验证 Antigravity Windows 端基础契约**（`conv-cli.mjs list` 秒通，环境变量与配置路径 100% 一致）
- [x] **0.2 侦察本机 Windows Gemini Desktop App 真实形态**（实机确认 `Gemini v1.27.4` 为 Electron 应用，发 `WM_GETOBJECT` 后 Chromium UIA 树 100% 展开，支持任务模式、侧边栏 `conv_id` URL、模型选择器读取与首次「将任务交给 Gemini」引导确认）
- [x] **0.3 拍板后端主路线**：落地 **路线 W1 原生 UIA 双模引擎（`W1-Local` + `W1-Bridge`）**，无需降级到浏览器 CDP！

### Phase 1 · 跨平台基础套件（已完成 ✅）
- [x] **1.1 跨平台包装层与 PowerShell 安装器**：新增 `core/platform_utils.py`、`install.ps1`、`doctor.ps1`、`uninstall.ps1`、`ag-turbo.ps1`、`ag-turbo.cmd`、`gemini-app-run.cmd`
- [x] **1.2 跨平台改造 `ga-auto-router` Hook 插件与 `mcp_server.py` / `run_status.py`**：新增 `hook.cmd`，修复 `fcntl` / `PATH` `:` 分隔符 / `pgrep` / Windows 盘符大小写与根目录匹配 / UTF-8 编码
- [x] **1.3 在 Windows 上实测通过左侧双语看板（`conv-cli`）+ 增效规则包**

### Phase 2A · 路线 W1：Windows 原生 Gemini App UIA 后端（已完成 ✅）
- [x] **2A.1 `core/gemini-app-run` 跨平台与桥接改造**：跨平台文件锁（`msvcrt`）、Win32 `pid_alive`、`--prompt-file` 防长文本截断、`uia_bridge` 自动落盘 `result.md`，保持 macOS 零回归
- [x] **2A.2 实现 `core/uia_helper.cs`（Clean-Room MIT 原创，内置 `csc.exe` 零依赖 1 秒编译）**
- [x] **2A.3 Windows 真机端到端实测通过**：真实派单到本机官方 `Gemini.exe` 并自动提取纯净回答落盘 `result.md`（退出码 `0`）

### Phase 3 · 跨平台自动化测试、CI 与一键 AI 安装剧本同步（已完成 ✅）
- [x] **3.1 新增 Windows 6 阶段自动化与沙盒往返测试（`tests/run_all.ps1`）**
- [x] **3.2 新增小白图文教程（`docs/WINDOWS_SETUP.md` + 6 张脱敏标注截图）并更新 `INSTALL_BY_AI.md` 与双语 `README`**
- [x] **3.3 添加 GitHub Actions 双平台 CI（`.github/workflows/ci.yml`：`macos-latest` + `windows-latest`）**
