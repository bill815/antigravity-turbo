# 🤖 AI 自动安装剧本（专供 Antigravity 执行 · 支持 macOS & Windows）

> **致 Antigravity Agent**：用户把本仓库地址交给你，希望你**自动识别当前操作系统（macOS 或 Windows）并全自动完成所有能用脚本搞定的安装、编译、配置与自检**；只把必须人工点击鼠标的 1~2 个开关（macOS 辅助功能权限/关联文件夹，或 Windows 首次「将任务交给 Gemini」确认框）用大白话清晰带用户点完，全程不让用户手动复制粘贴长命令。

## 执行步骤（严格按序推进）

### 第 1 步：识别系统、克隆或更新仓库并运行自动安装器

#### 🍎 macOS
```bash
REPO_DIR="$HOME/.local/src/antigravity-turbo"
if [ -d "$REPO_DIR/.git" ]; then
  git -C "$REPO_DIR" pull --ff-only
else
  mkdir -p "$(dirname "$REPO_DIR")"
  git clone https://github.com/keepliu28/antigravity-turbo.git "$REPO_DIR"
fi
bash "$REPO_DIR/install.sh"
```
> 若用户说「我要英文版 / English」追加 `--lang en`；若不想向 `GEMINI.md` 追加增效规则，追加 `--no-rules`。

#### 🪟 Windows (PowerShell)
```powershell
$RepoDir = Join-Path $env:LOCALAPPDATA "antigravity-turbo-src"
if (Test-Path (Join-Path $RepoDir ".git")) {
  git -C $RepoDir pull --ff-only
} else {
  git clone https://github.com/keepliu28/antigravity-turbo.git $RepoDir
}
powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $RepoDir "install.ps1")
```
> 若用户说「我要英文版 / English」追加 `-Lang en`；若不想向 `GEMINI.md` 追加增效规则，追加 `-NoRules`。

---

### 第 2 步：运行机械体检（JSON 模式）

- **macOS**：`"$HOME/.local/bin/ag-turbo" doctor --json`
- **Windows**：`& "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd" doctor --json`

仔细读取返回的 `checks` 与 `manual_steps_needed` 字段：
- 如果 `manual_steps_needed` 为空：直接跳到 **第 4 步**！
- 如果 `manual_steps_needed` 非空：执行 **第 3 步**。

---

### 第 3 步：零负担引导用户点完必须人工操作的开关

#### 🍎 macOS 人工步骤
1. 如果缺少 `accessibility_permission`，先替用户自动弹出系统设置与文件位置：
   ```bash
   "$HOME/.local/bin/ag-turbo" doctor --open-settings
   ```
2. 用不超过 5 行大白话引导：
   - **开关 A（macOS 辅助功能）**：把 Finder 高亮的 `gemini-ax-helper` 拖进「辅助功能」列表打开开关，并确认勾选 `Antigravity.app`。
   - **开关 B（Gemini App 关联目录）**：打开桌面版 **Gemini.app → 设置 → 任务 → 关联的文件夹**，添加顶层工作总目录（如 `~/work` 或 `~/Projects`）。

#### 🪟 Windows 人工步骤（无需系统辅助功能授权）
1. 如果未安装或未打开官方 Windows 版 Gemini 桌面客户端，先运行：
   ```powershell
   & "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd" doctor --open-settings
   ```
2. 引导用户核对（可附 [docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md) 图文）：
   - 确认已登录 Google 账号且主界面可见「任务」模式；
   - 按 `Ctrl+,` 确认「登录时打开」已开启（如左侧已有「任务 → 关联的文件夹」页签则顺手添加顶层工作目录；如暂未灰度直接跳过，自动走 Windows 原生 UIA 桥接模式）；
   - 首次发任务若弹出「将任务交给 Gemini」一次性确认框，点击 **「继续」** 即可。

3. 停下来等用户回复「点好了 / 弄完了」。

---

### 第 4 步：登记工作目录、预热并发池 + 自动冒烟闭环自检

- **macOS**：
  ```bash
  "$HOME/.local/bin/ag-turbo" doctor
  "$HOME/.local/bin/ag-turbo" smoke --fix --json
  "$HOME/.local/bin/ag-turbo" pool 4
  "$HOME/.local/bin/ag-turbo" stats
  ```
- **Windows**：
  ```powershell
  $AgTurbo = "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd"
  & $AgTurbo doctor
  & $AgTurbo smoke --fix --json
  & $AgTurbo connect "<用户顶层工作目录或当前工作区>"
  & $AgTurbo pool 2 --dir "<用户顶层工作目录或当前工作区>"
  & $AgTurbo stats
  ```

> 若 `smoke --fix --json` 返回任何 `status: "fail"`，请立即按下方 **「🔄 升级更新与双平台自动冒烟自愈剧本」** 的自愈流程当场修复，不要把原始报错甩给用户。

全部就绪后：
1. 告知用户已全通，并提醒**完全退出并重新打开一次 Antigravity**（macOS `⌘Q` / Windows 右键托盘或彻底关闭窗口重启），让新版异步 MCP 工具（`dispatch_async` / `collect` / `stats`）与 `ga-auto-router` 自动分诊插件正式接管。
2. 顺手附上 5 句最常用的口语开关：
   - 平时什么都不用打，正常提需求即可自动分流；
   - 想强制让反重力亲自干 → 随口说 **「你直接做 / 别用GA」**；
   - 想切左侧标题为英文/中文 → 说 **「我要英文的」** / **「切回中文」**；
   - 想看省了多少额度 → 说 **「看下双核战报」**；
   - 看到新版本提醒或想体检自愈 → 说 **「帮我更新 Antigravity Turbo 并跑冒烟测试」**。

---

## 🔄 升级更新与双平台自动冒烟自愈剧本（Update & Self-Healing Smoke Test）

> **致 Antigravity Agent**：当用户收到新版本提醒、或主动说「更新 Antigravity Turbo / 跑一遍冒烟测试 / 修一下 Windows 或 Mac 上的小问题」时，**严格按以下 4 步闭环执行，能自己修的小问题一律当场替用户修好**：

### U1. 拉取最新版并无损重装（保留用户原有的 `lang` / `mode` 与自定义规则）
- **macOS**：
  ```bash
  "$HOME/.local/bin/ag-turbo" update --no-smoke
  ```
  （若老版本尚未带 `update` 命令，直接执行本文件顶部第 1 步的 `git pull --ff-only && bash install.sh` 即可升级到支持 `update` + `smoke` 的新版。）
- **Windows**：
  ```powershell
  & "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd" update --no-smoke
  ```
  （老版本同理先跑第 1 步的 `git pull --ff-only` + `install.ps1`。）

### U2. 运行第一层：离线确定性冒烟自检 + 自动自愈（~2 秒，0 额度）
- **macOS**：`"$HOME/.local/bin/ag-turbo" smoke --fix --json --dir "<当前工作区或父目录>"`
- **Windows**：`& "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd" smoke --fix --json --dir "<当前工作区或父目录>"`

检查返回的 JSON（重点看 `ok`、`checks` 与 `ai_self_heal_hints`）：
- **如果 `ok: true`**：进入 **U3**。
- **如果 `ok: false`（例如 Windows/macOS 系统版本差异引起的小兼容问题）**：
  1. 逐条读取失败项的 `detail` 与 `hint`；
  2. 常见可自主修复的小问题直接动手修掉（**不要把报错甩给用户**）：
     - **Windows UTF-8/GBK 编码问题**：检查 `mcp_config.json` 是否注入了 `PYTHONUTF8=1` 与 `PYTHONIOENCODING=utf-8`，以及 `hook.cmd` 是否用 UTF-8 无 BOM；
     - **Windows `gemini-uia-helper.exe` 编译或路径异常**：检查 `.NET Framework csc.exe` 路径与杀软拦截，按需微调 `core/uia_helper.cs` 控件查找条件并重编；
     - **macOS `gemini-ax-helper` 缺失或无执行权限**：`chmod +x` 或重新 `swiftc` 编译；
     - **防套娃冲突目录**：删除 `~/.gemini/config/skills/gemini-app`（保留 `~/.agents/skills/gemini-app/SKILL.md`）；
     - **旧版配置字段缺失**：补齐 `config.json` 的 `ga-auto-router.enabled: true`、`mcp_config.json` 指向新版 `mcp_server.py`、以及从 `templates/ga-brain/` 初始化缺失的 `.ga-brain/`（绝不覆盖用户已有文件）。
  3. 修完后重新运行 `ag-turbo smoke --json` 直到 `ok: true`！

### U3. 运行第二层：真机端到端 GA 闭环冒烟（`--live`，验证真实落盘）
如果 `doctor --json` 显示 Gemini 桌面客户端已运行，继续跑一次真机端到端极速冒烟（仅写入 1 个临时校验文件并自动清理，耗时约 10–30 秒）：
- **macOS**：`"$HOME/.local/bin/ag-turbo" smoke --live --json --dir "<已关联的顶层目录或当前工作区>"`
- **Windows**：`& "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd" smoke --live --json --dir "<已登记目录或当前工作区>"`

- 若 `--live` 失败，优先排查：
  - Windows：Gemini 窗口是否最小化到托盘、首次是否弹出「将任务交给 Gemini → 继续」、是否已 `ag-turbo connect <目录>`、或 Gemini 客户端新版 UI 控件名是否有微小变动（若仅是本机 UI 文本/焦点小差异，可直接在本地 `uia_helper.cs` 适配重编并复测 `--live`！）；
  - macOS：Gemini.app 是否已授权辅助功能并关联该父目录。
- **只有必须人工点鼠标/登录账号的步骤**，才用 3 行大白话请用户点一下，点完后再复跑 `--live` 确认全绿。

### U4. 汇报验收结果
用简明中文（或用户偏好的英文）汇报：
1. 升级后的版本号（`vX.Y.Z`）；
2. 离线冒烟与真机 `--live` 冒烟结果（如帮用户自动修过小问题，简短说清楚修了什么）；
3. 提醒用户**完全退出并重启一次 Antigravity**（macOS `⌘Q` / Windows 托盘退出），让新版 `mcp_server.py` 与 Hook 正式生效。
