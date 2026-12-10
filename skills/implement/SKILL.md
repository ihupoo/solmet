---
name: solmet-implement
description: Implement the confirmed PRD at the agreed seam without changing acceptance expectations.
disable-model-invocation: true
---

# Implement

Read `PRD.md`, the current task brief, and `NOTES.md` if it exists.

1. If the spec gate is not approved, stop and ask the user to confirm.
2. Before the first code edit, run `solmet check` once to record the baseline. It is archived automatically when this is the task's first check and the working tree is clean (excluding `.solmet/`). Record whether a check already fails; if it fails in files you are not changing, treat it as pre-existing and do not fix it inside this task.
3. Work one vertical slice at a time at the agreed seam.
4. Use `tdd` when the seam supports it: red → green → refactor.
5. Do not change the PRD manual acceptance list, delete checks, or weaken assertions to make the build green.
6. Keep the change inside the agreed scope; if it cannot, create `NOTES.md` and record the exception there.
7. Use the fastest check as you go; when the change is complete, run `solmet check`.
8. Stop at the verified gate; do not archive without user confirmation.
