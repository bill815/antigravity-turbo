#!/usr/bin/env bash
# Antigravity Turbo — 一键无痕卸载器（精准剥离标记块与插件，绝不删用户的自有规则与其他 MCP）

set -euo pipefail

TARGET_HOME="${HOME}"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --home) TARGET_HOME="${2:-$HOME}"; shift 2 ;;
    *) shift ;;
  esac
done

TURBO_HOME="$TARGET_HOME/.local/share/antigravity-turbo"
BIN_DIR="$TARGET_HOME/.local/bin"
GEMINI_DIR="$TARGET_HOME/.gemini"
CONFIG_DIR="$GEMINI_DIR/config"
PLUGIN_DIR="$CONFIG_DIR/plugins/ga-auto-router"
SKILL_DIR="$TARGET_HOME/.agents/skills/gemini-app"

echo "🧹 正在无痕卸载 Antigravity Turbo..."

# 1. 从 GEMINI.md 剥离 ANTIGRAVITY-TURBO 标记块
python3 - "$GEMINI_DIR/GEMINI.md" "$CONFIG_DIR/config.json" "$CONFIG_DIR/mcp_config.json" "$TURBO_HOME" <<'PY'
import json, re, sys
from pathlib import Path

gemini_md = Path(sys.argv[1])
cfg_path = Path(sys.argv[2])
mcp_path = Path(sys.argv[3])
turbo_home = sys.argv[4]

if gemini_md.is_file():
    text = gemini_md.read_text(encoding="utf-8")
    pattern = re.compile(r"\n*<!-- BEGIN ANTIGRAVITY-TURBO -->.*?<!-- END ANTIGRAVITY-TURBO -->\n*", re.DOTALL)
    cleaned = pattern.sub("\n", text).strip()
    gemini_md.write_text((cleaned + "\n") if cleaned else "", encoding="utf-8")

if cfg_path.is_file():
    try:
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
        if isinstance(cfg.get("plugins"), dict):
            cfg["plugins"].pop("ga-auto-router", None)
        cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception:
        pass

if mcp_path.is_file():
    try:
        mcp = json.loads(mcp_path.read_text(encoding="utf-8"))
        servers = mcp.get("mcpServers")
        if isinstance(servers, dict) and "gemini-app" in servers:
            args = servers["gemini-app"].get("args") or []
            if any(turbo_home in str(a) for a in args):
                servers.pop("gemini-app", None)
                mcp_path.write_text(json.dumps(mcp, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception:
        pass
PY

# 2. 移除插件、命令软链与安装目录
rm -rf "$PLUGIN_DIR" "$TURBO_HOME" "$SKILL_DIR"
rm -f "$BIN_DIR/ag-turbo"
for link in "$BIN_DIR/gemini-app-run" "$BIN_DIR/geminidock"; do
  if [ -L "$link" ] && readlink "$link" | grep -q "antigravity-turbo"; then
    rm -f "$link"
  fi
done

echo "✅ Antigravity Turbo 已干净卸载，你原有的自定义规则与其他 MCP 配置完好无损。"
echo "   按 Cmd+Q 重启 Antigravity 即可生效。"
