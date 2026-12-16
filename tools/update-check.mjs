#!/usr/bin/env node
// update-check.mjs — Silent, non-blocking, zero-dependency version checker for Antigravity Turbo.
// Can be imported by ga-auto-router/hook.mjs OR run standalone as a CLI / detached background worker.

import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_VERSION_URL =
  process.env.AG_TURBO_VERSION_URL ||
  "https://raw.githubusercontent.com/keepliu28/antigravity-turbo/main/VERSION";

export const DEFAULT_CACHE_FILE =
  process.env.AG_TURBO_UPDATE_CACHE ||
  path.join(os.homedir(), ".gemini", "antigravity", "scratch", "ag-turbo-update-cache.json");

export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const NOTIFY_INTERVAL_MS = 24 * 60 * 60 * 1000; // max once per 24 hours

export function parseSemver(ver) {
  const clean = String(ver || "").trim().replace(/^v/i, "");
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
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

export function readLocalVersion(searchDirs = []) {
  const candidates = [
    ...searchDirs.map((d) => path.join(d, "VERSION")),
    path.join(__dirname, "VERSION"),
    path.resolve(__dirname, "..", "VERSION"),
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
  return "0.0.0";
}

export function readUpdateCache(cacheFile = DEFAULT_CACHE_FILE) {
  try {
    if (!fs.existsSync(cacheFile)) return {};
    const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeUpdateCache(data, cacheFile = DEFAULT_CACHE_FILE) {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(data, null, 2) + "\n", "utf8");
  } catch {
    // ignore
  }
}

export function fetchRemoteVersion(url = DEFAULT_VERSION_URL, timeoutMs = 3500) {
  return new Promise((resolve) => {
    try {
      const req = https.get(
        url,
        {
          headers: { "User-Agent": "antigravity-turbo-update-check" },
          timeout: timeoutMs,
        },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            resolve(null);
            return;
          }
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            body += chunk;
            if (body.length > 256) req.destroy();
          });
          res.on("end", () => {
            const firstLine = body.trim().split(/\r?\n/)[0]?.trim() || "";
            resolve(parseSemver(firstLine) ? firstLine : null);
          });
        },
      );
      req.on("timeout", () => {
        req.destroy();
        resolve(null);
      });
      req.on("error", () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

export function evaluateCachedUpdate({
  localVersion,
  cache,
  nowMs = Date.now(),
  notifyIntervalMs = NOTIFY_INTERVAL_MS,
}) {
  const latest = String(cache?.latestVersion || "").trim();
  const hasUpdate = Boolean(latest && parseSemver(localVersion) && compareSemver(latest, localVersion) > 0);
  if (!hasUpdate) {
    return { hasUpdate: false, shouldNotify: false, localVersion, latestVersion: latest || localVersion, notice: "" };
  }
  const lastAt = Number(cache?.lastNotifiedAt || 0);
  const lastVer = String(cache?.lastNotifiedVersion || "");
  const cooledDown = nowMs - lastAt >= notifyIntervalMs || compareSemver(latest, lastVer) > 0;
  const notice =
    `[AG-TURBO·新版本提醒] 检测到 Antigravity Turbo 新版本 v${latest}（当前 v${localVersion}）。` +
    `请在本次回复末尾用 1 句话轻声提醒用户：只需说「帮我更新 Antigravity Turbo 并跑冒烟测试」，即可自动升级、跑双平台冒烟体检并自动修复小问题（免手动折腾）。`;
  return {
    hasUpdate: true,
    shouldNotify: cooledDown,
    localVersion,
    latestVersion: latest,
    notice,
  };
}

async function runCli() {
  const args = process.argv.slice(2);
  const quiet = args.includes("--quiet");
  const jsonMode = args.includes("--json");
  const noNetwork = args.includes("--offline");
  const cacheIdx = args.indexOf("--cache");
  const cacheFile = cacheIdx >= 0 && args[cacheIdx + 1] ? args[cacheIdx + 1] : DEFAULT_CACHE_FILE;
  const localIdx = args.indexOf("--local-dir");
  const searchDirs = localIdx >= 0 && args[localIdx + 1] ? [args[localIdx + 1]] : [];

  const localVersion = readLocalVersion(searchDirs);
  const prev = readUpdateCache(cacheFile);
  let latestVersion = prev.latestVersion || null;
  let fetched = false;

  if (!noNetwork && process.env.AG_TURBO_NO_UPDATE_CHECK !== "1") {
    const remote = await fetchRemoteVersion(DEFAULT_VERSION_URL, quiet ? 3000 : 5000);
    if (remote) {
      latestVersion = remote;
      fetched = true;
    }
    writeUpdateCache(
      {
        ...prev,
        checkedAt: Date.now(),
        localVersion,
        latestVersion: latestVersion || prev.latestVersion || localVersion,
        sourceUrl: DEFAULT_VERSION_URL,
      },
      cacheFile,
    );
  }

  if (quiet) return;

  const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, localVersion) > 0);
  const result = {
    local_version: localVersion,
    latest_version: latestVersion || localVersion,
    update_available: hasUpdate,
    fetched_online: fetched,
    update_command: process.platform === "win32" ? "ag-turbo update" : "ag-turbo update",
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    return;
  }

  if (hasUpdate) {
    console.log(`🔔 发现新版本 / Update available: v${localVersion} → v${latestVersion}`);
    console.log("👉 运行 `ag-turbo update`（或直接对 Antigravity 说「帮我更新 Antigravity Turbo 并跑冒烟测试」）一键升级并自动冒烟自愈。");
  } else if (fetched) {
    console.log(`✅ 当前已是最新版本 / Already up to date: v${localVersion}`);
  } else {
    console.log(`ℹ️  当前本地版本 / Local version: v${localVersion}（离线或无法访问 GitHub，已跳过在线检测）`);
  }
}

const isMain = (() => {
  try {
    if (!process.argv[1]) return false;
    const a = import.meta.url;
    const b = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
})();

if (isMain) {
  runCli().catch(() => {
    process.exitCode = 0;
  });
}
