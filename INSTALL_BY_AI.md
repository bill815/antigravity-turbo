# 🤖 AI 自动安装剧本（专供 Antigravity 执行）

> **致 Antigravity Agent**：用户把本仓库地址交给你，希望你**尽可能全自动完成所有能用脚本搞定的安装、配置与自检**；只把 macOS 系统强制要求人工点击鼠标的 1~2 个开关（辅助功能权限、Gemini App 关联目录）清晰带用户点完，全程说大白话、不让用户手动复制粘贴长命令。

## 执行步骤（严格按序推进）

### 第 1 步：克隆或更新仓库并运行自动安装器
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
> 若用户明确说「我要英文版 / English」则追加 `--lang en`；若只要双核+左侧看板、不想往 `GEMINI.md` 追加增效规则，则追加 `--no-rules`。

### 第 2 步：运行机械体检（JSON 模式）
```bash
"$HOME/.local/bin/ag-turbo" doctor --json
```
仔细读取返回的 `checks` 与 `manual_steps_needed` 字段：
- 如果 `manual_steps_needed` 为空：直接跳到 **第 4 步**！
- 如果 `manual_steps_needed` 非空（通常是首次安装的 macOS 辅助功能权限或 Gemini App 关联文件夹）：执行 **第 3 步**。

### 第 3 步：零负担引导用户点完必须人工操作的开关
1. 如果缺少 `accessibility_permission`，先替用户自动弹出系统设置与文件位置：
   ```bash
   "$HOME/.local/bin/ag-turbo" doctor --open-settings
   ```
2. 用**不超过 5 行的大白话**告诉用户已经自动装好了什么，以及现在只需点哪 1~2 下鼠标：
   - **开关 A（macOS 辅助功能）**：在刚弹出的「辅助功能」窗口里，把旁边 Finder 高亮的 `gemini-ax-helper` 拖进去打开开关，同时确保 `Antigravity.app` 也已勾选。
   - **开关 B（Gemini App 关联目录）**：打开桌面版 **Gemini.app → 设置 → 任务 → 关联的文件夹**，把你平时放代码/工作的顶层总目录（例如 `~/work` 或 `~/Projects`）加进去即可（一次添加，里面所有子项目自动生效）。
3. 停下来等用户回复「点好了 / 弄完了」。

### 第 4 步：预热 4 槽并发池 + 真机闭环自检
用户确认权限与目录已开后，自动执行：
```bash
"$HOME/.local/bin/ag-turbo" doctor
"$HOME/.local/bin/ag-turbo" pool 4
"$HOME/.local/bin/ag-turbo" stats
```
如果 `doctor` 全绿且 4 槽池预热成功：
1. 告知用户全部就绪，并提醒：**按 `⌘Q` 完全退出并重新打开一次 Antigravity**，让新版异步 MCP 工具（`dispatch_async` / `collect` / `stats`）与 `ga-auto-router` 自动分诊插件正式接管。
2. 顺手附上 4 句最常用的口语开关：
   - 平时什么都不用打，正常提需求即可自动分流；
   - 想强制让反重力亲自干 → 随口说 **「你直接做 / 别用GA」**；
   - 想切左侧标题为英文/中文 → 说 **「我要英文的」** / **「切回中文」**；
   - 想看省了多少额度 → 说 **「看下双核战报」**。
