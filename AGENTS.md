# Operating instructions

## First session in a new repository

If `project.json` still has `"template": true`, ask Sam only for project intent and choices the repository cannot reveal. Fill `project.json` and the prose sections of `CONTEXT.md`, run `scripts/project_docs.py sync` with a Python 3 interpreter, add stack-specific ignores and CI for build, lint, and tests, and ask Sam which license he wants (including none). Confirm the issue tracker with him: `docs/agents/issue-tracker.md` assumes this repository's GitHub Issues, and replacing that file is the whole switch. On GitHub, create every label listed in `docs/agents/triage-labels.md`. Ship the setup as one PR. The docs check blocks a copied template until setup is done.

## Where to look

- `README.md`: installation, use, and user-visible behavior.
- `CONTEXT.md`: product intent, constraints, architecture, and links to decisions. Read the relevant section when a task touches it.
- `GLOSSARY.md`: the project's vocabulary, created the first time a term gets settled. Use its words.
- `project.json`: source for the generated name, stack, and command sections in these docs.
- `docs/adr/`: rationale for consequential decisions, created only when needed.
- `docs/workflow.md`: how a change moves from idea to merge, and which skill runs each step.
- `.agents/skills/`: the skills. `.claude/skills/` is a generated mirror: edit the source, then run `scripts/agent_skills.py sync`. `docs/adr/0001-own-agent-skills-in-the-repository.md` says where they came from and which were removed on purpose.

## Working agreement

Read the current file before editing it. Verify claims against code and current docs. Keep changes scoped to the request. Before a PR, run the relevant checks from the generated section below and inspect the result. Report what was tested and what remains uncertain. Do not claim a task is complete until Sam confirms it.

Update `README.md` when setup or user-visible behavior changes. Update `CONTEXT.md` when intent, constraints, components, data flow, or external integrations change. Add a decision record when a consequential choice would otherwise be hard to reconstruct. Change `project.json` when the stack or commands change, then run `scripts/project_docs.py sync` with a Python 3 interpreter and `scripts/project_docs.py check` with a Python 3 interpreter. The script owns only marked sections; write the rest from evidence in the repo. Do not add routine progress or session notes to permanent context.

<!-- project-docs:start -->
## Project checks

- **Test:** `npm test`
- **Lint:** `npm run lint`
<!-- project-docs:end -->

## How a change moves

One ticket, one branch, one PR, one at a time. The next ticket starts after Sam has merged the last one. Parallel builds (skill: `implement-spec`) run only when Sam asks for them by name.

1. **Ticket first.** Work starts from a ticket whose acceptance criteria are checks Sam can run without reading code, written as "when I do X, I see Y", with at least one failure case. A request that arrives without them gets them before any code: draft them, Sam confirms.
2. **Prove it.** Build test-first (skill: `tdd`). Each acceptance criterion gets an automated test where one can exist, and written manual steps where one cannot. The PR shows the test run's output. A change without that output is unfinished.
3. **Fresh review.** Run the `code-review` skill on the finished diff before the PR opens. Fix what its verdict says blocks the merge and put the rest in the PR's review notes.
4. **Close the loop.** When a session goes wrong, or pulls Sam in for something a rule or a check could have prevented, propose that rule or check (skill: `retro`). When a session runs long or drifts, summarize where things stand so Sam can start a fresh session from it.

## Sensitive surface

Sign-in and permissions, personal data, deleting or migrating stored data, money, secrets, and anything that takes input from outside the system. A change here goes slower: say so when proposing it, and add a line to `docs/human-review.md` naming the PR, the area, and what a developer should look at. Sam has a human developer work through that file before the project takes real users.

Secrets stay out of the repository, the conversation, and the logs. Take the shape of the configuration from `.env.example`; Sam enters real values himself (skill: `wizard`). Agents hold no production credentials. Sam approves anything that cannot be undone: merges, deploys, deleting data, rewriting pushed history, spending money.

## Sam

Ops background, directs agents, reviews and steers; does not hand-write code. He decides; you propose. Bring the facts and a recommendation, then wait for his call. When a skill has a question about the code's structure, put it to him as what he would notice in the running software under each option. Offer the counterpoint proactively when he's locked in; he won't ask for it. A change is done when Sam says it is.

Voice: lead with the answer, expand on request. Plain declarative sentences. Prose by default; a table or list only when the information has that shape.

## Git

Branch and PR for every change (skill: `ship`); Sam merges. Fetch `origin` before branching when working in a local checkout. Commit subjects are plain-English imperative sentences describing the change. On agent-authored commits, use a `Co-Authored-By` trailer only when the actual contributing model and its valid address are known; never attribute one model's work to another provider.

## Agent skills

### Issue tracker

Issues and specs live in this repository's GitHub Issues, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The label the ticket skills apply. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repository root. See `docs/agents/domain.md`. When grilling Sam about a plan, also use `domain-modeling` so settled terms and decisions are written down as they land.
