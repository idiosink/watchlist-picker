"""Behavioral checks for the template document lifecycle."""

import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import project_docs


class ProjectDocsTests(unittest.TestCase):
    def setUp(self):
        self.scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.root = Path(self.scratch.name)
        # A repository before setup, written here so the tests still hold after this one is set up.
        for name in project_docs.DOCUMENTS:
            text = f"{project_docs.START}\nPending.\n{project_docs.END}\n\nRemove this guidance during setup.\n"
            (self.root / name).write_text(text, encoding="utf-8")
        commands = dict.fromkeys(("install", "run", "test", "lint", "build"), "")
        (self.root / "project.json").write_text(json.dumps({"template": True, "commands": commands}), encoding="utf-8")

    def configure_project(self):
        data = json.loads((self.root / "project.json").read_text(encoding="utf-8"))
        data.update(template=False, name="Example", summary="A useful example.", audience="Readers", stack="Python")
        data["commands"].update(install="python -m pip install -e .", run="python -m example", test="python -m unittest")
        (self.root / "project.json").write_text(json.dumps(data), encoding="utf-8")

    def replace_guidance(self):
        for name in ("README.md", "CONTEXT.md"):
            path = self.root / name
            content = path.read_text(encoding="utf-8")
            path.write_text(content.replace("Remove this guidance during setup.", "Project-specific description."), encoding="utf-8")

    def run_action(self, action):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            return project_docs.main([action], self.root)

    def test_generated_sections_sync_without_erasing_prose(self):
        self.configure_project()
        context = self.root / "CONTEXT.md"
        context.write_text(context.read_text(encoding="utf-8") + "\nA manually recorded constraint.\n", encoding="utf-8")
        self.assertEqual(self.run_action("sync"), 0)
        self.assertIn("A manually recorded constraint.", context.read_text(encoding="utf-8"))
        self.assertIn("python -m unittest", (self.root / "AGENTS.md").read_text(encoding="utf-8"))

    def test_check_rejects_stale_generated_content(self):
        self.configure_project()
        self.assertEqual(self.run_action("sync"), 0)
        self.replace_guidance()
        self.assertEqual(self.run_action("check"), 0)
        readme = self.root / "README.md"
        readme.write_text(readme.read_text(encoding="utf-8").replace("A useful example.", "Old purpose."), encoding="utf-8")
        self.assertEqual(self.run_action("check"), 1)

    def test_check_requires_template_prose_to_be_replaced(self):
        self.configure_project()
        self.assertEqual(self.run_action("sync"), 0)
        self.assertEqual(self.run_action("check"), 1)
        self.replace_guidance()
        self.assertEqual(self.run_action("check"), 0)

    def test_new_repository_cannot_leave_template_uninitialized(self):
        with patch.dict("os.environ", {"GITHUB_REPOSITORY": "someone/new-project"}):
            self.assertEqual(self.run_action("check"), 1)


if __name__ == "__main__":
    unittest.main()
