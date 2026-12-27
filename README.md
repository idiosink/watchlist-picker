<!-- project-docs:start -->
# Project name

This is a starting point for a new project. In the first agent session, describe the project and its users. The agent fills `project.json` and `CONTEXT.md`, runs `scripts/project_docs.py sync` with a Python 3 interpreter, adds stack-specific checks, and opens a setup PR. In a new repository, the docs check fails until that setup is complete.

`AGENTS.md` is the working contract. `CONTEXT.md` holds product intent and architecture. Generated sections in all three files come from `project.json`; the script leaves other prose alone.

`docs/workflow.md` shows how a change moves from idea to merge and which skill runs each step. The skills themselves are in `.agents/skills/`.
<!-- project-docs:end -->

## Usage

Describe the main user workflow here. Remove this guidance during setup.
