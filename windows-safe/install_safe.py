#!/usr/bin/env python3
"""Windows Safe v0.3 installer. No downloads, no PATH edits, no global AI rules."""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile

from build_safe import build, COMMIT

NAME = "gemini-app-safe"
VERSION = "v0.3"
HERE = Path(__file__).resolve().parent

def plain_path(raw):
    p = Path(raw)
    if not p.is_absolute() or ".." in p.parts:
        raise ValueError("Expected an absolute local path")
    if os.name == "nt" and (not p.drive or p.drive.startswith("\\\\")):
        raise ValueError("Network and device paths are not allowed")
    for part in (p, *p.parents):
        try:
            st = part.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(st.st_mode) or getattr(st, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024):
            raise ValueError("Reparse point or symlink rejected: " + str(part))
    return p.resolve()

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def unique_object(pairs):
    data = {}
    for k, v in pairs:
        if k in data:
            raise ValueError("Duplicate JSON key: " + k)
        data[k] = v
    return data

def read_config(path):
    if not path.exists():
        return None, {"mcpServers": {}}
    if not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError("Invalid MCP config file")
    raw = path.read_bytes()
    data = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique_object)
    if not isinstance(data, dict):
        raise ValueError("MCP config must be a JSON object")
    if "mcpServers" not in data:
        data["mcpServers"] = {}
    if not isinstance(data["mcpServers"], dict):
        raise ValueError("mcpServers must be an object")
    return raw, data

def config_path():
    return plain_path(Path.home() / ".gemini" / "config" / "mcp_config.json")

def registration_entry(dest, python):
    return {"command": str(python), "args": ["-I", str(dest / "launch.py")]}

def change_config(path, entry, remove=False):
    path = plain_path(path)
    raw, data = read_config(path)
    servers = data["mcpServers"]
    if remove:
        if NAME not in servers:
            return None
        if servers[NAME] != entry:
            raise ValueError("Existing MCP entry differs; refusing to remove it")
        del servers[NAME]
    else:
        if NAME in servers:
            if servers[NAME] == entry:
                return None
            raise ValueError("MCP name conflict; existing configuration left unchanged")
        servers[NAME] = entry
    path.parent.mkdir(parents=True, exist_ok=True)
    # A backup is never overwritten. Do not run concurrently with config editors.
    backup = None
    if raw is not None:
        tag = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        backup = path.with_name(path.name + ".safe-bak-" + tag)
        with backup.open("xb") as out:
            out.write(raw)
    temp = None
    try:
        fd, temp = tempfile.mkstemp(prefix=".safe-mcp-", suffix=".json", dir=path.parent)
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as out:
            json.dump(data, out, ensure_ascii=False, indent=2)
            out.write("\n")
            out.flush()
            os.fsync(out.fileno())
        current, _ = read_config(path)
        if current != raw:
            raise ValueError("MCP configuration changed concurrently; retry after closing editors")
        os.replace(temp, path)
        temp = None
    finally:
        if temp is not None:
            Path(temp).unlink(missing_ok=True)
    return backup

LAUNCHER = r'''"""Verify installed bridge before starting its stdio MCP server."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import stat
import sys

def check_path(p):
    for part in (p, *p.parents):
        info = part.lstat()
        if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & getattr(stat, 'FILE_ATTRIBUTE_REPARSE_POINT', 1024):
            raise ValueError('Installed path is a link or reparse point: ' + str(part))
    return p

def main():
    root = Path(__file__).resolve().parent
    manifest = json.loads(check_path(root / "manifest.json").read_text(encoding="utf-8"))
    required = {"core/gemini-app-run", "core/uia_helper.cs", "core/mcp_server.py",
                "core/platform_utils.py", "core/run_status.py", "core/safe_guard.py",
                "core/gemini-uia-helper.exe", "LICENSE", "launch.py", "settings.json"}
    if set(manifest["sha256"]) != required:
        raise ValueError("Unexpected manifest entries")
    for name, expected in manifest["sha256"].items():
        p = check_path(root / name)
        if not p.is_file() or p.stat().st_nlink != 1 or hashlib.sha256(p.read_bytes()).hexdigest() != expected:
            raise ValueError("Installed file integrity check failed: " + name)
    sys.path.insert(0, str(root / "core"))
    from safe_guard import checked_path, project
    settings = json.loads((root / "settings.json").read_text(encoding="utf-8"))
    for key in list(os.environ):
        if key.upper().startswith(("GEMINI_APP_", "AG_TURBO_", "GA_ROUTER_", "PYTHON")):
            del os.environ[key]
    os.environ["AG_TURBO_SAFE_WORKSPACE"] = settings["workspace"]
    project(settings["workspace"])
    state = checked_path(root / "state")
    state.mkdir(exist_ok=True)
    os.environ.update({
        "GEMINI_APP_RUN_STATE_DIR": str(state),
        "GA_ROUTER_STATS_FILE": str(state / "stats.jsonl"),
        "GEMINI_APP_RUN_HELPER_BIN": str(root / "core" / "gemini-uia-helper.exe"),
        "GEMINI_APP_RUN_BIN": str(root / "core" / "gemini-app-run"),
        "GEMINI_APP_RUN_PARENT_ROOTS": settings["workspace"],
        "GEMINI_APP_RUN_DISABLE_AUTO_RESTART": "1",
        "GEMINI_APP_RUN_NEEDS_ATTENTION_SEC": "180",
        "GEMINI_APP_RUN_MAX_IDLE_PER_MOUNT": "1",
        "PYTHONUTF8": "1",
        "PYTHONIOENCODING": "utf-8",
    })
    os.chdir(root)
    sys.argv = [str(root / "core" / "mcp_server.py")]
    runpy.run_path(sys.argv[0], run_name="__main__")

if __name__ == "__main__":
    main()
'''

def compile_helper(dest):
    system = plain_path(Path(os.environ["SystemRoot"]))
    frameworks = system / "Microsoft.NET"
    for arch in ("Framework64", "Framework"):
        fw = frameworks / arch / "v4.0.30319"
        csc, wpf = fw / "csc.exe", fw / "WPF"
        if csc.is_file() and all((wpf / x).is_file() for x in ("UIAutomationClient.dll", "UIAutomationTypes.dll", "WindowsBase.dll")):
            break
    else:
        raise RuntimeError("Windows .NET Framework 4.x C# compiler / UI Automation DLLs not found")
    core = dest / "core"
    exe = core / "gemini-uia-helper.exe"
    subprocess.run([str(csc), "/nologo", "/optimize+", "/platform:anycpu", "/target:exe", "/utf8output",
                    *["/r:" + str(wpf / x) for x in ("UIAutomationClient.dll", "UIAutomationTypes.dll", "WindowsBase.dll")],
                    "/r:System.Windows.Forms.dll", "/r:System.Web.Extensions.dll",
                    "/out:" + str(exe), str(core / "uia_helper.cs")],
                   check=True, cwd=core, timeout=120)
    if not exe.is_file() or exe.stat().st_size == 0:
        raise RuntimeError("C# compilation did not produce a helper")
    return exe

# A prebuilt package is trusted only when obtained from a verified build in this
# repository. The manifest detects corruption, not malicious replacement of
# both files and manifest. No unsigned arbitrary EXE is accepted by default.
PAYLOAD_FILES = {
    "core/gemini-app-run", "core/uia_helper.cs", "core/mcp_server.py",
    "core/platform_utils.py", "core/run_status.py", "core/safe_guard.py",
    "core/gemini-uia-helper.exe", "LICENSE",
}

def read_prebuilt(payload, dest):
    payload = plain_path(payload)
    manifest_path = plain_path(payload / "manifest.json")
    if not manifest_path.is_file() or manifest_path.stat().st_nlink != 1:
        raise ValueError("Invalid prebuilt manifest")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)
    if manifest.get("upstream_commit") != COMMIT or manifest.get("package_version") != VERSION:
        raise ValueError("Unexpected prebuilt version or upstream commit")
    hashes = manifest.get("sha256")
    if not isinstance(hashes, dict) or set(hashes) != PAYLOAD_FILES:
        raise ValueError("Unexpected prebuilt file list")
    verified = {}
    for name, expected in hashes.items():
        p = plain_path(payload / name)
        if not p.is_file() or p.stat().st_nlink != 1 or p.stat().st_size > 16 * 1024 * 1024:
            raise ValueError("Invalid package file: " + name)
        raw = p.read_bytes()
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError("Prebuilt file hash mismatch: " + name)
        verified[name] = raw
    if not verified["core/gemini-uia-helper.exe"].startswith(b"MZ"):
        raise ValueError("Invalid Windows executable")
    dest.mkdir(parents=True, exist_ok=False)
    for name, raw in verified.items():
        p = dest / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(raw)
    (dest / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

def configure_candidate(candidate, workspace):
    (candidate / "launch.py").write_text(LAUNCHER, encoding="utf-8")
    (candidate / "settings.json").write_text(json.dumps({"workspace":str(workspace)}, ensure_ascii=False, indent=2), encoding="utf-8")
    manifest_path = candidate / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for name in ("core/gemini-uia-helper.exe", "launch.py", "settings.json"):
        manifest["sha256"][name] = digest(candidate / name)
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

def smoke(dest, python):
    requests = [
        {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}},
        {"jsonrpc":"2.0","id":2,"method":"tools/list"},
        {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"dispatch","arguments":{"dir":str(dest),"brief_text":"must reject"}}},
        {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"collect","arguments":{"job_id":"../invalid"}}},
    ]
    proc = subprocess.run([str(python), "-I", str(dest / "launch.py")],
                          input="".join(json.dumps(r)+"\n" for r in requests),
                          text=True, encoding="utf-8", capture_output=True, timeout=30, check=True)
    res = {r["id"]:r for r in map(json.loads, proc.stdout.splitlines())}
    names = {t["name"] for t in res[2]["result"]["tools"]}
    if not {"dispatch", "dispatch_async", "collect", "status"}.issubset(names) or "followup" in names:
        raise RuntimeError("Unexpected MCP tool list")
    if "result" not in res[1] or not all("error" in res[i] for i in (3,4)):
        raise RuntimeError("MCP offline smoke test failed")
    print("MCP offline smoke test passed (no Gemini UI operation)")

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, help="Existing, dedicated empty or non-confidential test directory")
    ap.add_argument("--register", action="store_true", help="Explicitly register only gemini-app-safe in Antigravity MCP config")
    ap.add_argument("--prebuilt", type=Path, help="Verified extracted CI payload directory; no local C# compilation")
    ap.add_argument("--unregister", action="store_true", help="Remove only our matching MCP entry; keep all files")
    ap.add_argument("--register-existing", action="store_true", help="Retry registration of an already built installation")
    args = ap.parse_args()
    if os.name != "nt" or sys.version_info < (3, 10):
        ap.error("Windows and Python 3.10+ are required")
    import ctypes
    if ctypes.windll.shell32.IsUserAnAdmin():
        ap.error("Run as a normal user, not Administrator")
    python = plain_path(Path(sys.executable))
    parent = plain_path(Path(os.environ["LOCALAPPDATA"]) / "antigravity-turbo-safe")
    dest = plain_path(parent / VERSION)
    if args.unregister or args.register_existing:
        if args.register or args.workspace or args.prebuilt or (args.unregister and args.register_existing):
            ap.error("Registration recovery options cannot be combined with installation options")
        entry = json.loads(plain_path(dest / "mcp-entry.json").read_text(encoding="utf-8"))
        if entry != registration_entry(dest, python):
            raise ValueError("Use the original Python executable and review the installation entry")
        if args.register_existing:
            smoke(dest, python)
        backup = change_config(config_path(), entry, remove=args.unregister)
        print("MCP entry removed if present" if args.unregister else "MCP registered", "; files retained. Backup:", backup)
        return
    if not args.workspace:
        ap.error("--workspace is required")
    workspace = plain_path(args.workspace)
    if not workspace.is_dir() or workspace == workspace.parent or workspace == Path.home().resolve():
        ap.error("Choose an existing dedicated test folder, not a drive or profile root")
    if dest.is_relative_to(workspace) or workspace.is_relative_to(parent):
        ap.error("Installation and workspace must be separate")
    # Refuse to replace old files/config. Versioned build, explicit registration.
    if args.register:
        _, cfg = read_config(config_path())
        if NAME in cfg["mcpServers"]:
            ap.error("An existing gemini-app-safe entry exists; unregister or review it first")
    if dest.exists():
        ap.error("This version already exists; do not overwrite it. See README for repair.")
    parent.mkdir(parents=True, exist_ok=True)
    # Build and compile in a disposable staging directory, publish only after smoke.
    staging = Path(tempfile.mkdtemp(prefix=".stage-", dir=parent))
    candidate = staging / "release"
    try:
        if args.prebuilt is not None:
            read_prebuilt(Path(os.path.abspath(args.prebuilt)), candidate)
            print("Verified cloud-compiled payload; skipping local compilation")
        else:
            build(HERE.parent, candidate)
            compile_helper(candidate)
        configure_candidate(candidate, workspace)
        smoke(candidate, python)
        entry = registration_entry(dest, python)
        (candidate / "mcp-entry.json").write_text(json.dumps(entry, ensure_ascii=False, indent=2), encoding="utf-8")
        # Smoke state belongs to staging only; it must not carry absolute staging paths into release.
        if (candidate / "state").exists():
            shutil.rmtree(candidate / "state")
        if dest.exists():
            raise ValueError("Destination appeared concurrently")
        candidate.rename(dest)
    finally:
        shutil.rmtree(staging)
    print("Installed:", dest)
    print("MCP entry:", json.dumps({NAME:entry}, ensure_ascii=False, indent=2))
    if args.register:
        backup = change_config(config_path(), entry)
        print("MCP registered. Backup:", backup)
    else:
        print("MCP not registered. Import the displayed entry manually or use your client MCP settings.")
    print("Restart Antigravity; open and sign in to Gemini Desktop; manually approve each requested tool.")

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as e:
        print("Installation stopped:", e, file=sys.stderr)
        sys.exit(1)
