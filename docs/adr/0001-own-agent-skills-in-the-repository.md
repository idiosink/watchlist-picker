# Own the agent skills in the repository

Skills are committed to this repository instead of installed per machine. A cloud session starts from a fresh clone and loads neither the plugins on Sam's computer nor the ones a repository's settings turn on, and Codex has no plugin for these skills at all, so files in the repository are the only form every harness gets.

`.agents/skills/` is the source, because Codex and OpenCode read it. Claude Code reads only `.claude/skills/`, so that directory is a generated mirror, and `scripts/agent_skills.py check` fails CI when the two differ. A symlink would have avoided the copy, but git on Windows checks symlinks out as text files.

Most skills started as copies of [mattpocock/skills](https://github.com/mattpocock/skills) at commit `d81f3a1`, pinned and updated by script. That arrangement was dropped when the set was cut down and the remaining skills edited to stop pointing at the removed ones: every skill here now belongs to this project, and an upstream improvement is copied by hand when it is wanted. `code-review` and `ship` were written for this project.

`.claude/settings.json` switches the `mattpocock-skills` plugin off for this repository, so a copy installed on Sam's machine does not list a second, different version of each skill.

## Removed on purpose

These were removed because the first project built from this template, daily-albums, never used them, or because they serve a team rather than one person directing agents. Add one back only for a need that has actually come up.

- `ask-matt`: a guide to choosing among 29 skills; `docs/workflow.md` covers the smaller set.
- `grill-me`, `grill-with-docs`: aliases for `grilling`.
- `implement`: repeated the change rules in `AGENTS.md`.
- `setup-matt-pocock-skills`: a one-time installer this template already ran.
- `triage`, `to-questionnaire`: sorting outside contributors' issues and collecting answers from other people.
- `wait-what`, `handoff`: one-line requests that need no skill; `handoff` also wrote to a temporary folder that cloud sessions lose.
- `improve-codebase-architecture`, `teach`: unused.
- `explain-diff`: unused, and adapted from a gist with no license; a plain-English PR explainer written for this project is planned to replace it.
