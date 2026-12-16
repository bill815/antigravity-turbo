#!/usr/bin/env node
// ga-auto-router: Antigravity PreInvocation Dual-Core Auto-Router (Bilingual ZH/EN)
// Runs on invocationNum === 0 (<80ms), checks mounted dirs, live GA pool slots,
// and context token pressure. Routes compute-heavy tasks to Gemini App async pool
// (Tier B) or dual-core scatter-gather (Tier C), while keeping quick Q&A, visual UI,
// privileged host ops, and high-risk actions on Antigravity (Tier A, silent).

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_STATE_DIR =
  process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA || os.tmpdir(), "antigravity-turbo", "state")
    : "/tmp/gemini-app-run-state";
const STATE_DIR = process.env.GEMINI_APP_RUN_STATE_DIR || DEFAULT_STATE_DIR;
const POOL_FILE = path.join(STATE_DIR, "conv_pool.json");
const CONFIG_FILE =
  process.env.GA_ROUTER_CONFIG_FILE ||
  path.join(os.homedir(), ".gemini", "antigravity", "scratch", "ga-router-config.json");
const UPDATE_CACHE_FILE =
  process.env.AG_TURBO_UPDATE_CACHE ||
  path.join(os.homedir(), ".gemini", "antigravity", "scratch", "ag-turbo-update-cache.json");
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const UPDATE_NOTIFY_INTERVAL_MS = 24 * 60 * 60 * 1000;

function parseSemver(ver) {
  const m = String(ver || "")
    .trim()
    .replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function readLocalTurboVersion() {
  const candidates = [
    path.join(__dirname, "VERSION"),
    path.resolve(__dirname, "..", "..", "VERSION"),
    path.join(os.homedir(), ".local", "share", "antigravity-turbo", "VERSION"),
    path.join(process.env.LOCALAPPDATA || "", "antigravity-turbo", "VERSION"),
  ];
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) {
        const v = fs.readFileSync(p, "utf8").trim();
        if (parseSemver(v)) return v;
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function findUpdateCheckerScript() {
  const candidates = [
    path.join(__dirname, "update-check.mjs"),
    path.resolve(__dirname, "..", "..", "tools", "update-check.mjs"),
    path.join(os.homedir(), ".local", "share", "antigravity-turbo", "tools", "update-check.mjs"),
    path.join(process.env.LOCALAPPDATA || "", "antigravity-turbo", "tools", "update-check.mjs"),
  ];
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return "";
}

export function evaluateUpdateReminder({
  localVersion,
  cache,
  nowMs = Date.now(),
  notifyIntervalMs = UPDATE_NOTIFY_INTERVAL_MS,
}) {
  const latest = String(cache?.latestVersion || "").trim();
  if (!localVersion || !latest || compareSemver(latest, localVersion) <= 0) {
    return { shouldNotify: false, notice: "", latestVersion: latest || localVersion };
  }
  const lastAt = Number(cache?.lastNotifiedAt || 0);
  const lastVer = String(cache?.lastNotifiedVersion || "");
  const cooledDown = nowMs - lastAt >= notifyIntervalMs || compareSemver(latest, lastVer) > 0;
  if (!cooledDown) {
    return { shouldNotify: false, notice: "", latestVersion: latest };
  }
  return {
    shouldNotify: true,
    latestVersion: latest,
    notice:
      `[AG-TURBO·新版本提醒] 检测到 Antigravity Turbo 新版本 v${latest}（当前 v${localVersion}）。` +
      `请在本次回复末尾用 1 句话轻声提醒用户：只需说「帮我更新 Antigravity Turbo 并跑冒烟测试」，即可一键升级、自动走双平台冒烟自检并修复小问题。`,
  };
}

function maybeCheckAndBuildUpdateNotice(cacheFile = UPDATE_CACHE_FILE) {
  if (process.env.AG_TURBO_NO_UPDATE_CHECK === "1") return "";
  const localVersion = readLocalTurboVersion();
  if (!localVersion) return "";

  let cache = {};
  try {
    if (fs.existsSync(cacheFile)) {
      cache = JSON.parse(fs.readFileSync(cacheFile, "utf8")) || {};
    }
  } catch {
    cache = {};
  }

  const now = Date.now();
  const checkedAt = Number(cache.checkedAt || 0);
  if (!checkedAt || now - checkedAt >= UPDATE_CHECK_INTERVAL_MS) {
    const checker = findUpdateCheckerScript();
    if (checker) {
      try {
        const child = spawn(process.execPath, [checker, "--quiet", "--cache", cacheFile], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        child.unref();
      } catch {
        // never block or crash hook on background update check
      }
    }
  }

  const evalRes = evaluateUpdateReminder({ localVersion, cache, nowMs: now });
  if (!evalRes.shouldNotify) return "";

  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(
      cacheFile,
      JSON.stringify(
        {
          ...cache,
          localVersion,
          lastNotifiedAt: now,
          lastNotifiedVersion: evalRes.latestVersion,
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
  } catch {
    // ignore
  }
  return evalRes.notice;
}

export function loadRouterConfig(configFile = CONFIG_FILE) {
  let fileCfg = {};
  try {
    if (fs.existsSync(configFile)) {
      fileCfg = JSON.parse(fs.readFileSync(configFile, "utf8")) || {};
    }
  } catch {
    fileCfg = {};
  }
  const mode = String(process.env.GA_ROUTER_MODE || fileCfg.mode || "aggressive").toLowerCase();
  const highContextTokens = Number(
    process.env.GA_ROUTER_HIGH_CONTEXT_TOKENS || fileCfg.highContextTokens || 60000,
  );
  return {
    mode: ["aggressive", "balanced", "off"].includes(mode) ? mode : "aggressive",
    highContextTokens: Number.isFinite(highContextTokens) && highContextTokens > 0 ? highContextTokens : 60000,
  };
}

// ---- Bilingual Classification Patterns (ZH + EN) ----
const RE_FORCE_LOCAL =
  /(你直接做|别用\s*ga|不用\s*ga|不要用\s*ga|别派|本地直接做|反重力直接|不要走后台|自己直接做|不要交给\s*ga|do it yourself|don'?t use ga|no ga|handle locally|run locally)/i;

const RE_FORCE_GA =
  /(?:^|\s)\/(ga|gemini)\b|(丢给\s*(ga|gemini)|派给\s*(ga|gemini|桌面版)|放后台跑|丢后台跑|交给\s*(ga|gemini)|让\s*(ga|gemini)\s*(做|跑|查|写|改|看|帮)|send to ga|offload to ga|run in gemini app|dispatch to gemini)/i;

const RE_META_STATUS =
  /(双核战报|双核统计|省了多少(额度|token)|gemini\s*(进度|状态)|ga\s*(进度|状态|战报)|会话清单|统计会话状态|我要英文的|切回中文|更新\s*(antigravity[- ]?turbo|ag[- ]?turbo|双核)|冒烟测试|检查(有没有)?新版|switch.{0,12}english|switch.{0,12}chinese|dual[- ]?core stats|turbo stats|update antigravity[- ]?turbo|smoke test)/i;

const RE_PURE_PRIVILEGED_OR_RISKY =
  /(git\s+push|npm\s+install|pnpm\s+install|pip\s+install|brew\s+install|删库|彻底删除|停服|轮换密钥|修改权限|生产库|正式发布|点发布|drop database|rotate keys|production deploy)/i;

const RE_FOREGROUND_ONLY =
  /(?:^|\s)\/(browser|compact|plan|swarm|teamwork)\b|(截屏|录屏|剪映|点一下|打开网页|登录账号|存草稿|挂主页置顶|open browser|take screenshot)/i;

const RE_MEDIA_IMAGE =
  /(生图|配图|画张图|画一张|画个图|概念图|插画|封面图|封面底图|贴纸图|架构图|信息图|对比卡|nano\s*banana|图生图|多模态看图|审截图|批量看图|\b(generate images?|draw an? image|illustration|cover art|infographic|diagram image)\b)/i;

const RE_MEDIA_AUDIO_VIDEO =
  /(做音乐|配乐|背景音乐|\bbgm\b|写首歌|生成音乐|合成语音|配音|\btts\b|双人播客|做视频|动效视频|b-?roll|看录屏|找切点|lyria|\b(generate music|background music|soundtrack|voiceover|text to speech|motion video)\b)/i;

const RE_CONTENT_PIPELINE =
  /(?:^|\s)\/(xpost|xvideo)\b|(写篇|写个|发\s*x|发推|推特长文|公众号|小红书|对标拆解|选题库|ppt|幻灯片|演示文稿|\b(slides?|presentation|tweet thread|long[- ]?form article)\b)/i;

const RE_SHORT_DIAG_OR_RESEARCH =
  /(不通|报错|503|502|500|超时|重启|挂了|崩溃|查日志|找回|为什么.{0,8}(错|慢|挂|不通|失败)|最低价|比价|溯源|调研|搜一下|查一下|读\s*pdf|看\s*pdf|\b(503|timeout|crash|debug logs?|root cause|price compare|research)\b)/i;

const RE_COMPUTE_HEAVY =
  /(调研|研究|竞品|对比|评测|搜集|查资料|深挖|溯源|比价|排查|审计|全仓|梳理|架构|分析|代码审查|review|扫描|找\s*bug|查一下.{0,12}原因|为什么.{0,12}(挂|错|慢|失败|不通)|重构|写代码|实现|开发|模块|单测|单元测试|回归测试|补测试|测试覆盖|写脚本|脚本|批量|迁移|重写|优化性能|提速|写文档|长文|方案|起草|多版本|打擂台|盲验|独立复验|总结.{0,12}(文件|代码|资料|日志|pdf)|整理.{0,12}(资料|代码|目录|日志)|写一个|做一套|升级|改造|\b(research|investigate|audit|codebase|refactor|implement|unit tests?|regression tests?|test coverage|benchmark|migrate|rewrite|optimize|architecture|competitor|compare|deep dive|summarize files|draft docs?|write a script|blind review)\b)/i;

const RE_DISPLAY_OR_FINISH =
  /(前端|界面|ui|ux|看板|仪表盘|可视化|图表|网页|预览|展示|交互|动效|浏览器|截图|推送|push|部署|发布|安装|install|页面|样式|动画|存草稿|留页|\b(frontend|dashboard|visuali[sz]e|chart|preview|interactive|webpage|browser|deploy|publish)\b)/i;

const RE_HEAVY_THINK =
  /(架构|方案|深度|疑难|审计|重构|全仓|竞品|对比|评测|打擂台|优化性能|提速|设计|排查|为什么|根因|10x|100x|破界|\b(architecture|deep dive|audit|refactor|root cause|benchmark|competitor|design system|optimize)\b)/i;

const RE_MEDIUM_WORK =
  /(改|修|写|查|看|加|做|补|查错|\b(debug|test|fix|add|update|refactor|check|read|edit|inspect)\b)/i;

const RE_SMALL_TALK_ONLY =
  /^(你好|在吗|谢谢|好的|ok|okay|thanks?|thank you|got it|hi|hello|收到|明白|继续|嗯|行|好|可以|太棒了|不错|赞|牛|哈哈)[！!。.~～\s]*$/i;

function pidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return err && err.code === "EPERM";
  }
}

export function readPoolSnapshot(poolFile = POOL_FILE) {
  try {
    if (!fs.existsSync(poolFile)) {
      return { exists: false, total: 0, idle: 0, busy: 0, mounts: [] };
    }
    const raw = JSON.parse(fs.readFileSync(poolFile, "utf8"));
    const convs = (raw && raw.conversations) || {};
    let idle = 0;
    let busy = 0;
    const mounts = new Set();
    for (const entry of Object.values(convs)) {
      if (!entry || typeof entry !== "object") continue;
      if (entry.mount_dir) mounts.add(String(entry.mount_dir));
      if (entry.status === "busy" && pidAlive(entry.busy_pid)) {
        busy += 1;
      } else {
        idle += 1;
      }
    }
    return {
      exists: true,
      total: idle + busy,
      idle,
      busy,
      mounts: [...mounts].sort(),
    };
  } catch {
    return { exists: false, total: 0, idle: 0, busy: 0, mounts: [] };
  }
}

function safeRealpath(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

function normalizeComparePath(p, win32 = process.platform === "win32") {
  let s = String(p || "").trim();
  if (!s) return "";
  if (win32) {
    s = s.replace(/\//g, "\\");
    // Collapse duplicate backslashes except UNC prefix
    if (s.startsWith("\\\\")) {
      s = "\\\\" + s.slice(2).replace(/\\+/g, "\\");
    } else {
      s = s.replace(/\\+/g, "\\");
    }
    if (s.length > 3 && s.endsWith("\\")) {
      s = s.replace(/\\+$/, "");
    }
    return s.toLowerCase();
  }
  s = s.replace(/\/+/g, "/");
  if (s.length > 1 && s.endsWith("/")) {
    s = s.replace(/\/+$/, "");
  }
  return s;
}

export function matchMountedDir(targetDir, mounts) {
  if (!targetDir || !Array.isArray(mounts) || mounts.length === 0) return "";
  const isWinStyle =
    process.platform === "win32" ||
    /^[a-zA-Z]:[\\/]/.test(String(targetDir)) ||
    mounts.some((m) => /^[a-zA-Z]:[\\/]/.test(String(m)));
  const canonTarget = normalizeComparePath(
    isWinStyle && process.platform !== "win32" ? targetDir : safeRealpath(targetDir),
    isWinStyle,
  );
  const sep = isWinStyle ? "\\" : "/";
  for (const m of mounts) {
    if (String(m).trim() === "*") return "*";
    const canonMount = normalizeComparePath(
      isWinStyle && process.platform !== "win32" ? m : safeRealpath(m),
      isWinStyle,
    );
    if (!canonMount) continue;
    const prefix = canonMount.endsWith(sep) ? canonMount : canonMount + sep;
    if (canonTarget === canonMount || canonTarget.startsWith(prefix)) {
      return m;
    }
  }
  return "";
}

export function isGeminiAppRunning() {
  try {
    if (process.platform === "win32") {
      const out = execFileSync(
        "tasklist",
        ["/FI", "IMAGENAME eq Gemini.exe", "/FO", "CSV", "/NH"],
        { encoding: "utf8", timeout: 1500, windowsHide: true },
      );
      return out.toLowerCase().includes("gemini.exe");
    }
    execFileSync("pgrep", ["-x", "Gemini"], { stdio: "ignore", timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

export function readContextTokensFromTranscript(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return 0;
  let fd = null;
  try {
    const stat = fs.statSync(transcriptPath);
    if (stat.size === 0) return 0;
    const chunkSize = Math.min(stat.size, 256 * 1024);
    const buf = Buffer.alloc(chunkSize);
    fd = fs.openSync(transcriptPath, "r");
    fs.readSync(fd, buf, 0, chunkSize, stat.size - chunkSize);
    const lines = buf.toString("utf8").split("\n");
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i].trim();
      if (!line || !line.startsWith("{")) continue;
      try {
        const obj = JSON.parse(line);
        if (obj.type !== "PLANNER_RESPONSE") continue;
        const usage =
          obj.usage ||
          obj.tokenUsage ||
          obj.metadata?.tokenUsage ||
          obj.plannerResponse?.usage ||
          null;
        if (usage && typeof usage === "object") {
          const total =
            Number(usage.promptTokens || usage.inputTokens || usage.totalTokens || 0) +
            Number(usage.cachedContentTokenCount || 0);
          if (total > 0) return total;
        }
      } catch {
        continue;
      }
    }
    return 0;
  } catch {
    return 0;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function readDebounceState(statePath) {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return {};
  }
}

function writeDebounceState(statePath, data) {
  try {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, JSON.stringify(data), "utf8");
  } catch {
    // ignore
  }
}

export function inferProfile(text) {
  if (RE_MEDIA_IMAGE.test(text)) return "image";
  if (RE_MEDIA_AUDIO_VIDEO.test(text)) return "media";
  if (/(?:^|\s)\/xpost\b|(发\s*x|发推|推特长文|公众号|小红书)/i.test(text)) return "xpost";
  if (/(前端|界面|\bui\b|\bux\b|审美|原型|打擂台|看板|仪表盘)/i.test(text)) return "ui";
  if (/(调研|竞品|比价|溯源|查资料|深挖|最低价|\b(research|competitor|compare)\b)/i.test(text)) return "research";
  if (/(审计|排查|盲验|代码审查|review|报错|不通|503|日志|为什么|根因|\b(audit|debug|root cause|blind review)\b)/i.test(text)) {
    return "audit";
  }
  return "code";
}

export function decideRoute({
  inputText,
  cwd,
  workspacePaths = [],
  pool,
  appRunning,
  contextTokens = 0,
  mode = "aggressive",
  highContextTokens = 60000,
}) {
  const text = String(inputText || "").trim();
  if (!text) return { route: "A", heavy: false, profile: "", reason: "empty", message: "" };
  if (RE_FORCE_LOCAL.test(text)) return { route: "A", heavy: false, profile: "", reason: "force_local", message: "" };
  if (RE_META_STATUS.test(text)) return { route: "A", heavy: false, profile: "", reason: "meta_status", message: "" };
  if (RE_SMALL_TALK_ONLY.test(text)) return { route: "A", heavy: false, profile: "", reason: "small_talk", message: "" };

  const targetDir = cwd || workspacePaths[0] || "";
  const matchedMount = matchMountedDir(targetDir, pool?.mounts || []);
  const forceGa = RE_FORCE_GA.test(text);

  if (mode === "off" && !forceGa) {
    return { route: "A", heavy: false, profile: "", reason: "mode_off", message: "" };
  }

  if (!matchedMount || !appRunning || !pool || pool.total === 0) {
    return {
      route: "A",
      heavy: false,
      profile: "",
      reason: !matchedMount ? "unmounted" : !appRunning ? "app_offline" : "no_pool",
      message: "",
    };
  }

  const heavy = RE_HEAVY_THINK.test(text) || text.length >= 160;
  const highCtx = contextTokens >= highContextTokens;
  const profile = inferProfile(text);
  const slotInfo = `空闲 ${pool.idle}/${pool.total} 槽`;
  const ctxTag = highCtx ? `｜高水位上下文(${Math.round(contextTokens / 1000)}k)` : "";
  const heavyTag = heavy ? "，开启 heavy=true([重]思考档)" : "";
  const profArg = profile ? `, profile="${profile}"` : "";

  if (forceGa) {
    return {
      route: "FORCE_B",
      heavy,
      profile,
      reason: "explicit_ga",
      message:
        `[GA-AUTO·B档强制] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}｜外脑=${profile}。` +
        `用户明确指定交 GA 后台：立刻用 gemini-app.dispatch_async(dir="${targetDir}"${profArg}${heavy ? ", heavy=true" : ""}) 异步派发` +
        `（旧会话未刷新工具时用 run_command WaitMsBeforeAsync=500 后台跑 gemini-app-run），成品落盘、只收 ≤12 行路径清单，并用一行播报进度。`,
    };
  }

  const imageHit = RE_MEDIA_IMAGE.test(text);
  const mediaHit = RE_MEDIA_AUDIO_VIDEO.test(text);
  const contentHit = RE_CONTENT_PIPELINE.test(text);
  const shortDiagHit = RE_SHORT_DIAG_OR_RESEARCH.test(text);
  const computeHit = RE_COMPUTE_HEAVY.test(text) || shortDiagHit;
  const displayHit = RE_DISPLAY_OR_FINISH.test(text);
  const foregroundOnly = RE_FOREGROUND_ONLY.test(text);
  const privilegedOnly = RE_PURE_PRIVILEGED_OR_RISKY.test(text) && !computeHit && !imageHit && !mediaHit;

  if (privilegedOnly) return { route: "A", heavy: false, profile: "", reason: "privileged_or_risky", message: "" };
  if (foregroundOnly && !computeHit && !imageHit && !mediaHit && !contentHit) {
    return { route: "A", heavy: false, profile: "", reason: "foreground_only", message: "" };
  }

  const compactLen = text.replace(/\s+/g, "").length;
  if (compactLen <= 14 && !computeHit && !imageHit && !mediaHit && !contentHit) {
    return { route: "A", heavy: false, profile: "", reason: "short_quick_qa", message: "" };
  }

  if (pool.idle <= 0) {
    return { route: "A", heavy: false, profile: "", reason: "pool_full", message: "" };
  }

  // Tier B (Media Factory): Nano Banana image gen / Lyria 3.5 music / TTS / 2D motion / multimodal inspection
  if ((imageHit || mediaHit) && !contentHit && !displayHit) {
    const mediaProfile = imageHit ? "image" : "media";
    const mediaDesc = imageHit
      ? "GA 内置 Nano Banana 2048px 生图/信息图引擎（0 反重力生图额度）"
      : "GA 内置 Lyria 3.5 音乐 / TTS 配音 / 2D 动效视频与多模态看图引擎";
    return {
      route: "B",
      heavy: false,
      profile: mediaProfile,
      reason: imageHit ? "ga_media_image" : "ga_media_audio_video",
      message:
        `[GA-AUTO·B档媒体外包] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}｜外脑=${mediaProfile}。` +
        `优先走 ${mediaDesc}：立刻用 gemini-app.dispatch_async(dir="${targetDir}", profile="${mediaProfile}") 传极简主题与目标落盘路径` +
        `（GA 自己读 .ga-brain 审美规范并落盘文件，只回 ≤12 行路径清单，反重力最后拿图/音频验收）。`,
    };
  }

  // Tier C: Dual-core parallel scatter-gather (Content/PPT/Video pipelines OR Compute+Display)
  if (contentHit || (computeHit && displayHit) || (computeHit && compactLen >= 65) || ((imageHit || mediaHit) && displayHit)) {
    const maxParallel = Math.min(pool.idle, 3);
    return {
      route: "C",
      heavy,
      profile,
      reason: contentHit ? "content_dual_core" : "dual_core_parallel",
      message:
        `[GA-AUTO·C档双核并行] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}｜外脑=${profile}。` +
        `检测到复合/内容/多媒体任务：优先拆出 1~${maxParallel} 路重活（联网调研/资料脱水/Nano Banana 生图/Lyria BGM/初稿自检/多版原型/排查单测）` +
        `用 gemini-app.dispatch_async(dir="${targetDir}"${profArg}${heavy ? ", heavy=true" : ""}) 并发甩进 GA 后台${heavyTag}；` +
        `反重力 0 阻塞专注前台定调/交互展示/存草稿留页与终验，收 ≤12 行路径清单后合流，仅用一行告知用户后台分工。`,
    };
  }

  // Tier B: Background offload
  if (computeHit || (mode === "aggressive" && highCtx && RE_MEDIUM_WORK.test(text) && compactLen > 14)) {
    return {
      route: "B",
      heavy,
      profile,
      reason: shortDiagHit ? "short_diag_or_research" : computeHit ? "compute_heavy" : "high_context_offload",
      message:
        `[GA-AUTO·B档后台分流] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}｜外脑=${profile}。` +
        `命中 GA 高杠杆重算区：立刻用 gemini-app.dispatch_async(dir="${targetDir}"${profArg}${heavy ? ", heavy=true" : ""}) 异步派给 GA 后台执行${heavyTag}` +
        `（旧会话未刷新工具时用 run_command WaitMsBeforeAsync=500 跑 gemini-app-run），产物落盘只回 ≤12 行清单，反重力负责一行播报与真机验收。`,
    };
  }

  return { route: "A", heavy: false, profile: "", reason: "default_local", message: "" };
}

function main() {
  let raw = "";
  try {
    raw = fs.readFileSync(0, "utf8");
  } catch {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }
  if (!raw.trim()) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  if (Number(payload.invocationNum || 0) !== 0) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  const inputText = String(payload.lastUserInput || "").trim();
  if (!inputText) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  const cfg = loadRouterConfig();
  const artifactDir = payload.artifactDirectoryPath || "";
  const convId = payload.conversationId || "unknown";
  const stepKey = `${convId}:${payload.initialNumSteps ?? 0}:${inputText.slice(0, 48)}`;
  const statePath = artifactDir ? path.join(artifactDir, "scratch", ".ga_router_hook_state.json") : "";
  if (statePath) {
    const prev = readDebounceState(statePath);
    if (prev.lastStepKey === stepKey) {
      process.stdout.write('{"injectSteps":[]}');
      return;
    }
  }

  const updateNotice = RE_SMALL_TALK_ONLY.test(inputText) ? "" : maybeCheckAndBuildUpdateNotice();

  const pool = readPoolSnapshot(POOL_FILE);
  if (!pool.exists || pool.total === 0) {
    if (updateNotice) {
      process.stdout.write(JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: updateNotice } }] }));
      return;
    }
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  const targetDir = payload.cwd || (Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : "") || "";
  if (!matchMountedDir(targetDir, pool.mounts)) {
    if (updateNotice) {
      process.stdout.write(JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: updateNotice } }] }));
      return;
    }
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  const appRunning = isGeminiAppRunning();
  const contextTokens = readContextTokensFromTranscript(payload.transcriptPath || "");
  const decision = decideRoute({
    inputText,
    cwd: payload.cwd,
    workspacePaths: payload.workspacePaths || [],
    pool,
    appRunning,
    contextTokens,
    mode: cfg.mode,
    highContextTokens: cfg.highContextTokens,
  });

  const finalMessage = [decision.message, updateNotice].filter(Boolean).join("\n");
  if (!finalMessage) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  if (statePath) {
    writeDebounceState(statePath, { lastStepKey: stepKey, route: decision.route, at: Date.now() });
  }

  process.stdout.write(
    JSON.stringify({
      injectSteps: [{ systemMessage: { systemMessage: finalMessage } }],
    }),
  );
}

const isMain = (() => {
  try {
    if (!process.argv[1]) return false;
    const a = import.meta.url;
    const b = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    const a = import.meta.url;
    const b = pathToFileURL(process.argv[1] || "").href;
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
})();

if (isMain) {
  main();
}
