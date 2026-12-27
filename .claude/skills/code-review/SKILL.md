---
name: code-review
description: "Fresh-context review of the changes since a fixed point (commit, branch, tag, PR, or merge-base) on three axes: Spec (does it do what the ticket asked, and only that?), Bugs (will it break, leak, or fail silently?), and Proof (do the tests prove it, and does it follow this repo's standards?). Runs the axes as parallel reviewers and ends in a plain-language merge verdict. Use when the user wants to review a branch, a PR, or work-in-progress changes, or asks to \"review since X\"."
---

Three-axis review of a diff, reported for a reader who directs agents and does not read code:

- **Spec**: does the diff implement the originating ticket, all of it and only it?
- **Bugs**: will it break, leak, or fail silently?
- **Proof**: do the tests prove each acceptance criterion, and does the code follow this repo's standards?

Each axis is one **reviewer**: a sub-agent that receives the diff, the ticket, and its brief, and nothing from this session. A reviewer that inherits the author's reasoning inherits the author's blind spots, so the brief is all it gets.

The issue tracker should have been provided to you. If not, read `docs/agents/issue-tracker.md`; if it is missing, ask Sam where tickets live.

## Process

### 1. Pin the fixed point

Use the fixed point the user gave (a commit, branch, tag, `HEAD~5`). For a PR number, review `gh pr diff <n>` and take the commits from `gh pr view <n> --json commits`. With nothing given, use the merge-base with the default branch.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base), and the commit list from `git log <fixed-point>..HEAD --oneline`.

Done when the fixed point resolves and the diff is non-empty. A bad ref or an empty diff stops here.

### 2. Find the ticket

Look for the originating ticket or spec, in this order:

1. Issue references in the commit messages or PR body (`#123`, `Closes #45`), fetched via the workflow in `docs/agents/issue-tracker.md`.
2. A path the user passed as an argument.
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. Ask the user where it is.

With no ticket, the Spec reviewer is skipped and the verdict says so: nobody wrote down what done means, so the review can only say whether the code is sound.

### 3. Mark the sensitive surface

From the changed files and the diff, list which of these the change touches: sign-in, sessions, or permissions; personal data; deleting or migrating stored data; money; secrets or credentials; anything that takes input from outside the system (requests, uploads, webhooks, imported files).

Done when each one is marked touched or untouched. The list goes to the Bugs reviewer and into the report.

### 4. Dispatch the three reviewers in parallel

Give each reviewer:

- the diff command and commit list from step 1;
- the ticket's text or path from step 2;
- the sensitive surface from step 3;
- the instruction to read its section of `.agents/skills/code-review/REVIEWERS.md` and follow it exactly.

Reviewers are read-only on this checkout and dispatch no sub-agents of their own. Where the harness has no sub-agents, work through the three briefs yourself, one at a time, and say in the report that the review ran in the author's context.

### 5. Verify every finding

Open the cited lines yourself and rate each finding **certain**, **likely**, or **unsure** that it is real and that this diff introduced it.

- Keep the certain and the likely.
- Move the unsure to **Could not confirm**, one line each.
- Drop anything that existed before the diff, anything a linter, type checker, or CI run already catches, and any style preference no documented standard asks for.

Done when every finding a reviewer returned has a rating or a reason it was dropped.

### 6. Report

```markdown
## Verdict

**Ready to merge** | **Fix first** | **Sam's call**: <one sentence on what a person using the software would experience>

Sensitive surface: <what step 3 marked touched, or "none">

## Spec

## Bugs

## Proof

## Could not confirm

## Not reviewed
```

Write each finding consequence-first: what goes wrong for the person using the software, then `file:line`, then the fix. "A signed-out visitor can open another member's page (`routes/member.ts:41`): check the session before loading the profile."

Choose the verdict by these rules:

- **Fix first**: a surviving finding breaks an acceptance criterion, loses or exposes data, or fails silently.
- **Sam's call**: the findings are trade-offs, scope questions, or a missing ticket.
- **Ready to merge**: nothing survived that blocks. Say "nothing found", which is what a clean review means.

Keep the three axes separate, each under its own heading, and name the worst finding within each. **Not reviewed** lists what the reviewers could not check and why: files they could not read in full, behaviour that needs the running app, anything outside the diff.

When the sensitive surface is touched, close the report with what a human developer should look at, as lines ready for `docs/human-review.md`.

## Why three axes

A change can pass one and fail the others. Code can follow every standard and build the wrong thing, do exactly what the ticket asked and lose data on an edge case, or be correct today with tests that would stay green if it broke tomorrow. Reporting the axes separately stops one from masking another.
