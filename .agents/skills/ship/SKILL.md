---
name: ship
description: Ship finished work as a pull request — branch, local checks, review, commit, push, PR, CI result. Use when Sam says ship it, open a PR, or push this up.
---

# Ship

Take a finished change from the working tree to an open PR with CI reported. The end state is an open PR; Sam reviews and merges.

## Steps

1. **Read the repo's git rules.** Check `AGENTS.md` (or `CLAUDE.md`) for a Git section. Where it names a different flow, follow it and skip whatever steps it replaces. Done when you can name the flow this repo uses.

2. **Branch.** `git fetch origin` first: other sessions push to these repos, and a stale local branch hides what's already there. On the default branch, branch from `origin/<default>` as `<type>/<slug>`: `feat`, `fix`, `ci`, `docs`, `chore`, `refactor`, plus a two-to-four-word slug. Match the repo's existing branch names where they differ. Already on a feature branch: stay on it.

3. **Scope the diff.** Read `git status` and the full diff. Stage only files belonging to this change, by path. Leave build output, local config, secrets, and unrelated edits unstaged, and tell Sam about any unrelated edits you left. Done when the staged diff is exactly this change.

4. **Run CI locally.** Read `.github/workflows/` and run each build, lint, and test command CI will run, in the same order. Done when every command is green, or you've named the ones that can't run here (wrong OS, needs secrets) and why. Red means fix it before continuing.

5. **Review.** If the `code-review` skill has not run on this exact diff, run it now. Fix what its verdict says blocks the merge. Done when the verdict is **Ready to merge**, or every remaining finding is written down for the PR's review notes.

6. **Commit.** Match the subject style in `git log --oneline -15`; absent a style, use an imperative sentence under 72 characters. The body says why the change was needed. End with the co-author trailer your harness specifies.

7. **Push and open the PR.** `git push -u origin <branch>`, then `gh pr create` with a body that follows the PR template. The template is the repo's `.github/PULL_REQUEST_TEMPLATE.md`, or the default in the account's `.github` repository when the repo has none. Fill every section, using the `pr` skill for what goes inside them: its summary visual under what changed and why, its before-and-after evidence under how it was tested, its merge danger under the notes for review. "How it was tested" lists the commands from step 4 with their output, plus anything untested. Add `Closes #N` when an issue exists. The title is the commit subject, or a summary if there are several commits.

8. **Report CI.** Wait for the checks to finish, then give Sam the PR link and the result. On red, read the failing log, name the cause, and propose the fix. On green, say the PR is ready for Sam to merge.
   - **Claude Code desktop note:** use the `ccd_pr` tools (`get_status`, `bind_pr`) and let the app watch CI.
   - **Elsewhere:** `gh pr checks <n> --watch`.
