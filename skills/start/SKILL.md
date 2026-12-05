---
name: solmet-start
description: Start a solmet task when the user asks to change code or artifacts (new feature, change, fix) and no active task exists.
disable-model-invocation: true
---

# Start

Use only when the user asks for a new feature, change or fix and no active task exists.

Do not start for pure questions, code explanation, log inspection or read-only investigation; answer directly and leave `.solmet` untouched. If the user then asks for the fix, start with their original wording.

If the intent is unclear or exploratory, clarify or propose first. Start a task even for small changes. Every task follows the same flow. If the user says this turn should skip the task flow, skip solmet for that turn only; later change requests still start.

1. Run `solmet start "<request>"` from the project root. Do not pass `--title` unless the user explicitly asks for a title; the CLI derives a short title and keeps the full request in the task.
2. Read the brief printed by the command. After every later status change, run `solmet brief` again and follow its 下一步技能（Next skill）.
3. If the brief says a task already exists, run `solmet status` instead of creating a duplicate.
4. Do not write code yet. Follow `grill` → `spec` → `gate spec` before implementation.
5. Stop after the task is created and the brief is presented.

Do not create task state in `.solmet/spec`, `.solmet/research` or `.solmet/journal`.
