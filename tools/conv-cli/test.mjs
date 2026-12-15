#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadLang, normalizeLang, parseTitle, resolveStatus, saveLang } from "./conv-cli.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "conv-cli-test-"));
const cfg = path.join(tmpDir, "conv-cli-config.json");

assert.equal(loadLang(cfg), "zh");
assert.equal(saveLang("English", cfg), "en");
assert.equal(loadLang(cfg), "en");
assert.equal(saveLang("中文", cfg), "zh");
assert.equal(loadLang(cfg), "zh");

assert.equal(normalizeLang("en"), "en");
assert.equal(normalizeLang("zh"), "zh");
assert.equal(normalizeLang("fr"), "");

assert.equal(resolveStatus("进行中")?.icon, "🔄");
assert.equal(resolveStatus("in_progress")?.icon, "🔄");
assert.equal(resolveStatus("done")?.icon, "✅");
assert.equal(resolveStatus("已完成")?.icon, "✅");
assert.equal(resolveStatus("paused")?.icon, "⏸️");
assert.equal(resolveStatus("dropped")?.icon, "❌");
assert.equal(resolveStatus("pending")?.icon, "❔");
assert.equal(resolveStatus("invalid"), null);

const p1 = parseTitle("🔄 Build dual-core router");
assert.equal(p1.status?.key, "in_progress");
assert.equal(p1.name, "Build dual-core router");

const p2 = parseTitle("Raw untitled chat");
assert.equal(p2.status, null);
assert.equal(p2.name, "Raw untitled chat");

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log("ALL CONV-CLI TESTS PASSED!");
