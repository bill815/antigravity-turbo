"""Offline tests. Never start the Gemini client or touch the real MCP config."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import install_safe as installer
from build_safe import build, GUARD

class GuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.workspace = self.root / "work"
        self.workspace.mkdir()
        self.guard = {}
        exec(compile(GUARD, "safe_guard.py", "exec"), self.guard)
        env = patch.dict("os.environ", {"AG_TURBO_SAFE_WORKSPACE":str(self.workspace)})
        env.start()
        self.addCleanup(env.stop)

    def test_project_allowlist(self):
        self.assertEqual(self.guard["project"](str(self.workspace)), self.workspace)
        with self.assertRaises(ValueError):
            self.guard["project"](str(self.root))

    def test_result_allowlist(self):
        path = self.workspace / ".gemini-task" / "20261216-123456" / "result.md"
        path.parent.mkdir(parents=True)
        path.write_text("OK\nDONE\n", encoding="utf-8")
        self.assertEqual(self.guard["result_file"](path), path)
        outside = self.root / "result.md"
        outside.write_text("private", encoding="utf-8")
        with self.assertRaises(ValueError):
            self.guard["result_file"](outside)

    def test_job_id(self):
        for value in ("../bad", r"..\bad", "x", ""):
            with self.assertRaises(ValueError):
                self.guard["job_id"](value)
        self.assertEqual(self.guard["job_id"]("ga-20261216-123456-a1b2c3"), "ga-20261216-123456-a1b2c3")

    def test_symlink(self):
        link = self.workspace / "linked"
        try:
            link.symlink_to(self.root, target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("Symlink creation requires privileges on this Windows setup")
        with self.assertRaises(ValueError):
            self.guard["checked_path"](link / "file.txt")

class ConfigTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.config = Path(self.temp.name).resolve() / "mcp_config.json"
        self.entry = {"command":"python", "args":["launch.py"]}
        self.old = {"mcpServers":{"existing":{"command":"existing"}},"extra":42}
        self.config.write_text(json.dumps(self.old), encoding="utf-8")

    def test_preserve_and_unregister(self):
        raw = self.config.read_bytes()
        backup = installer.change_config(self.config, self.entry)
        self.assertEqual(backup.read_bytes(), raw)
        data = json.loads(self.config.read_text(encoding="utf-8"))
        self.assertEqual(data["extra"], 42)
        self.assertEqual(data["mcpServers"]["existing"], self.old["mcpServers"]["existing"])
        self.assertEqual(data["mcpServers"][installer.NAME], self.entry)
        installer.change_config(self.config, self.entry, remove=True)
        self.assertEqual(json.loads(self.config.read_text(encoding="utf-8")), self.old)

    def test_invalid_json_never_overwritten(self):
        self.config.write_bytes(b'{"mcpServers":')
        before = self.config.read_bytes()
        with self.assertRaises(ValueError):
            installer.change_config(self.config, self.entry)
        self.assertEqual(self.config.read_bytes(), before)

    def test_duplicate_key_never_overwritten(self):
        self.config.write_bytes(b'{"mcpServers":{},"mcpServers":{}}')
        before = self.config.read_bytes()
        with self.assertRaises(ValueError):
            installer.change_config(self.config, self.entry)
        self.assertEqual(self.config.read_bytes(), before)

    def test_name_conflict(self):
        self.old["mcpServers"][installer.NAME] = {"command":"another"}
        self.config.write_text(json.dumps(self.old), encoding="utf-8")
        before = self.config.read_bytes()
        for remove in (False, True):
            with self.assertRaises(ValueError):
                installer.change_config(self.config, self.entry, remove=remove)
        self.assertEqual(self.config.read_bytes(), before)

class BuildTests(unittest.TestCase):
    def test_pinned_build(self):
        with tempfile.TemporaryDirectory() as td:
            dest = Path(td).resolve() / "built"
            build(Path(__file__).resolve().parent.parent, dest)
            self.assertTrue((dest / "LICENSE").is_file())
            self.assertTrue((dest / "core" / "safe_guard.py").is_file())
            self.assertFalse((dest / "install.ps1").exists())
            self.assertFalse((dest / "plugin").exists())
            self.assertFalse((dest / "tools").exists())
            self.assertNotIn('if (allowTool && ActivateElement', (dest / "core" / "uia_helper.cs").read_text(encoding="utf-8"))

if __name__ == "__main__":
    unittest.main(verbosity=2)
