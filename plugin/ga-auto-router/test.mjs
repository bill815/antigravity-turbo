#!/usr/bin/env node
import assert from "node:assert/strict";
import { compareSemver, decideRoute, evaluateUpdateReminder, matchMountedDir } from "./hook.mjs";

const MOCK_POOL = { exists: true, total: 4, idle: 4, busy: 0, mounts: ["/Users/demo/workspace"] };
const CWD = "/Users/demo/workspace/my-app";

// 1. Tier A (silent): quick Q&A, meta commands, privileged ops, explicit local override
for (const text of [
  "你好",
  "thanks",
  "1+1=?",
  "看下双核战报",
  "我要英文的",
  "switch sidebar titles to English",
  "git push origin main",
  "帮我全仓重构，但你直接做",
  "Refactor the auth module, do it yourself",
]) {
  const res = decideRoute({ inputText: text, cwd: CWD, pool: MOCK_POOL, appRunning: true, contextTokens: 10000 });
  assert.equal(res.route, "A", `Expected A for "${text}", got ${res.route}`);
  assert.equal(res.message, "");
}

// 2. Tier B (Chinese + English compute-heavy)
for (const [text, expectHeavy] of [
  ["帮我全仓排查登录超时原因", true],
  ["Write unit tests and regression tests for the billing module", false],
  ["Deep dive competitor research on local AI coding tools", true],
]) {
  const res = decideRoute({ inputText: text, cwd: CWD, pool: MOCK_POOL, appRunning: true, contextTokens: 12000 });
  assert.equal(res.route, "B", `Expected B for "${text}", got ${res.route}`);
  assert.equal(res.heavy, expectHeavy);
}

// 3. Tier C (Dual-core parallel: compute + display)
for (const text of [
  "深度调研这 3 个开源框架并帮我做一个高颜值前端对比看板",
  "Audit the codebase performance bottlenecks and build an interactive dashboard",
]) {
  const res = decideRoute({ inputText: text, cwd: CWD, pool: MOCK_POOL, appRunning: true, contextTokens: 15000 });
  assert.equal(res.route, "C", `Expected C for "${text}", got ${res.route}`);
  assert.equal(res.heavy, true);
}

// 4. Mode off vs explicit force GA
assert.equal(
  decideRoute({ inputText: "全仓重构这个项目", cwd: CWD, pool: MOCK_POOL, appRunning: true, mode: "off" }).route,
  "A",
);
assert.equal(
  decideRoute({ inputText: "丢后台跑一下单测", cwd: CWD, pool: MOCK_POOL, appRunning: true, mode: "off" }).route,
  "FORCE_B",
);

// 5. High-context dynamic throttle (>60k tokens)
assert.equal(
  decideRoute({
    inputText: "Check these config files for timeout values and ports",
    cwd: CWD,
    pool: MOCK_POOL,
    appRunning: true,
    contextTokens: 75000,
    mode: "aggressive",
  }).route,
  "B",
);

// 6. Unmounted / Offline / Full pool graceful silent fallback
assert.equal(decideRoute({ inputText: "Refactor everything", cwd: "/tmp/other", pool: MOCK_POOL, appRunning: true }).route, "A");
assert.equal(decideRoute({ inputText: "Refactor everything", cwd: CWD, pool: MOCK_POOL, appRunning: false }).route, "A");
assert.equal(
  decideRoute({
    inputText: "Refactor everything",
    cwd: CWD,
    pool: { exists: true, total: 4, idle: 0, busy: 4, mounts: ["/Users/demo/workspace"] },
    appRunning: true,
  }).route,
  "A",
);

// 7. Media Factory (Nano Banana image / Lyria 3.5 music / TTS / 2D motion) & Content Dual-Core & Short Diag
const imgRes = decideRoute({ inputText: "帮我画一张暖米纸贴纸风封面底图", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(imgRes.route, "B");
assert.equal(imgRes.profile, "image");

const bgmRes = decideRoute({ inputText: "做一段 30 秒科技口播背景音乐 BGM", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(bgmRes.route, "B");
assert.equal(bgmRes.profile, "media");

const xpostRes = decideRoute({ inputText: "/xpost 写篇双核提效实战长文", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(xpostRes.route, "C");
assert.equal(xpostRes.profile, "xpost");

const pptRes = decideRoute({ inputText: "帮我做一份产品发布 PPT 幻灯片", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(pptRes.route, "C");

const shortDiagRes = decideRoute({ inputText: "为什么503不通了", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(shortDiagRes.route, "B");
assert.equal(shortDiagRes.profile, "audit");

const shortPriceRes = decideRoute({ inputText: "最低价com域名", cwd: CWD, pool: MOCK_POOL, appRunning: true });
assert.equal(shortPriceRes.route, "B");
assert.equal(shortPriceRes.profile, "research");

// Pure browser login / screenshot stays Tier A
assert.equal(decideRoute({ inputText: "打开网页登录账号", cwd: CWD, pool: MOCK_POOL, appRunning: true }).route, "A");

// 8. Cross-platform Windows drive-letter case & root matching
assert.equal(matchMountedDir("e:\\code\\my-app", ["E:\\Code"]), "E:\\Code");
assert.equal(matchMountedDir("E:\\Code", ["e:\\code\\"]), "e:\\code\\");
assert.equal(matchMountedDir("E:\\Code\\sub\\proj", ["E:\\"]), "E:\\");
assert.equal(matchMountedDir("D:\\Other\\proj", ["E:\\Code"]), "");
assert.equal(matchMountedDir("E:\\Any\\Proj", ["*"]), "*");

// 9. Update/smoke prompts stay Tier A (Antigravity foreground) + semver reminder cooldown
for (const text of ["帮我更新 Antigravity Turbo 并跑冒烟测试", "检查有没有新版本", "update antigravity-turbo and run smoke test"]) {
  const res = decideRoute({ inputText: text, cwd: CWD, pool: MOCK_POOL, appRunning: true });
  assert.equal(res.route, "A", `Expected A for "${text}", got ${res.route}`);
}
assert.equal(compareSemver("2.2.0", "2.1.9"), 1);
assert.equal(compareSemver("2.2.0", "2.2.0"), 0);
assert.equal(compareSemver("2.1.0", "2.2.0"), -1);

const now = 1_700_000_000_000;
assert.equal(evaluateUpdateReminder({ localVersion: "2.2.0", cache: { latestVersion: "2.2.0" }, nowMs: now }).shouldNotify, false);
const notify1 = evaluateUpdateReminder({ localVersion: "2.1.0", cache: { latestVersion: "2.2.0" }, nowMs: now });
assert.equal(notify1.shouldNotify, true);
assert.ok(notify1.notice.includes("v2.2.0"));
// Cooldown suppresses within 24h for same version
const notify2 = evaluateUpdateReminder({
  localVersion: "2.1.0",
  cache: { latestVersion: "2.2.0", lastNotifiedAt: now - 3600_000, lastNotifiedVersion: "2.2.0" },
  nowMs: now,
});
assert.equal(notify2.shouldNotify, false);
// Newer version breaks cooldown immediately
const notify3 = evaluateUpdateReminder({
  localVersion: "2.1.0",
  cache: { latestVersion: "2.3.0", lastNotifiedAt: now - 3600_000, lastNotifiedVersion: "2.2.0" },
  nowMs: now,
});
assert.equal(notify3.shouldNotify, true);

console.log("ALL PORTABLE GA-AUTO-ROUTER TESTS PASSED!");
