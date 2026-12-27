"""Keep the repository's agent skills loadable by every harness.

.agents/skills is the source, because Codex and OpenCode read it. .claude/skills
is a generated mirror, because Claude Code reads only that directory.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import re
import shutil
import sys


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(".agents/skills")
MIRROR = Path(".claude/skills")
NAME = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def files(folder: Path) -> dict[str, bytes]:
    """Map each file under folder to its content, ignoring line-ending style."""
    if not folder.is_dir():
        return {}
    return {
        path.relative_to(folder).as_posix(): path.read_bytes().replace(b"\r\n", b"\n")
        for path in folder.rglob("*")
        if path.is_file()
    }


def skill_problems(folder: Path) -> list[str]:
    entry = folder / "SKILL.md"
    if not entry.is_file():
        return [f"{folder.name} has no SKILL.md"]
    text = entry.read_text(encoding="utf-8")
    header = text.split("---", 2)[1] if text.startswith("---") and text.count("---") >= 2 else ""
    name = re.search(r"^name:\s*[\"']?([^\"'\n]+?)[\"']?\s*$", header, re.MULTILINE)
    found = []
    if not NAME.match(folder.name):
        found.append(f"{folder.name} is not a lowercase hyphenated name")
    if not name or name.group(1) != folder.name:
        found.append(f"{folder.name} needs 'name: {folder.name}' in its SKILL.md frontmatter")
    if not re.search(r"^description:\s*\S", header, re.MULTILINE):
        found.append(f"{folder.name} needs a description in its SKILL.md frontmatter")
    return found


def problems(root: Path) -> list[str]:
    source = root / SOURCE
    if not source.is_dir():
        return [f"{SOURCE.as_posix()} is missing"]
    found = []
    for folder in sorted(path for path in source.iterdir() if path.is_dir()):
        found += skill_problems(folder)

    expected, mirrored = files(source), files(root / MIRROR)
    drifted = sorted(name for name in expected.keys() | mirrored.keys() if expected.get(name) != mirrored.get(name))
    if drifted:
        shown = ", ".join(drifted[:5]) + (f" and {len(drifted) - 5} more" if len(drifted) > 5 else "")
        found.append(f"{MIRROR.as_posix()} differs from {SOURCE.as_posix()} ({shown}); edit the source, then run sync")
    return found


def sync(root: Path) -> None:
    source, mirror = root / SOURCE, root / MIRROR
    if files(source) == files(mirror):
        return
    if mirror.exists():
        shutil.rmtree(mirror)
    shutil.copytree(source, mirror)
    print(f"Mirrored {SOURCE.as_posix()} to {MIRROR.as_posix()}")


def main(argv: list[str] | None = None, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("sync", "check"))
    args = parser.parse_args(argv)
    try:
        if args.action == "sync":
            sync(root)
        found = problems(root)
    except (OSError, ValueError) as exc:
        print(f"Agent skills: {exc}", file=sys.stderr)
        return 1
    for problem in found:
        print(f"Agent skills: {problem}", file=sys.stderr)
    if not found:
        print("Agent skills are in sync.")
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
