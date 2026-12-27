# How a change moves

The path from an idea to merged code, and the skill that runs each step. `AGENTS.md` holds the rules agents follow; this page is the map for the person steering.

Skills live in the repository, so every harness has them. In Claude Code type `/name`. In Codex type `$name`. In OpenCode ask for the skill by name.

## The main path

| Step | Skill | What you get | What you check |
| --- | --- | --- | --- |
| Sharpen the idea | `grilling` | An interview that settles the open questions; `domain-modeling` records the settled vocabulary in `GLOSSARY.md` | Every answer is one you would stand behind |
| Write it down | `to-spec` | A spec in the issue tracker | It describes what you want from the user's side |
| Split it up | `to-tickets` | A breakdown, then full drafts, then tickets: each a thin end-to-end slice with acceptance criteria | The breakdown, the questions it asks you, and the drafts before they publish. Each criterion reads "when I do X, I see Y", at least one covers a failure, and every behaviour in them is one you or the spec decided |
| Build one ticket | `tdd` | Code written test-first | Nothing yet |
| Review | `code-review` | A verdict in plain language: ready to merge, fix first, or your call | The verdict and anything under "Could not confirm" |
| Open the PR | `ship` | A pull request with the test output in it and CI reported | CI is green, and anything the PR asks you to decide |
| Merge | You | | |
| Look back | `retro` | Proposed rules and checks so the same mistake cannot recur | Which ones to adopt |

One ticket at a time. Start the next one after the last is merged.

## When something else is going on

| Situation | Skill |
| --- | --- |
| The effort is too big or too foggy to spec yet | `wayfinder` |
| You want a whole spec's tickets built in parallel | `implement-spec` |
| A design question needs something you can click | `prototype` |
| A question needs reading done first | `research` |
| Something is broken and the cause is not obvious | `diagnosing-bugs` |
| A step needs you personally: an account, a key, a dashboard | `wizard` |

`codebase-design`, `domain-modeling`, `pr`, and `writing-for-agents` run on their own when an agent needs them; you do not call them.

When a session runs long or drifts, ask for a short summary of where things stand and start a fresh session from it.

## Going slower on purpose

Some changes cost more when they are wrong: sign-in and permissions, personal data, deleting or migrating stored data, money, secrets, and anything that takes input from outside. `AGENTS.md` calls this the sensitive surface. For these, the review goes deeper, and each PR adds a line to `docs/human-review.md`. Before the project takes real users, give that file to a human developer and have them read those parts of the code.

A clean review means nothing was found. The reviewer is the same kind of model as the author and shares its blind spots, which is why the human pass exists.

In Claude Code, `/review` still runs the built-in bug hunt, separate from this repository's `code-review`. On a sensitive change it is a cheap second opinion.

## What only you do

Merge. Enter real secrets. Approve anything that cannot be undone. In Claude Code, `.claude/settings.json` backs this up: it blocks the file tools from reading `.env` files, blocks the usual merge command, and makes a force-push ask first. These catch the ordinary case; they are guardrails, and the rule in `AGENTS.md` is what covers the rest and the other harnesses.

## Changing the skills

The skills belong to this repository. Edit them in `.agents/skills/`, then run `python scripts/agent_skills.py sync` to refresh the copy Claude Code reads. `docs/adr/0001-own-agent-skills-in-the-repository.md` says where they came from and which ones were removed on purpose.
