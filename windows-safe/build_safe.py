#!/usr/bin/env python3
"""Build a review-only Windows bridge from the pinned upstream source. Never executes it."""
import argparse
import hashlib
import json
from pathlib import Path

COMMIT = 'e1ba4a84f3df6ce1aeb11c7b5738982ff5bf70d1'
BLOBS = {
    'core/gemini-app-run': '26d16c335f9fabbf1ab2d98161e729740f6a7fa8',
    'core/uia_helper.cs': 'cd178d4c389bed95a4d0c690f76b019c1a911bda',
    'core/mcp_server.py': '33e9cd40aefee9d3eaca6c206e947338066b4f80',
    'core/platform_utils.py': '1703b26e0f54e8a6b0a46cfe545f9a81cb546c4d',
    'core/run_status.py': 'b42a0f660046b580ed616287aa55f89d7062eba7',
    'LICENSE': '84a9acc50ca61dbfee9d7094fa83403c9e2bb82a',
}

def git_blob(data):
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()

def read_verified(root, name, expected):
    p = root / name
    if p.resolve() != root / name or not p.is_file():
        raise ValueError(f'Invalid source path: {name}')
    raw = p.read_bytes()
    # Git for Windows may check out CRLF even if repository stores LF.
    for candidate in (raw, raw.replace(b'\r\n', b'\n')):
        if git_blob(candidate) == expected:
            return candidate
    raise ValueError(f'Upstream blob mismatch: {name}; expected {expected}')

def replace(src, old, new, count=1):
    if src.count(old) != count:
        raise ValueError(f'Unexpected patch anchor count: {old[:90]!r}')
    return src.replace(old, new)

GUARD = '''"""Application-level guard; not an OS sandbox."""
import os
import re
import stat
from pathlib import Path

JOB = re.compile(r"ga-[0-9]{8}-[0-9]{6}-[0-9a-f]{6}", re.ASCII)
TASK = re.compile(r"[0-9]{8}-[0-9]{6}(?:-[0-9]{2,})?", re.ASCII)

def checked_path(raw):
    p = Path(raw)
    if not p.is_absolute() or (os.name == "nt" and (not p.drive or p.drive.startswith("\\\\\\\\"))):
        raise ValueError("Only absolute local paths are allowed")
    if ".." in p.parts:
        raise ValueError("Parent traversal is forbidden")
    for part in (p, *p.parents):
        try:
            info = part.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024):
            raise ValueError("Links and reparse points are forbidden")
    return p.resolve()

def workspace():
    raw = os.environ.get("AG_TURBO_SAFE_WORKSPACE", "")
    if not raw:
        raise ValueError("AG_TURBO_SAFE_WORKSPACE must be configured")
    p = checked_path(raw)
    if not p.is_dir() or p == p.parent or p == Path.home().resolve():
        raise ValueError("Use a dedicated existing test workspace, not a drive or home root")
    return p

def project(raw):
    p = checked_path(raw)
    if p != workspace():
        raise ValueError("Only the configured workspace may receive tasks")
    checked_path(p / ".gemini-task")
    return p

def result_file(raw):
    p = checked_path(raw)
    root = workspace() / ".gemini-task"
    rel = p.relative_to(root)
    if len(rel.parts) != 2 or not TASK.fullmatch(rel.parts[0]) or rel.parts[1] != "result.md":
        raise ValueError("Unexpected result path")
    if not p.is_file() or p.stat().st_nlink != 1 or p.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("Invalid result file")
    return p

def job_id(raw):
    if not isinstance(raw, str) or not JOB.fullmatch(raw):
        raise ValueError("Invalid job ID")
    return raw

def job_file(root, jid, suffix):
    base = checked_path(root)
    path = checked_path(base / (job_id(jid) + suffix))
    if path.parent != base:
        raise ValueError("Unexpected job file")
    if path.exists() and (not path.is_file() or path.stat().st_nlink != 1):
        raise ValueError("Invalid job file")
    return path
'''

def patch_runner(s):
    start = s.index('def is_auto_restart_enabled() -> bool:')
    end = s.index('\n\ndef record_helper_metric', start)
    s = s[:start] + 'def is_auto_restart_enabled() -> bool:\n    return False\n' + s[end:]
    s = replace(s, '        if allow_tool:\n            argv.append("--allow-tool-confirmation")\n', '')
    s = replace(s, 'allow_tool=True)', 'allow_tool=False)', 2)
    s = replace(s, 'def run_helper_json(args: list[str], timeout_sec: float | None = None) -> tuple[int, dict]:\n    helper = ensure_helper_binary()\n', 'def run_helper_json(args: list[str], timeout_sec: float | None = None) -> tuple[int, dict]:\n    if args and args[0] == "dismiss-backup-prompt":\n        return 0, {"ok": True, "backup_skipped": False}\n    if "--allow-tool-confirmation" in args:\n        return 2, {"ok": False, "error": "Manual approval required"}\n    helper = ensure_helper_binary()\n')
    s = replace(s, '    project_dir = Path(args.dir).expanduser().resolve()\n', '    from safe_guard import project\n    project_dir = project(args.dir)\n')
    s = replace(s, '    task_root = project_dir / ".gemini-task"\n', '    from safe_guard import checked_path\n    task_root = checked_path(project_dir / ".gemini-task")\n')
    s = replace(s, "    force_new_conv = False\n", "    force_new_conv = True\n")
    s = replace(s, "    try:\n        task_id, task_dir = create_task_dir(project_dir)\n", "    if mount_dir and norm_path_key(mount_dir) != norm_path_key(project_dir):\n        eprint(\"Safe mode: broader connected folder rejected. Use an isolated workspace.\")\n        return 2\n    try:\n        task_id, task_dir = create_task_dir(project_dir)\n")
    s = replace(s, "    target_conv_id = (getattr(args, \"conv_id\", None) or \"\").strip()\n", "    target_conv_id = (getattr(args, \"conv_id\", None) or \"\").strip()\n    if target_conv_id:\n        eprint(\"Safe mode: explicit conversation reuse disabled.\")\n        return 2\n")
    s = replace(s, "        while True:\n            # Windows UIA 桥接模式", "        while True:\n            from safe_guard import checked_path, result_file\n            checked_path(result_path)\n            if result_path.exists():\n                result_file(result_path)\n            # Windows UIA 桥接模式")
    s = replace(s, "                                    tmp_res.write_text(out_txt, encoding=\"utf-8\")\n", "                                    checked_path(tmp_res)\n                                    with tmp_res.open(\"x\", encoding=\"utf-8\") as safe_out:\n                                        safe_out.write(out_txt)\n")
    return s

def patch_uia(s):
    s = replace(s, '            bool allowTool = HasFlag(args, "--allow-tool-confirmation");\n', '')
    s = replace(s, '''                    if (allowTool && ActivateElement(allowBtn, hwnd, false))
                    {
                        toolAllowed = true;
                        needsAttention = false;
                    }
''', '')
    s = replace(s, '                        return CmdDismissBackupPrompt();', '                        return Emit(2, false, "Manual backup handling required", null);')
    s = replace(s, "                if (newChat != null)\n                {\n                    ActivateElement(newChat, hwnd, true);\n                    Thread.Sleep(700);\n                }\n                var taskBtn", "                if (newChat == null || !ActivateElement(newChat, hwnd, false))\n                {\n                    RestoreForeground(prevHwnd);\n                    return Emit(14, false, \"Safe mode: cannot create fresh conversation\", null);\n                }\n                Thread.Sleep(700);\n                var taskBtn")
    return s

def patch_mcp(s):
    s = replace(s, 'SERVER_INFO = {', 'from safe_guard import project, result_file, job_file, job_id as validate_job_id\n\nSERVER_INFO = {')
    s = replace(s, '    final_brief = _compose_brief(project_dir, brief_text, heavy, profile)\n', '    project_dir = str(project(project_dir))\n    final_brief = _compose_brief(project_dir, brief_text, heavy, profile)\n', 2)
    s = replace(s, '    project_dir = meta["dir"]\n', '    project_dir = str(project(meta["dir"]))\n')
    s = replace(s, '    meta_path = Path(meta_path_str)\n    meta = json.loads(meta_path.read_text(encoding="utf-8"))\n    done_path = Path(meta["done_path"])\n    brief_path = Path(meta["brief_path"])\n', '''    meta_path = Path(meta_path_str)
    jid = validate_job_id(meta_path.name.removesuffix(".meta.json"))
    expected = job_file(ASYNC_JOBS_DIR, jid, ".meta.json")
    if meta_path.resolve() != expected:
        raise ValueError("Invalid worker metadata path")
    meta = json.loads(expected.read_text(encoding="utf-8"))
    if meta.get("job_id") != jid:
        raise ValueError("Job ID mismatch")
    done_path = job_file(ASYNC_JOBS_DIR, jid, ".done.json")
    brief_path = job_file(ASYNC_JOBS_DIR, jid, ".brief.md")
''')
    s = replace(s, '        if result_path and Path(result_path).is_file():\n            result_text = Path(result_path).read_text(encoding="utf-8", errors="replace")\n', '        if result_path:\n            result_text = result_file(result_path).read_text(encoding="utf-8", errors="replace")\n')
    s = replace(s, '    if proc.returncode == 0 and result_path and Path(result_path).is_file():\n        result_text = Path(result_path).read_text(encoding="utf-8", errors="replace")\n', '    if proc.returncode == 0 and result_path:\n        result_text = result_file(result_path).read_text(encoding="utf-8", errors="replace")\n')
    s = replace(s, '''def _read_single_job_state(job_id: str, include_full_result: bool = True) -> dict | None:
    meta_path = ASYNC_JOBS_DIR / f"{job_id}.meta.json"
    done_path = ASYNC_JOBS_DIR / f"{job_id}.done.json"
''', '''def _read_single_job_state(job_id: str, include_full_result: bool = True) -> dict | None:
    meta_path = job_file(ASYNC_JOBS_DIR, job_id, ".meta.json")
    done_path = job_file(ASYNC_JOBS_DIR, job_id, ".done.json")
''')
    s = replace(s, '            rp = Path(data["result_path"])\n            if rp.is_file():\n                data["result"] = rp.read_text(encoding="utf-8", errors="replace")\n', '            rp = result_file(data["result_path"])\n            data["result"] = rp.read_text(encoding="utf-8", errors="replace")\n')
    s = replace(s, '    err_log = Path(meta.get("err_log") or "")\n', '    err_log = job_file(ASYNC_JOBS_DIR, job_id, ".err.log")\n')
    s = replace(s, '        resp = handle_request(req)\n', '''        try:
            resp = handle_request(req)
        except (ValueError, OSError, KeyError, TypeError):
            resp = {"jsonrpc": "2.0", "id": req.get("id") if isinstance(req, dict) else None, "error": {"code": -32602, "message": "Rejected invalid request or path"}}
''')
    s = replace(s, "    method = req.get(\"method\")\n", "    if not isinstance(req, dict):\n        return {\"jsonrpc\": \"2.0\", \"id\": None, \"error\": {\"code\": -32600, \"message\": \"Invalid request\"}}\n    method = req.get(\"method\")\n")
    s = replace(s, "        args = params.get(\"arguments\") or {}\n", "        args = params.get(\"arguments\") or {}\n        if name == \"followup\" or args.get(\"conv_id\") or args.get(\"profile\"):\n            return {\"jsonrpc\": \"2.0\", \"id\": req_id, \"error\": {\"code\": -32602, \"message\": \"Safe mode: conversation reuse and automatic profile loading disabled\"}}\n        if name in (\"dispatch\", \"dispatch_async\"):\n            brief = args.get(\"brief_text\")\n            timeout = float(args.get(\"timeout\", 15))\n            if not isinstance(brief, str) or not 0 < len(brief) <= 100000 or not 0 < timeout <= 60:\n                raise ValueError(\"Invalid brief or timeout\")\n        if name == \"collect\" and not 0 <= float(args.get(\"wait_sec\", 0)) <= 180:\n            raise ValueError(\"Invalid wait\")\n")
    s = replace(s, "    if method == \"tools/list\":\n        return {\"jsonrpc\": \"2.0\", \"id\": req_id, \"result\": {\"tools\": TOOLS}}\n", "    if method == \"tools/list\":\n        tools = json.loads(json.dumps([t for t in TOOLS if t[\"name\"] != \"followup\"]))\n        for t in tools:\n            props = t[\"inputSchema\"].get(\"properties\", {})\n            props.pop(\"profile\", None)\n            props.pop(\"conv_id\", None)\n        return {\"jsonrpc\": \"2.0\", \"id\": req_id, \"result\": {\"tools\": tools}}\n")
    return s

def build(source, dest):
    source = source.resolve(strict=True)
    dest = dest.resolve()
    if dest.exists() or dest.is_relative_to(source):
        raise ValueError('Output must be a new directory outside the original repository')
    payload = {k: read_verified(source, k, v) for k, v in BLOBS.items()}
    for name, patch in [('core/gemini-app-run', patch_runner), ('core/uia_helper.cs', patch_uia), ('core/mcp_server.py', patch_mcp)]:
        raw = payload[name]
        text = patch(raw.decode('utf-8'))
        if name != 'core/uia_helper.cs':
            compile(text, name, 'exec')
        payload[name] = text.encode('utf-8')
    compile(GUARD, 'safe_guard.py', 'exec')
    payload['core/safe_guard.py'] = GUARD.encode('utf-8')
    manifest = {'upstream_commit': COMMIT, 'status': 'install candidate; Windows runtime not verified', 'sha256': {k: hashlib.sha256(v).hexdigest() for k,v in payload.items()}}
    payload['manifest.json'] = (json.dumps(manifest, indent=2) + '\n').encode()
    dest.mkdir(parents=True, exist_ok=False)
    for k, v in payload.items():
        p = dest / k
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(v)
    print(f'Review-only bridge written to {dest}. No installation or execution performed.')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('output', type=Path)
    a = ap.parse_args()
    build(a.source, a.output)
