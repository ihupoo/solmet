---
name: solmet-check
description: Run checks, fix only failures introduced by this change, start the local app when needed, and collect the user's manual acceptance.
disable-model-invocation: true
---

# Check

1. Read the brief and `PRD.md`. The acceptance source is the PRD `人工验收` section.
2. Run `solmet check`.
   - On the first check of a task, when the project has git/svn and the working tree is clean (excluding `.solmet/`), the run is archived as the baseline instead of grading; run it again after edits.
   - It runs build/typecheck/lint/test from `.solmet/config.json` and stops at the first failure.
   - Fix only failures introduced by this change. Do not weaken assertions, delete checks, or change the PRD acceptance list to get green.
   - Do not claim a check passed unless its recorded exit code is 0. Read the log path printed by the CLI.
3. If the only failures are pre-existing/unrelated, report them with their classification and the baseline reference. The verified gate needs `--allow-pre-existing` to record the exception.
4. If manual acceptance needs a running app, start the project's own dev command (read `package.json`; for Vite also read `server.port`/`host`/`https`/`base`). Bind the LAN only if the user needs another device: `npm run dev -- --host 0.0.0.0`. Probe the printed URL and give the user the address. If it only binds loopback, say other machines cannot open it.
5. Ask the user to check every item in the PRD `人工验收` section, listed one by one. Do not claim approval on the user's behalf.
6. Only after explicit confirmation run:
   `solmet gate verified --approve [--app-url <URL>] [--by <人>] --confirmation "<用户原话>"`
   `--by` defaults to the OS user; pass it only when the user names someone else. `--app-url` is optional.
7. Record the gate, then close in the same turn: load `solmet skill archive`, run `solmet archive`, and follow that skill (including memory recording). Do not leave verified tasks unarchived unless the user explicitly asks to keep one open. Remind the user to stop any local dev server when done.
