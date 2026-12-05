---
name: solmet-spec
description: Write the thin PRD for a task, including the test seam, manual acceptance, decisions and out-of-scope.
disable-model-invocation: true
---

# Spec

Read the task request, the grill conclusions and the project glossary/ADR notes.

1. If `.solmet/research/project-context.md` exists, read only the sections relevant to this task and verify them against current code. Then explore only the code needed to understand current behavior and the best test seam.
2. Prefer an existing seam. Use the highest seam possible. The ideal is one seam.
3. Tell the user which seam you chose and why; wait for confirmation if it is not obvious.
4. Write `PRD.md` using the project template:
   - problem and user-visible solution;
   - user stories;
   - implementation decisions (no file paths or long code snippets);
   - testing decisions, including the chosen seam;
   - manual acceptance: 3–5 observable checks (entry, action, expected result);
   - out-of-scope;
   - assumptions/risks.
5. Remove the `solmet:draft` marker only when the PRD is complete.
6. Do not write code yet. Show the PRD and the manual acceptance checklist; after explicit user confirmation run `solmet gate spec --approve [--by <人>] --confirmation "<用户原话>"`.

If the requirement is ambiguous, go back to `grill` instead of inventing intent in the PRD.
