---
name: solmet-archive
description: Archive a verified task and record the reusable decisions in project memory.
disable-model-invocation: true
---

# Archive

1. Confirm the task is verified; if not, stop.
2. Run `solmet archive`. It moves the task to `.solmet/tasks/archive/`, writes a journal entry and refreshes the AGENTS memory catalog.
3. Confirm the archived task and journal paths.
4. If the task produced reusable knowledge, you MUST run `solmet skill memory-recording` and follow it before touching `.solmet/spec/` or `.solmet/research/`. Do not decide from any summary of the rules.
5. Propose candidate entries with that skill's tests and wait for the user to confirm; if nothing qualifies, say so and stop. Do not write spec just to fill the step.
6. Do not copy the PRD into memory. Link to the archived task.
7. Reply with the archived task path and journal path.
