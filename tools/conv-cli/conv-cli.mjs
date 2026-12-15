#!/usr/bin/env node
// conv-cli: Antigravity 左侧会话自动命名与双语状态看板（中文 / English 一键切换）
// 用法 / Usage:
//   conv-cli lang [zh|en]                   查看或切换左侧标题与清单语言（默认 zh）
//   conv-cli set <id|self> <status> <title> 设置状态图标与标题（兼容中英文状态词）
//   conv-cli status <id|self> <status>      只改状态图标，保留原标题
//   conv-cli list [--all] [--group]         按最近更新时间列出全部会话与状态统计
//   conv-cli dump                           导出 JSON（id、title、first、run、updated），供批量整理/翻译
// 需在 Antigravity 终端内运行（依赖 ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN）。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CONFIG_PATH =
  process.env.AG_TURBO_CONV_CONFIG ||
  path.join(os.homedir(), ".gemini", "antigravity", "scratch", "conv-cli-config.json");

export const CANONICAL_STATUSES = [
  { key: "in_progress", icon: "🔄", zh: "进行中", en: "In Progress", aliases: ["进行中", "in_progress", "in-progress", "doing", "active", "running", "wip"] },
  { key: "pending", icon: "❔", zh: "待定", en: "Pending", aliases: ["待定", "pending", "todo", "tbd", "open"] },
  { key: "paused", icon: "⏸️", zh: "搁置", en: "Paused", aliases: ["搁置", "paused", "hold", "on_hold", "blocked"] },
  { key: "done", icon: "✅", zh: "已完成", en: "Done", aliases: ["已完成", "完成", "done", "completed", "finished"] },
  { key: "dropped", icon: "❌", zh: "放弃", en: "Dropped", aliases: ["放弃", "取消", "dropped", "canceled", "cancelled", "abandoned"] },
];

const UNTAGGED = { key: "untagged", icon: "·", zh: "未整理", en: "Untagged" };

export function normalizeLang(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["en", "english", "eng", "英文", "英语"].includes(s)) return "en";
  if (["zh", "cn", "zh-cn", "chinese", "中文", "汉语"].includes(s)) return "zh";
  return "";
}

export function loadLang(configPath = CONFIG_PATH) {
  const envLang = normalizeLang(process.env.AG_TURBO_LANG);
  if (envLang) return envLang;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return normalizeLang(raw?.lang) || "zh";
  } catch {
    return "zh";
  }
}

export function saveLang(lang, configPath = CONFIG_PATH) {
  const norm = normalizeLang(lang);
  if (!norm) throw new Error("Language must be 'zh' or 'en'");
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify({ lang: norm, updatedAt: new Date().toISOString() }, null, 2), "utf8");
  return norm;
}

export function resolveStatus(input) {
  const s = String(input || "").trim().toLowerCase();
  return CANONICAL_STATUSES.find((item) => item.aliases.some((a) => a.toLowerCase() === s)) || null;
}

export function parseTitle(title = "") {
  const hit = CANONICAL_STATUSES.find((item) => title.startsWith(item.icon));
  if (hit) return { status: hit, icon: hit.icon, name: title.slice(hit.icon.length).trim() };
  return { status: null, icon: null, name: title.trim() };
}

export function formatAgo(t, lang = "zh") {
  if (!t) return lang === "en" ? "unknown" : "未知";
  const m = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000));
  if (lang === "en") {
    if (m < 1) return "now";
    if (m < 60) return `${m}m`;
    if (m < 1440) return `${Math.floor(m / 60)}h`;
    if (m < 43200) return `${Math.floor(m / 1440)}d`;
    return `${Math.floor(m / 43200)}mo`;
  }
  if (m < 1) return "刚刚";
  if (m < 60) return `${m}分钟前`;
  if (m < 1440) return `${Math.floor(m / 60)}小时前`;
  if (m < 43200) return `${Math.floor(m / 1440)}天前`;
  return `${Math.floor(m / 43200)}个月前`;
}

function getApiEnv() {
  const { ANTIGRAVITY_LS_ADDRESS: addr, ANTIGRAVITY_CSRF_TOKEN: csrf, ANTIGRAVITY_CONVERSATION_ID: self } = process.env;
  if (!addr || !csrf) {
    console.error("请在 Antigravity 终端内运行 / Run inside an Antigravity terminal (missing ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN).");
    process.exit(1);
  }
  return { addr, csrf, self };
}

async function callApi(method, body) {
  const { addr, csrf } = getApiEnv();
  const r = await fetch(`http://${addr}/product.v1.ConversationService/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Connect-Protocol-Version": "1",
      "x-antigravity-csrf-token": csrf,
    },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} failed (${r.status}): ${t}`);
  return JSON.parse(t || "{}");
}

async function listAll(includeArchived) {
  const out = [];
  let pageToken;
  do {
    const d = await callApi("ListConversations", {
      pageSize: 100,
      includeArchived,
      ...(pageToken ? { pageToken } : {}),
    });
    out.push(...(d.conversations || []));
    pageToken = d.nextPageToken;
  } while (pageToken);
  return out;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const lang = loadLang();

  if (cmd === "lang") {
    if (!args[0]) {
      console.log(lang === "en" ? `Current sidebar language: en (English)` : `当前左侧标题语言：zh（中文）`);
      return;
    }
    const next = saveLang(args[0]);
    console.log(
      next === "en"
        ? "Sidebar title language switched to: en (English). New summaries will use concise English titles."
        : "左侧标题语言已切换为：zh（中文）。后续会话将自动使用简明中文标题。",
    );
    return;
  }

  const { self } = getApiEnv();
  const resolveId = (id) => (id === "self" ? self : id);

  async function setTitle(id, statusInput, name) {
    const st = resolveStatus(statusInput);
    if (!st) {
      const valid = CANONICAL_STATUSES.map((s) => `${s.zh}/${s.key}`).join(" | ");
      throw new Error(`Invalid status "${statusInput}". Allowed: ${valid}`);
    }
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("Title cannot be empty");
    const title = `${st.icon} ${cleanName}`;
    await callApi("UpdateConversation", { conversationId: id, annotations: { title } });
    console.log(lang === "en" ? `Updated: ${title}` : `已更新：${title}`);
  }

  if (cmd === "set") {
    const [id, status, ...rest] = args;
    await setTitle(resolveId(id), status, rest.join(" "));
    return;
  }

  if (cmd === "status") {
    const [id, status] = args;
    const c = (await callApi("GetConversation", { conversationId: resolveId(id) })).conversation;
    const { name } = parseTitle(c.annotations?.title || c.state?.summary);
    await setTitle(resolveId(id), status, name);
    return;
  }

  if (cmd === "dump") {
    const cs = await listAll(false);
    console.log(
      JSON.stringify(
        cs.map((c) => ({
          id: c.id,
          title: c.annotations?.title || "",
          first: (c.state?.summary || "").slice(0, 120),
          run: c.state?.runState,
          updated: c.state?.updateTime,
        })),
        null,
        2,
      ),
    );
    return;
  }

  const cs = (await listAll(args.includes("--all"))).sort((a, b) =>
    (b.state?.updateTime || "").localeCompare(a.state?.updateTime || ""),
  );
  const allStatuses = [...CANONICAL_STATUSES, UNTAGGED];
  const labelOf = (st) => (lang === "en" ? st.en : st.zh);
  const emptyTitle = lang === "en" ? "(Empty chat)" : "（空会话）";

  if (!args.includes("--group")) {
    const count = {};
    const lines = cs.map((c) => {
      const parsed = parseTitle(c.annotations?.title || "");
      const st =
        parsed.status ||
        (c.state?.runState === "RUN_STATE_RUNNING" ? CANONICAL_STATUSES[0] : UNTAGGED);
      count[st.key] = (count[st.key] || 0) + 1;
      const agoStr = formatAgo(c.state?.updateTime, lang);
      const padAgo = lang === "en" ? agoStr.padEnd(5, " ") : agoStr.padEnd(5, "　");
      return `${st.icon} ${padAgo} ${parsed.name || c.state?.summary?.slice(0, 36) || emptyTitle}`;
    });
    const summaryParts = allStatuses
      .filter((s) => count[s.key])
      .map((s) => `${s.icon}${labelOf(s)} ${count[s.key]}`)
      .join("  ");
    const header =
      lang === "en"
        ? `Total ${cs.length} | ${summaryParts}\n`
        : `会话总数 ${cs.length}｜${summaryParts}\n`;
    console.log(header);
    console.log(lines.join("\n"));
    return;
  }

  const groups = {};
  for (const c of cs) {
    const parsed = parseTitle(c.annotations?.title || "");
    const st =
      parsed.status ||
      (c.state?.runState === "RUN_STATE_RUNNING" ? CANONICAL_STATUSES[0] : UNTAGGED);
    const agoStr = formatAgo(c.state?.updateTime, lang);
    (groups[st.key] ||= []).push(`${agoStr}  ${parsed.name || c.state?.summary?.slice(0, 36) || emptyTitle}`);
  }
  const summaryParts = allStatuses
    .filter((s) => groups[s.key])
    .map((s) => `${s.icon}${labelOf(s)} ${groups[s.key].length}`)
    .join("  ");
  console.log(lang === "en" ? `Total ${cs.length} | ${summaryParts}` : `会话总数 ${cs.length}｜${summaryParts}`);
  for (const s of allStatuses) {
    if (!groups[s.key]) continue;
    console.log(`\n${s.icon} ${labelOf(s)} (${groups[s.key].length})`);
    for (const line of groups[s.key]) {
      console.log(`  [${s.key === "done" ? "x" : " "}] ${line}`);
    }
  }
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
  main().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
