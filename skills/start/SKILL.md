---
name: solmet-start
description: Start a solmet task when the user asks to change code or artifacts (new feature, change, fix) and no active task exists.
disable-model-invocation: true
---

# Start

Use only when the user asks for a new feature, change or fix and no active task exists.

Do not start for pure questions, code explanation, log inspection or read-only investigation; answer directly and leave `.solmet` untouched. If the user then asks for the fix, start with their original wording.

If the intent is unclear or exploratory, clarify or propose first.

Small change (all true: at most 2 files including styles/tests, at most 30 lines, frontend UI or copy only, reversible, no public interface/data/permission/dependency change): propose skipping the task once, e.g. "This is a small change (what); I'll do it directly without a task, OK?" Only skip when the user agrees in this turn; otherwise start the task. For any other change, start the task without asking. After a skipped change that alters behavior or decisions (not plain wording/format), record it with `solmet remember` and still run the relevant typecheck/lint.

Task boundary is the deliverable, not the message: follow-up fixes, rework or re-verification that continue the current task's goal without a new acceptance criterion belong to the existing task (update its PRD/CHANGES); start a new task only when a new acceptance goal appears.

Authorized direct-run session: when the user explicitly authorizes direct execution for the session (e.g. "just do it this session, no per-task confirmations"), still create tasks and write the PRD, but do not block: announce the task's problem/target behavior/acceptance in one line, record the spec gate with the user's authorization words, and implement immediately. Stop once only for interface/data/permission/dependency changes or irreversible operations. Final acceptance still requires the user's explicit confirmation. The agent must never enter this mode on its own, and it lasts until the user revokes it.

Every task follows the same flow. If the user says this turn should skip the task flow, skip solmet for that turn only; later change requests still start.

1. Run `solmet start "<request>"` from the project root. Do not pass `--title` unless the user explicitly asks for a title; the CLI derives a short title and keeps the full request in the task.
2. Read the brief printed by the command. After every later status change, run `solmet brief` again and follow its 下一步技能（Next skill）.
3. If the brief says a task already exists, run `solmet status` instead of creating a duplicate.
4. Do not write code yet. Follow `grill` → `spec` → `gate spec` before implementation.
5. Stop after the task is created and the brief is presented.

Do not create task state in `.solmet/spec`, `.solmet/research` or `.solmet/journal`.
