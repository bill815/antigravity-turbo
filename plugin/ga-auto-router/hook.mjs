#!/usr/bin/env node
// ga-auto-router: Antigravity PreInvocation Dual-Core Auto-Router (Bilingual ZH/EN)
// Runs on invocationNum === 0 (<80ms), checks mounted dirs, live GA pool slots,
// and context token pressure. Routes compute-heavy tasks to Gemini App async pool
// (Tier B) or dual-core scatter-gather (Tier C), while keeping quick Q&A, visual UI,
// privileged host ops, and high-risk actions on Antigravity (Tier A, silent).

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_STATE_DIR =
  process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA || os.tmpdir(), "antigravity-turbo", "state")
    : "/tmp/gemini-app-run-state";
const STATE_DIR = process.env.GEMINI_APP_RUN_STATE_DIR || DEFAULT_STATE_DIR;
const POOL_FILE = path.join(STATE_DIR, "conv_pool.json");
const CONFIG_FILE =
  process.env.GA_ROUTER_CONFIG_FILE ||
  path.join(os.homedir(), ".gemini", "antigravity", "scratch", "ga-router-config.json");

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
  /(双核战报|双核统计|省了多少(额度|token)|gemini\s*(进度|状态)|ga\s*(进度|状态|战报)|会话清单|统计会话状态|我要英文的|切回中文|switch.{0,12}english|switch.{0,12}chinese|dual[- ]?core stats|turbo stats)/i;

const RE_PURE_PRIVILEGED_OR_RISKY =
  /(git\s+push|npm\s+install|pnpm\s+install|pip\s+install|brew\s+install|删库|彻底删除|停服|轮换密钥|修改权限|生产库|正式发布|点发布|drop database|rotate keys|production deploy)/i;

const RE_FOREGROUND_PIPELINE =
  /(?:^|\s)\/(xpost|xvideo|browser|compact|plan|swarm|teamwork|ux-motion-polish)\b|(小红书|公众号|发\s*x|发推|存草稿|生图|配图|画张图|封面图|截屏|录屏|剪映|配音|字幕|ppt|幻灯片|点一下|打开网页|登录账号|open browser|take screenshot|generate image)/i;

const RE_COMPUTE_HEAVY =
  /(调研|研究|竞品|对比|评测|搜集|查资料|深挖|排查|审计|全仓|梳理|架构|分析|代码审查|review|扫描|找\s*bug|查一下.{0,12}原因|为什么.{0,12}(挂|错|慢|失败)|重构|写代码|实现|开发|模块|单测|单元测试|回归测试|补测试|测试覆盖|写脚本|脚本|批量|迁移|重写|优化性能|提速|写文档|长文|方案|起草|多版本|打擂台|总结.{0,12}(文件|代码|资料|日志)|整理.{0,12}(资料|代码|目录|日志)|写一个|做一套|升级|改造|\b(research|investigate|audit|codebase|refactor|implement|unit tests?|regression tests?|test coverage|benchmark|migrate|rewrite|optimize|architecture|competitor|compare|deep dive|summarize files|draft docs?|write a script)\b)/i;

const RE_DISPLAY_OR_FINISH =
  /(前端|界面|ui|ux|看板|仪表盘|可视化|图表|网页|预览|展示|交互|动效|浏览器|截图|推送|push|部署|发布|安装|install|页面|样式|动画|\b(frontend|dashboard|visuali[sz]e|chart|preview|interactive|webpage|browser|deploy|publish)\b)/i;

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
  if (!text) return { route: "A", heavy: false, reason: "empty", message: "" };
  if (RE_FORCE_LOCAL.test(text)) return { route: "A", heavy: false, reason: "force_local", message: "" };
  if (RE_META_STATUS.test(text)) return { route: "A", heavy: false, reason: "meta_status", message: "" };
  if (RE_SMALL_TALK_ONLY.test(text)) return { route: "A", heavy: false, reason: "small_talk", message: "" };

  const targetDir = cwd || workspacePaths[0] || "";
  const matchedMount = matchMountedDir(targetDir, pool?.mounts || []);
  const forceGa = RE_FORCE_GA.test(text);

  if (mode === "off" && !forceGa) {
    return { route: "A", heavy: false, reason: "mode_off", message: "" };
  }

  if (!matchedMount || !appRunning || !pool || pool.total === 0) {
    return {
      route: "A",
      heavy: false,
      reason: !matchedMount ? "unmounted" : !appRunning ? "app_offline" : "no_pool",
      message: "",
    };
  }

  const heavy = RE_HEAVY_THINK.test(text) || text.length >= 160;
  const highCtx = contextTokens >= highContextTokens;
  const slotInfo = `空闲 ${pool.idle}/${pool.total} 槽`;
  const ctxTag = highCtx ? `｜高水位上下文(${Math.round(contextTokens / 1000)}k)` : "";
  const heavyTag = heavy ? "，开启 heavy=true([重]思考档)" : "";

  if (forceGa) {
    return {
      route: "FORCE_B",
      heavy,
      reason: "explicit_ga",
      message:
        `[GA-AUTO·B档强制] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}。` +
        `用户明确指定交 GA 后台：立刻用 gemini-app.dispatch_async(dir="${targetDir}"${heavy ? ", heavy=true" : ""}) 异步派发` +
        `（旧会话未刷新工具时用 run_command WaitMsBeforeAsync=500 后台跑 gemini-app-run），0 阻塞并用一行播报进度。`,
    };
  }

  const computeHit = RE_COMPUTE_HEAVY.test(text);
  const displayHit = RE_DISPLAY_OR_FINISH.test(text);
  const foregroundPipeline = RE_FOREGROUND_PIPELINE.test(text);
  const privilegedOnly = RE_PURE_PRIVILEGED_OR_RISKY.test(text) && !computeHit;

  if (privilegedOnly) return { route: "A", heavy: false, reason: "privileged_or_risky", message: "" };
  if (foregroundPipeline && !computeHit) return { route: "A", heavy: false, reason: "foreground_pipeline", message: "" };

  const compactLen = text.replace(/\s+/g, "").length;
  if (compactLen <= 14 && !computeHit) {
    return { route: "A", heavy: false, reason: "short_quick_qa", message: "" };
  }

  if (pool.idle <= 0) {
    return { route: "A", heavy: false, reason: "pool_full", message: "" };
  }

  // Tier C: Dual-core parallel scatter-gather
  if ((computeHit && displayHit) || (computeHit && compactLen >= 65)) {
    const maxParallel = Math.min(pool.idle, 3);
    return {
      route: "C",
      heavy,
      reason: "dual_core_parallel",
      message:
        `[GA-AUTO·C档双核并行] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}。` +
        `检测到复合重活+前台展示/收尾：优先拆出 1~${maxParallel} 路调研/多文件排查/编码测试，立刻用 gemini-app.dispatch_async(dir="${targetDir}"${heavy ? ", heavy=true" : ""}) 并发甩进 GA 后台${heavyTag}；` +
        `反重力 0 阻塞同步做前台展示/架构骨架/宿主机验收，完成后 collect 合流，仅用一行告知用户后台分工。`,
    };
  }

  // Tier B: Background offload
  if (computeHit || (mode === "aggressive" && highCtx && RE_MEDIUM_WORK.test(text) && compactLen > 14)) {
    return {
      route: "B",
      heavy,
      reason: computeHit ? "compute_heavy" : "high_context_offload",
      message:
        `[GA-AUTO·B档后台分流] 目录已挂(${matchedMount})｜${slotInfo}${ctxTag}。` +
        `命中 GA 高杠杆重算区：立刻用 gemini-app.dispatch_async(dir="${targetDir}"${heavy ? ", heavy=true" : ""}) 异步派给 GA 后台执行${heavyTag}` +
        `（旧会话未刷新工具时用 run_command WaitMsBeforeAsync=500 跑 gemini-app-run），反重力只负责补全任务书、一行播报与收菜真机验收。`,
    };
  }

  return { route: "A", heavy: false, reason: "default_local", message: "" };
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

  const pool = readPoolSnapshot(POOL_FILE);
  if (!pool.exists || pool.total === 0) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  const targetDir = payload.cwd || (Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : "") || "";
  if (!matchMountedDir(targetDir, pool.mounts)) {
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

  if (!decision.message) {
    process.stdout.write('{"injectSteps":[]}');
    return;
  }

  if (statePath) {
    writeDebounceState(statePath, { lastStepKey: stepKey, route: decision.route, at: Date.now() });
  }

  process.stdout.write(
    JSON.stringify({
      injectSteps: [{ systemMessage: { systemMessage: decision.message } }],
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
