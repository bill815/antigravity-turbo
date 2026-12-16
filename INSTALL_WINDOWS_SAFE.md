# Windows Safe v0.3 — 云端编译安装候选版

## 推荐安装方式（本机不编译）

1. 在 [Actions](https://github.com/bill815/antigravity-turbo/actions) 打开 **Windows Safe package**，选取 windows-safe 分支最近成功的构建。Fork 仓库如提示 Actions 禁用，请先在 Actions 页面审核并启用本仓库的工作流。只下载成功的构建产物。
2. 在该构建的 Artifacts 中下载 `antigravity-turbo-windows-safe`。解压外层下载文件，其中有 v0.3 安装 ZIP 和对应 SHA-256 文件。
3. 在 PowerShell 中执行 `Get-FileHash .\antigravity-turbo-windows-safe-v0.3.zip -Algorithm SHA256`，与下载的 .sha256 文本比较。
4. 解压内层 ZIP，关闭 Antigravity，以普通用户双击 `install.cmd`。默认使用用户目录下独立的 GeminiSafeWorkspace，并注册 gemini-app-safe。首次使用非保密数据。若没有 Python 的 py 启动器，按 README.txt 使用 Python 的实际路径。
5. 重新打开 Gemini 桌面客户端和 Antigravity，按下面“使用”章节测试。解除注册可双击 `uninstall.cmd`。

本地只需要 Python 3.10+、Windows 的 .NET Framework 运行时和可正常使用的 Gemini 客户端，不需要 C# 编译器。安装包为 ZIP + CMD 脚本形式，不是数字签名的 MSI/EXE 安装器。云端编译成功与实际 Gemini UI 联动成功是不同的验收项；使用本工具必须遵守平台服务条款，不得用于绕过账号或额度限制。

## 备用：从源码构建（需要本机编译）

**只使用本页的安装方法，不要运行仓库根目录的 install.ps1、INSTALL_BY_AI.md、ag-turbo update 或上游自动安装脚本。** 原版文件仍留在 fork 中，作为固定版本构建输入，不会被安全安装器安装。

上游 MIT 源码固定于 `e1ba4a84f3df6ce1aeb11c7b5738982ff5bf70d1`。本版本是第三方改造，不是 Google 官方产品。不得用来规避 Google 的额度或账号限制；使用客户端应遵守服务条款。

### 安装（Windows 10/11）

前置：Windows 普通用户（非管理员）、Python 3.10+、系统 .NET Framework 4.x 的 C# 编译器与 UIA 库、已经可以正常登录使用的 Gemini 桌面客户端。建议先退出 Antigravity，关闭其他使用 Gemini UI 的自动化。初次测试请使用虚拟机或独立 Windows 用户及非保密数据。

1. 从本仓库 **windows-safe** 分支 Code > Download ZIP 下载，解压到本机目录，保留原有文件结构。
2. 在解压后的仓库根目录打开普通 PowerShell。
3. 执行：

```powershell
$work = Join-Path $env:USERPROFILE "GeminiSafeWorkspace"
New-Item -ItemType Directory -Path $work -Force | Out-Null
py -3 .\windows-safe\test_safe.py
if ($LASTEXITCODE -ne 0) { throw "Offline tests failed; stop installation" }
py -3 .\windows-safe\install_safe.py --workspace $work --register
if ($LASTEXITCODE -ne 0) { throw "Installation failed; review the error" }
```

如果没有 py 启动器但有可信的 Python 3.10+，用其绝对路径替代 py -3。不要使用绕过执行策略、管理员权限或陌生的 exe。

安装器校验固定 Git blob，应用补丁、编译 C#、验证离线 MCP 初始化与工具清单以及越界目录和非法任务 ID 拒绝行为，通过后才发布到 `%LOCALAPPDATA%\antigravity-turbo-safe\v0.3`。默认只有明确传入 --register 才注册 `gemini-app-safe`；配置不合法、同名冲突或编译测试失败均停止。原 MCP 配置保留其他字段，并创建独立备份。不会写入 GEMINI.md、全局插件、PATH，不下载任何外部文件，不启动 Gemini，不自动升级。

## 使用

重新启动 Antigravity，打开并登录 Gemini 桌面客户端。查看 MCP 工具中是否有 gemini-app-safe。首次使用只提交非敏感文字任务，例如：

> 请通过 gemini-app-safe 的 dispatch_async 派发一个独立任务，dir 填写安装时使用的 GeminiSafeWorkspace 绝对路径，brief_text 为“计算 17×19，并用一句话解释计算过程”。调用 collect 获取结果。遇到权限确认请提示我手动处理，不要自行批准。

注意：不要将整个工程目录、用户目录或磁盘关联给 Gemini。此版本拒绝指向更宽的已连接父目录。仅保留单工作区同步/异步派发、收取与状态工具；禁用跨会话追问、自动共享外脑档案及自动选择任务路由。Windows UIA 桥接通常向 Gemini 提交文字任务并读回回答，不代表 Gemini 可读取本地图纸或附件。原生目录功能及真实文件任务仍取决于客户端支持、授权和实测。额度消耗需在你自己的账号中观察，不保证独立额度或可用性。

## 注册恢复与卸载

若本体构建成功但配置注册失败，关闭 Antigravity 并解决配置错误/冲突，再运行：

```powershell
py -3 .\windows-safe\install_safe.py --register-existing
```

解除注册（使用安装时同一个 Python）：

```powershell
py -3 .\windows-safe\install_safe.py --unregister
```

只移除与安装记录完全一致的 gemini-app-safe MCP 项，保留其余配置、安装文件和任务数据。需要重装时，先解除注册、关闭所有桥接进程，备份并手动移走上述版本目录，再运行安装命令。无需自动递归删除正式工程。

## 测试边界与残余风险

- 已在线核对固定上游源码的 27 个文本替换锚点均匹配，云端流水线将执行完整 Python 构建、Windows C# 编译及离线冒烟测试。请查看具体构建记录判断是否成功；真实客户端端到端测试仍需实机完成。
- 仓库附带离线单元测试；安装器将在用户 Windows 机器上实际运行编译和离线 MCP 冒烟测试。未通过不得注册。
- 本地工作区白名单、重解析点及文件校验是应用级保护，不是操作系统安全沙箱；同用户权限的恶意程序、文件竞态和 Gemini 本身已有权限仍可能突破限制。
- 仍依赖 Windows UI 自动化与剪贴板，可能受窗口焦点、界面升级影响；任务文本及日志可能保存为明文，内容可能发送至 Google。
- 已禁用自动点击工具授权、自动重启、跳过备份、自动更新以及全局规则注入。不要在正式或保密工程上使用未经实机验证的候选版。
