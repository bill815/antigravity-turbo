#!/usr/bin/env bash
# Antigravity Turbo — 全量自动化测试 + 沙盒安装/卸载往返验证 + 隐私防泄密红线扫描
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
echo "=== 1. ga-auto-router 双语分诊单元测试 ==="
node "$REPO_DIR/plugin/ga-auto-router/test.mjs"

echo "=== 2. conv-cli 中英双语看板单元测试 ==="
node "$REPO_DIR/tools/conv-cli/test.mjs"

echo "=== 3. mcp_server.py v2.0 异步双核协议测试 ==="
python3 - "$REPO_DIR/core/mcp_server.py" <<'PY'
import json, os, subprocess, sys, tempfile, time
from pathlib import Path

mcp_server = sys.argv[1]
with tempfile.TemporaryDirectory() as td:
    td_path = Path(td)
    fake_cli = td_path / "fake-gemini-app-run"
    result_file = td_path / "result.md"
    stats_file = td_path / "stats.jsonl"
    state_dir = td_path / "state"
    fake_cli.write_text(f"""#!/usr/bin/env python3
import sys, time
from pathlib import Path
brief_idx = sys.argv.index("--brief") + 1
brief_text = Path(sys.argv[brief_idx]).read_text(encoding="utf-8")
time.sleep(0.2)
Path("{result_file}").write_text("状态: ok\\n结果: " + brief_text.splitlines()[0] + "\\nDONE\\n", encoding="utf-8")
print("{result_file}")
""", encoding="utf-8")
    fake_cli.chmod(0o755)

    env = os.environ.copy()
    env["GEMINI_APP_RUN_BIN"] = str(fake_cli)
    env["GEMINI_APP_RUN_STATE_DIR"] = str(state_dir)
    env["GA_ROUTER_STATS_FILE"] = str(stats_file)

    proc = subprocess.Popen(["python3", mcp_server], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)
    def rpc(req):
        proc.stdin.write(json.dumps(req) + "\n")
        proc.stdin.flush()
        return json.loads(proc.stdout.readline())

    tools = [t["name"] for t in rpc({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]["tools"]]
    assert set(["dispatch", "dispatch_async", "collect", "followup", "status", "stats"]).issubset(tools), tools

    t0 = time.monotonic()
    # Verify .ga-brain auto-discovery + profile pointer injection (v2.1)
    brain_dir = td_path / ".ga-brain"
    brain_dir.mkdir(parents=True, exist_ok=True)
    (brain_dir / "TASTE-IMAGE.md").write_text("# Test Taste\n", encoding="utf-8")
    (brain_dir / "PROTOCOL.md").write_text("# Test Protocol\n", encoding="utf-8")
    sub_dir = td_path / "sub" / "proj"
    sub_dir.mkdir(parents=True, exist_ok=True)

    r2 = rpc({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {
        "name": "dispatch_async",
        "arguments": {"dir": str(sub_dir), "brief_text": "Audit architecture", "heavy": True, "profile": "image", "label": "audit"}
    }})
    ms = (time.monotonic() - t0) * 1000
    d2 = json.loads(r2["result"]["content"][0]["text"])
    assert d2["status"] == "running" and d2["profile"] == "image" and ms < 1000, (d2, ms)

    d3 = json.loads(rpc({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {
        "name": "collect", "arguments": {"job_id": d2["job_id"], "wait_sec": 5}
    }})["result"]["content"][0]["text"])
    assert d3["status"] == "done" and "[重] [GA共享外脑·profile=image]" in d3["result"], d3

    d4 = json.loads(rpc({"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {
        "name": "stats", "arguments": {"days": 7}
    }})["result"]["content"][0]["text"])
    assert d4["ga_jobs_total"] == 1 and d4["ga_jobs_ok"] == 1 and d4["heavy_tier_jobs"] == 1, d4

    proc.terminate()
    print(f"ALL MCP V2 TESTS PASSED! dispatch_async={ms:.1f}ms")
PY

echo "=== 4. 沙盒安装 → 幂等重装 → 无痕卸载往返验证 ==="
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "$TMP_HOME"' EXIT

mkdir -p "$TMP_HOME/.gemini/config"
cat > "$TMP_HOME/.gemini/GEMINI.md" <<'EOF'
# My Custom User Rules
- Keep this rule untouched!
EOF
cat > "$TMP_HOME/.gemini/config/mcp_config.json" <<'EOF'
{
  "mcpServers": {
    "my-other-mcp": { "command": "echo", "args": ["ok"] }
  }
}
EOF

bash "$REPO_DIR/install.sh" --home "$TMP_HOME" --skip-compile --lang zh --mode aggressive >/dev/null
# 幂等重装一次，验证标记块绝不重复追加
bash "$REPO_DIR/install.sh" --home "$TMP_HOME" --skip-compile --lang zh --mode aggressive >/dev/null

python3 - "$TMP_HOME" <<'PY'
import json, sys
from pathlib import Path

h = Path(sys.argv[1])
gm = (h / ".gemini/GEMINI.md").read_text(encoding="utf-8")
assert "Keep this rule untouched!" in gm
assert gm.count("<!-- BEGIN ANTIGRAVITY-TURBO -->") == 1, gm.count("<!-- BEGIN ANTIGRAVITY-TURBO -->")
assert gm.count("<!-- END ANTIGRAVITY-TURBO -->") == 1

mcp = json.loads((h / ".gemini/config/mcp_config.json").read_text(encoding="utf-8"))
assert "my-other-mcp" in mcp["mcpServers"] and "gemini-app" in mcp["mcpServers"]
assert mcp["mcpServers"]["gemini-app"]["env"]["GEMINI_APP_RUN_MAX_IDLE_PER_MOUNT"] == "4"

cfg = json.loads((h / ".gemini/config/config.json").read_text(encoding="utf-8"))
assert cfg["plugins"]["ga-auto-router"]["enabled"] is True
assert (h / ".agents/skills/gemini-app/SKILL.md").is_file()
assert not (h / ".gemini/config/skills/gemini-app").exists(), "Anti-recursion violated!"
print("SANDBOX INSTALL & IDEMPOTENCY PASSED!")
PY

# 验证 ag-turbo CLI 在沙盒中正常切换语言、模式、版本检查与冒烟自愈
HOME="$TMP_HOME" "$TMP_HOME/.local/bin/ag-turbo" lang en | grep -q "en (English)"
HOME="$TMP_HOME" "$TMP_HOME/.local/bin/ag-turbo" mode balanced | grep -q "balanced"
HOME="$TMP_HOME" "$TMP_HOME/.local/bin/ag-turbo" stats | grep -q "Antigravity Turbo"
HOME="$TMP_HOME" "$TMP_HOME/.local/bin/ag-turbo" check-update --offline --json | grep -q '"local_version"'

# 故意制造防套娃冲突目录 + 缺失 .ga-brain，验证 ag-turbo smoke --fix 自动自愈
mkdir -p "$TMP_HOME/.gemini/config/skills/gemini-app" "$TMP_HOME/demo-ws"
HOME="$TMP_HOME" AG_TURBO_HOME="$TMP_HOME/.local/share/antigravity-turbo" \
  "$TMP_HOME/.local/bin/ag-turbo" smoke --fix --skip-compile --json --home "$TMP_HOME" --dir "$TMP_HOME/demo-ws" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["ok"] is True, d; assert len(d["applied_fixes"]) >= 2, d; print("SANDBOX SMOKE & SELF-HEAL PASSED!")'
test ! -d "$TMP_HOME/.gemini/config/skills/gemini-app"
test -f "$TMP_HOME/demo-ws/.ga-brain/PROTOCOL.md"

# 无痕卸载并验证原用户数据 100% 完好
bash "$REPO_DIR/uninstall.sh" --home "$TMP_HOME" >/dev/null
python3 - "$TMP_HOME" <<'PY'
import json, sys
from pathlib import Path

h = Path(sys.argv[1])
gm = (h / ".gemini/GEMINI.md").read_text(encoding="utf-8")
assert "Keep this rule untouched!" in gm
assert "ANTIGRAVITY-TURBO" not in gm

mcp = json.loads((h / ".gemini/config/mcp_config.json").read_text(encoding="utf-8"))
assert "my-other-mcp" in mcp["mcpServers"]
assert "gemini-app" not in mcp["mcpServers"]

cfg = json.loads((h / ".gemini/config/config.json").read_text(encoding="utf-8"))
assert "ga-auto-router" not in cfg.get("plugins", {})
assert not (h / ".local/share/antigravity-turbo").exists()
assert not (h / ".gemini/config/plugins/ga-auto-router").exists()
print("SANDBOX CLEAN UNINSTALL PASSED!")
PY

echo "=== 5. 隐私与防泄密红线扫描 ==="
python3 - "$REPO_DIR" <<'PY'
import re, sys
from pathlib import Path

repo = Path(sys.argv[1])
# 敏感词红线：本机用户名、特定私有盘符路径、私有工具名、密钥前缀
patterns = [
    ("local_username", re.compile(r"kanshan28", re.I)),
    ("private_volume", re.compile(r"/Volumes/work/antigravity", re.I)),
    ("private_folder", re.compile(r"前沿ai")),
    ("private_script", re.compile(r"vault-cli\.mjs")),
    ("bearer_token", re.compile(r"Bearer\s+[A-Za-z0-9_\-]{16,}")),
    ("github_pat", re.compile(r"\b(ghp|gho|ghu|ghs)_[A-Za-z0-9]{20,}\b")),
]

hits = []
for p in repo.rglob("*"):
    if not p.is_file():
        continue
    rel = p.relative_to(repo).as_posix()
    if rel.startswith(".git/") or rel in ("tests/run_all.sh", "tests/run_all.ps1"):
        continue
    try:
        text = p.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        continue
    for label, rx in patterns:
        m = rx.search(text)
        if m:
            hits.append((rel, label, m.group(0)))

if hits:
    print("❌ PRIVACY/SECRET LEAK DETECTED:", hits)
    sys.exit(1)
print("PRIVACY & SECRET SCAN PASSED (0 leaks)!")
PY

echo ""
echo "✅ ALL ANTIGRAVITY-TURBO CHECKS PASSED!"
