"""Keep generated project facts in Markdown in sync with project.json.

Only content between project-docs markers is generated. The rest belongs to
the project's contributors and their agents.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
TEMPLATE_REPOSITORY = "idiosink/project-template"
START = "<!-- project-docs:start -->"
END = "<!-- project-docs:end -->"
DOCUMENTS = ("README.md", "CONTEXT.md", "AGENTS.md")


def load_config(root: Path) -> dict:
    data = json.loads((root / "project.json").read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("template"), bool):
        raise ValueError("project.json needs a boolean 'template' field")
    if data["template"]:
        return data

    for key in ("name", "summary", "audience", "stack"):
        value = data.get(key)
        if not isinstance(value, str) or not value.strip() or "TODO" in value:
            raise ValueError(f"project.json needs a real {key}")
    commands = data.get("commands")
    if not isinstance(commands, dict):
        raise ValueError("project.json needs a commands object")
    for key in ("install", "run", "test", "lint", "build"):
        if not isinstance(commands.get(key), str) or "TODO" in commands[key]:
            raise ValueError(f"project.json commands.{key} must be a string")
    if not commands["test"].strip():
        raise ValueError("project.json needs a test command; use an explicit explanation if tests do not apply")
    return data


def command_lines(commands: dict, keys: tuple[str, ...]) -> list[str]:
    labels = {"install": "Install", "run": "Run", "test": "Test", "lint": "Lint", "build": "Build"}
    return [f"- **{labels[key]}:** `{commands[key]}`" for key in keys if commands[key].strip()]


def generated(name: str, data: dict) -> str:
    commands = data["commands"]
    if name == "README.md":
        lines = [f"# {data['name']}", "", data["summary"], "", f"**For:** {data['audience']}", "", "## Running it", "", f"**Stack:** {data['stack']}", ""]
        lines += command_lines(commands, ("install", "run", "test", "lint", "build"))
    elif name == "CONTEXT.md":
        lines = [f"**Project:** {data['name']}", "", f"**Purpose:** {data['summary']}", "", f"**Users:** {data['audience']}", "", f"**Stack:** {data['stack']}"]
    elif name == "AGENTS.md":
        lines = ["## Project checks", ""] + command_lines(commands, ("test", "lint", "build"))
    else:
        raise ValueError(f"unknown document: {name}")
    return "\n".join(lines).rstrip()


def replace_block(content: str, replacement: str) -> str:
    if content.count(START) != 1 or content.count(END) != 1:
        raise ValueError("expected exactly one project-docs marker pair")
    before, rest = content.split(START, 1)
    _, after = rest.split(END, 1)
    return f"{before}{START}\n{replacement}\n{END}{after}"


def expected_docs(root: Path, data: dict) -> dict[str, tuple[str, str]]:
    result = {}
    for name in DOCUMENTS:
        original = (root / name).read_text(encoding="utf-8")
        result[name] = (original, replace_block(original, generated(name, data)))
    return result


def main(argv: list[str] | None = None, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("sync", "check"))
    args = parser.parse_args(argv)
    try:
        data = load_config(root)
        if data["template"]:
            repository = os.environ.get("GITHUB_REPOSITORY", "").lower()
            if repository and repository != TEMPLATE_REPOSITORY:
                raise ValueError("template setup is incomplete: fill project.json and CONTEXT.md, then run sync")
            if args.action == "sync":
                raise ValueError("fill project.json and set template to false before sync")
            for name in DOCUMENTS:
                content = (root / name).read_text(encoding="utf-8")
                if content.count(START) != 1 or content.count(END) != 1 or content.index(START) > content.index(END):
                    raise ValueError(f"{name} needs one ordered project-docs marker pair")
            print("Template source: project setup is intentionally pending.")
            return 0

        docs = expected_docs(root, data)
        if args.action == "sync":
            for name, (original, desired) in docs.items():
                if original != desired:
                    (root / name).write_text(desired, encoding="utf-8", newline="\n")
                    print(f"Updated {name}")
            return 0

        stale = [name for name, (original, desired) in docs.items() if original != desired]
        unfinished = [name for name in ("README.md", "CONTEXT.md") if "Remove this guidance during setup." in docs[name][0]]
        if stale or unfinished:
            if stale:
                print("Generated sections are stale in: " + ", ".join(stale), file=sys.stderr)
            if unfinished:
                print("Template guidance remains in: " + ", ".join(unfinished), file=sys.stderr)
            return 1
        print("Project documents are in sync.")
        return 0
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Project docs: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
