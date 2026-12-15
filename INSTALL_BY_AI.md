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

### 第 4 步：登记工作目录、预热并发池 + 真机闭环自检

- **macOS**：
  ```bash
  "$HOME/.local/bin/ag-turbo" doctor
  "$HOME/.local/bin/ag-turbo" pool 4
  "$HOME/.local/bin/ag-turbo" stats
  ```
- **Windows**：
  ```powershell
  $AgTurbo = "$env:LOCALAPPDATA\antigravity-turbo\bin\ag-turbo.cmd"
  & $AgTurbo doctor
  & $AgTurbo connect "<用户顶层工作目录或当前工作区>"
  & $AgTurbo pool 2 --dir "<用户顶层工作目录或当前工作区>"
  & $AgTurbo stats
  ```

全部就绪后：
1. 告知用户已全通，并提醒**完全退出并重新打开一次 Antigravity**（macOS `⌘Q` / Windows 右键托盘或彻底关闭窗口重启），让新版异步 MCP 工具（`dispatch_async` / `collect` / `stats`）与 `ga-auto-router` 自动分诊插件正式接管。
2. 顺手附上 4 句最常用的口语开关：
   - 平时什么都不用打，正常提需求即可自动分流；
   - 想强制让反重力亲自干 → 随口说 **「你直接做 / 别用GA」**；
   - 想切左侧标题为英文/中文 → 说 **「我要英文的」** / **「切回中文」**；
   - 想看省了多少额度 → 说 **「看下双核战报」**。
