# solmet

**English** | [简体中文](README.zh.md)

A lightweight task workflow and project memory layer for AI coding agents working in local projects. One flow, zero runtime dependencies, all state inside the project.

## Install

```bash
npm i -g @ihupoo/solmet
# or install locally
npm i -g .
# development
npm link
```

Requires Node.js >= 18.17.

## Quick start

```bash
cd your-project
solmet init
solmet start "add keyword filter to the list page"
```

`init` detects the package manager, build/typecheck/lint/test commands and git/svn working copies (read-only), then generates:

```text
.solmet/
  config.json
  spec/                # durable rules, one topic per file
  research/            # current investigations and tradeoffs; decisions/ is created on demand and not recalled by default
  journal/             # session log, by date
  tasks/active/
  tasks/archive/
  tasks/INDEX.md       # CLI-generated view, not a source of truth
AGENTS.md              # managed block: next-step pointer, check commands and memory catalog
.qoder/skills/solmet/SKILL.md   # Qoder router skill (generated)
```

Qoder projects get a router skill at `init`: it only runs `solmet brief` and follows `Next skill`. Other agents use the `AGENTS.md` managed block.

Pure consultation, code explanation and read-only troubleshooting do not create a task. For a small frontend UI or copy change of at most 2 files and 30 lines (reversible, no interface/data/permission/dependency change), the agent proposes doing it directly and skips the task only after you agree; behavior or decision changes made this way are recorded with `solmet remember`. All other changes go through `solmet start`. A task is scoped by its deliverable, not by the message: follow-ups that continue the current goal without a new acceptance criterion are merged into the active task; a new task starts only for a new acceptance goal. If you explicitly authorize direct execution for the session, tasks and PRDs are still created but announced instead of blocking; the agent stops once only for interface/data/permission/dependency or irreversible changes, and final acceptance still needs your confirmation. The agent never enables this on its own. After you confirm the manual acceptance list, the agent records the verified gate and archives the task in the same turn. Commit `.solmet/`, `AGENTS.md` and the generated router skill to the repository: resume and handoff depend on this state. `tasks/INDEX.md` is a generated view; do not edit it.

## Workflow

There is only one flow:

```text
start
  → grill (batched questions along the design tree)
  → spec (thin contract: problem/target behavior/manual acceptance/out-of-scope, depth follows the change)
  → gate spec (human confirmation)
  → implement (run the baseline first; TDD at the seam)
  → check (build/typecheck/lint/test + failure classification + evidence)
  → manual acceptance (PRD checklist)
  → gate verified (human confirmation)
  → archive (move the task + write the journal)
```

- Creating a task is not starting implementation: write code only after the spec and human confirmation.
- A task is scoped by its deliverable: fixes, rework or re-verification that continue the current goal are merged into the active task instead of starting a new one.
- After manual acceptance is confirmed, the verified gate and `archive` happen in the same turn; verified tasks are not left unarchived.
- Human gates only record explicit user confirmation; `--confirmation` is required and `--by` defaults to the OS username.
- `check` records logs and failure classes: `new` blocks acceptance; `pre-existing` / `unrelated` need `--allow-pre-existing` to record an exception.
- A passing `check` writes `CHANGES.md`, ready to use as a commit message or PR description draft; solmet never commits or pushes.
- Editing the PRD invalidates the spec gate; editing the PRD/CHANGES/checks invalidates verified.

## Commands

```bash
solmet init [--agent qoder] [--vcs git|svn|none] [--force] [--json]
solmet start "<task>" [--title ...] [--json]
solmet status [--task <path>] [--json]
solmet brief [--task <path>] [--json]
solmet gate spec --approve [--by <person>] --confirmation "<user's exact words>"
solmet gate spec --reject [--by <person>] --reason "..."
solmet gate verified --approve [--app-url <URL>] [--by <person>] --confirmation "<user's exact words>" [--allow-pre-existing]
solmet check [--task <path>] [--json]
solmet recall "<query>" [--source memory|archive|all] [--limit N] [--max-chars N] [--json]
solmet remember --title "<topic>" --summary "<conclusion and rationale>" [--topic <research file>] [--spec <spec file>] [--json]
solmet archive [--task <path>] [--force] [--json]
solmet map [--init|--skeleton] [--json]
solmet doctor [--root <path>] [--deep] [--json]
solmet skill <name>
```

## Checks and baseline

Run `solmet check` once before implementing: on the task's first check, when the project has git/svn and the working tree is clean (excluding `.solmet/` itself), the run is archived as the baseline (`evidence/baseline.json` and the `baseline` field in TASK.md) instead of grading, leaving task state unchanged; run `solmet check` again after the change to grade. The baseline records commands, exit codes, error summaries, Node/OS, VCS revision, config hash and working-tree state.

`solmet check` classifies failures as introduced by this change (new), pre-existing, unrelated, or unknown; only new blocks acceptance. Pre-existing/unrelated failures need `solmet gate verified --allow-pre-existing`, with the signature and reason recorded under "exceptions" in `CHANGES.md`. Without a baseline (no VCS, a dirty tree, or not the first check), failures are classified only heuristically by changed files.

Check logs and baselines live in the task's `evidence/` directory.

## Memory

- `.solmet/spec/`: durable contracts and conventions;
- `.solmet/research/project-context.md`: lazy project map, a derived cache, not a source of truth;
- `.solmet/research/`: current investigations and tradeoffs;
- `.solmet/research/decisions/`: rejected/historical options, not recalled by default;
- `.solmet/journal/`: session log that links to topics instead of copying them;
- The `AGENTS.md` "memory catalog": titles, one-line summaries and paths for the 10 most recent spec/research topics. It is a generated view capped at 1.5KB; files are the source of truth. It refreshes after `init`, `remember` and `archive`.

`solmet recall` searches locally by keyword, Chinese bigram and quoted phrase: by default it searches `spec/research` (excluding `decisions/`), `--source archive` searches TASK/PRD/CHANGES of archived tasks, and `--source all` also includes the journal. Results carry `updated_at` and a source; archived hits include status, gates and a check summary. Results are historical records: verify against the code.

`solmet remember` records discussions, debugging conclusions or architecture decisions that have no task: it writes a journal entry and optionally writes/creates a `--topic` (research) or `--spec` (spec) topic; `--summary` is capped at 600 characters and fails instead of truncating. Knowledge produced inside a task still belongs to `archive + memory-recording`.

Memory hygiene: when a fact changes, replace the old value in place; do not append or create `xxx-v2.md`. Keep hosts, IDs, dates, commands and error text verbatim. Read counts from the structured `checks` / `gates` in TASK.md. One fact, one home. See `solmet skill memory-recording`.

Task state lives only in the task's `TASK.md`; there is no global ledger, daemon or second source of state.

When archiving, if reusable knowledge was produced, load `solmet skill memory-recording` first and apply its two tests before writing spec/research; do not copy the PRD body.

## Project map (lazy, optional)

No full project map is generated by default. Build one only when a task needs cross-module navigation:

```bash
solmet map            # show status, source commit and coverage
solmet map --init     # create the template only; do not scan the repository
solmet map --skeleton # optional: generate a one-screen static structure skeleton, keep current facts
```

The map only records current structural facts, never rework history, requirement decisions, acceptance evidence or code snippets. When it conflicts with code, code wins. It never blocks a gate.

## VCS

solmet reads git/svn in a read-only way: working-copy root, revision, status and changed files, used for baseline provenance and the project map. It never runs `git` / `svn` write operations.

## Other agents

`AGENTS.md` is the only universal contract; Qoder gets a router skill from `init`. Other agents add a one-line pointer to their own entry file on demand, for example writing "read AGENTS.md first, then follow `solmet brief`" in `CLAUDE.md`. solmet does not pre-build a platform matrix, hooks, upgrade or migrate commands; without a real scenario it generates no adapter files.

## Boundaries

- Does not auto-commit, push or create PRs;
- Does not include test-case management, screenshot evidence or remote acceptance pages;
- Does not include auto-update, background services or a multi-task queue;
- `recall` only performs local term, Chinese bigram and quoted-phrase matching; it does not call embeddings, the network or an external database;
- All state lives inside the project; no external database.

## Tests

```bash
npm test
```

Tests enter through the CLI and assert task state, gates, check evidence and the automatic baseline, the memory catalog, recall/remember, the lazy map, archive and doctor guards in temporary projects.

## References

- [mini-trellis](https://github.com/Tiger-zzZ/mini-trellis): memory-semantics reference (spec / research / journal separation; recall at the start, remember at the end).
- [grill-me](https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me): design-tree questioning reference (used with `grilling` from the same repository).

This project is an original implementation. The references influenced workflow organization and memory semantics only; no code was reused.
