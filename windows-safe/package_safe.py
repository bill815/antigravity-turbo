#!/usr/bin/env python3
"""Compile and package Windows Safe on a trusted Windows CI runner."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import zipfile

from build_safe import build, COMMIT
from install_safe import VERSION, PAYLOAD_FILES, compile_helper, configure_candidate, digest, read_prebuilt, smoke

HERE = Path(__file__).resolve().parent
INSTALL = r'''@echo off
setlocal
set "WORK=%USERPROFILE%\GeminiSafeWorkspace"
if not exist "%WORK%" mkdir "%WORK%"
if errorlevel 1 goto failed
py -3 "%~dp0install_safe.py" --workspace "%WORK%" --prebuilt "%~dp0payload" --register
if errorlevel 1 goto failed
echo Installation complete. Restart Antigravity.
pause
exit /b 0
:failed
echo Installation failed. Review the error above.
pause
exit /b 1
'''
UNINSTALL = r'''@echo off
py -3 "%~dp0install_safe.py" --unregister
if errorlevel 1 (
  echo Unregister failed. Review the error above.
  pause
  exit /b 1
)
echo MCP entry removed if present. Files and task data retained.
pause
'''
README = """Windows Safe — cloud-compiled installation candidate

Requirements: Windows 10/11, Python 3.10+ with py launcher, Gemini desktop client,
normal non-admin Windows account. Close Antigravity before installation.

Obtain the package only from a successful Windows Safe package Actions run in
bill815/antigravity-turbo. Compare the ZIP SHA-256 with the published checksum.
Checksums detect corruption, not replacement of both package and checksum.
This is not an Authenticode-signed installer.

Extract the inner ZIP. Review the included installation guide.
Double-click install.cmd to install using a dedicated GeminiSafeWorkspace folder.
Only the gemini-app-safe MCP entry will be registered, with a configuration backup.
No local C# compiler, Node.js, API key, or administrator access is required.
If Python is installed without py, use its full executable path:
  python install_safe.py --workspace "C:\\your\\test-folder" --prebuilt payload --register
Use an existing non-confidential test folder. For installation without registration,
omit --register. To retry registration, use --register-existing.
To unregister, run uninstall.cmd. Installed files and task data are retained.

CI checks the build, C# compilation, offline MCP handshake and rejected paths;
it cannot verify a signed-in Gemini desktop or real account quota.
UI automation and cloud data transfer risks remain. Do not use this to circumvent
provider limits, account restrictions, or terms. Test non-confidential data first.
"""

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, required=True)
    args = ap.parse_args()
    if os.name != "nt" or sys.version_info < (3, 10):
        ap.error("Windows and Python 3.10+ required")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    name = "antigravity-turbo-windows-safe-" + VERSION + ".zip"
    artifact = output / name
    checksum = output / (name + ".sha256")
    if artifact.exists() or checksum.exists():
        raise ValueError("Output already exists")
    with tempfile.TemporaryDirectory(prefix="safe-build-") as tmp:
        root = Path(tmp).resolve()
        package = root / "package"
        package.mkdir()
        payload = package / "payload"
        build(HERE.parent, payload)
        exe = compile_helper(payload)
        manifest_path = payload / "manifest.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest["package_version"] = VERSION
        manifest["sha256"]["core/gemini-uia-helper.exe"] = digest(exe)
        manifest["build_commit"] = os.environ.get("GITHUB_SHA", "local")
        if set(manifest["sha256"]) != PAYLOAD_FILES:
            raise ValueError("Unexpected payload")
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        # Test the same prebuilt loader and runtime launcher the user will use.
        staged = root / "smoke-release"
        workspace = root / "test-workspace"
        workspace.mkdir()
        read_prebuilt(payload, staged)
        configure_candidate(staged, workspace)
        smoke(staged, Path(sys.executable))
        # A deliberately modified payload must fail before any runtime invocation.
        bad = root / "tampered"
        shutil.copytree(payload, bad)
        with (bad / "core" / "safe_guard.py").open("ab") as out:
            out.write(b"\n# integrity test\n")
        try:
            read_prebuilt(bad, root / "must-not-install")
        except ValueError as exc:
            if "hash mismatch" not in str(exc):
                raise
        else:
            raise RuntimeError("Tampered payload unexpectedly accepted")
        for filename in ("install_safe.py", "build_safe.py"):
            shutil.copyfile(HERE / filename, package / filename)
        shutil.copyfile(HERE.parent / "INSTALL_WINDOWS_SAFE.md", package / "INSTALL_WINDOWS_SAFE.md")
        (package / "install.cmd").write_text(INSTALL, encoding="ascii", newline="\r\n")
        (package / "uninstall.cmd").write_text(UNINSTALL, encoding="ascii", newline="\r\n")
        (package / "README.txt").write_text(README, encoding="utf-8")
        with zipfile.ZipFile(artifact, "x", compression=zipfile.ZIP_DEFLATED) as archive:
            for p in sorted(package.rglob("*")):
                if p.is_file():
                    archive.write(p, p.relative_to(package).as_posix())
    checksum.write_text(hashlib.sha256(artifact.read_bytes()).hexdigest()+"  "+name+"\n", encoding="ascii")
    print("Package:", artifact)
    print(checksum.read_text(encoding="ascii"))

if __name__ == "__main__":
    main()
