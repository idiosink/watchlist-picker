"""Behavioral checks for the agent skill lifecycle."""

import contextlib
import io
from pathlib import Path
import tempfile
import unittest

import agent_skills


def write_skill(skills: Path, name: str, body: str = "Do the thing.", declared: str | None = None) -> Path:
    folder = skills / name
    folder.mkdir(parents=True)
    (folder / "SKILL.md").write_text(
        f"---\nname: {declared or name}\ndescription: Use when testing {name}.\n---\n\n{body}\n", encoding="utf-8"
    )
    return folder


class AgentSkillsTests(unittest.TestCase):
    def setUp(self):
        self.scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.root = Path(self.scratch.name) / "project"
        self.source = self.root / agent_skills.SOURCE
        self.mirror = self.root / agent_skills.MIRROR
        write_skill(self.source, "ours")

    def run_action(self, *argv):
        self.output = io.StringIO()
        with contextlib.redirect_stdout(self.output), contextlib.redirect_stderr(self.output):
            return agent_skills.main(list(argv), self.root)

    def test_sync_mirrors_the_source_and_removes_strays(self):
        write_skill(self.mirror, "stray")
        self.assertEqual(self.run_action("sync"), 0)
        self.assertTrue((self.mirror / "ours" / "SKILL.md").is_file())
        self.assertFalse((self.mirror / "stray").exists())

    def test_check_rejects_a_mirror_that_drifted(self):
        self.assertEqual(self.run_action("check"), 1)
        self.assertEqual(self.run_action("sync"), 0)
        self.assertEqual(self.run_action("check"), 0)
        (self.mirror / "ours" / "SKILL.md").write_text("edited in the wrong place", encoding="utf-8")
        self.assertEqual(self.run_action("check"), 1)
        self.assertIn("sync", self.output.getvalue())

    def test_check_ignores_line_ending_differences(self):
        self.assertEqual(self.run_action("sync"), 0)
        mirrored = self.mirror / "ours" / "SKILL.md"
        unix = mirrored.read_bytes().replace(b"\r\n", b"\n")
        (self.source / "ours" / "SKILL.md").write_bytes(unix)
        mirrored.write_bytes(unix.replace(b"\n", b"\r\n"))
        self.assertEqual(self.run_action("check"), 0)

    def test_check_rejects_a_skill_no_harness_would_load(self):
        write_skill(self.source, "misnamed", declared="something-else")
        (self.source / "empty").mkdir()
        self.assertEqual(self.run_action("sync"), 1)
        report = self.output.getvalue()
        self.assertIn("misnamed", report)
        self.assertIn("empty", report)

    def test_check_reports_a_skill_that_is_not_utf8(self):
        (self.source / "ours" / "SKILL.md").write_bytes(b"---\nname: ours\ndescription: \xff\n---\n")
        self.assertEqual(self.run_action("check"), 1)
        self.assertIn("Agent skills:", self.output.getvalue())


if __name__ == "__main__":
    unittest.main()
