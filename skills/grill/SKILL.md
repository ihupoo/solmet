---
name: solmet-grill
description: Clarify a task through a design-tree interview, one frontier per round, before any spec or code is written.
disable-model-invocation: true
---

# Grill

Read `.solmet/tasks/active/<task>/PRD.md` and the task request first.

If `.solmet/research/project-context.md` exists, read only the sections relevant to this task and verify them against current code. Do not load the whole map.

Use the `grilling` discipline skill. In short:

- Map the work as a design tree: every decision branches into decisions that depend on it.
- The frontier is the set of decisions whose prerequisites are settled.
- Ask the whole frontier in one round, numbered, with a recommended answer for each.
- Word each question so “yes” accepts the recommendation.
- Facts come from the codebase, files and tools, not from the user. Decisions come from the user.
- Recompute the frontier after each answer. Stop when the frontier is empty.
- Do not write code, do not edit PRD acceptance expectations, and do not run gates.

When the frontier is empty, summarize the agreed scope, non-goals, acceptance and risks, then hand off to `spec`.
