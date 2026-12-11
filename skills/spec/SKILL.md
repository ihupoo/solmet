---
name: solmet-spec
description: Write the thin PRD contract for a task, at the depth the change needs, including manual acceptance and out-of-scope.
disable-model-invocation: true
---

# Spec

Read the task request, the grill conclusions and the project glossary/ADR notes.

1. If `.solmet/research/project-context.md` exists, read only the sections relevant to this task and verify them against current code. Then explore only the code needed to understand current behavior and the best test seam.
2. Choose the PRD depth from the change itself; do not add a mode or profile.
   - Single behavior, single file, reversible, no cross-module dependency: write a five-line contract with only 问题、目标行为、人工验收、非目标.
   - Cross-module, permission/data/public-interface change, or hard to reverse: use the full structure and add user stories, implementation decisions, test seam and risks where they carry real information.
3. Prefer an existing seam. Use the highest seam possible. The ideal is one seam. Tell the user which seam you chose and why; wait for confirmation if it is not obvious.
4. Write `PRD.md` with these sections, keeping each one concrete and free of padding:
   - problem and user-visible target behavior (目标行为), not the implementation path;
   - manual acceptance: 1–3 observable checks, numbered A1, A2…; each states entry, action and expected result;
   - out-of-scope;
   - optional sections only when they add information.
5. Remove the `solmet:draft` marker and every `待补充` placeholder only when the PRD is complete.
6. Do not write code yet. Show the PRD and the manual acceptance checklist; after explicit user confirmation run `solmet gate spec --approve [--by <人>] --confirmation "<用户原话>"`. In a user-authorized direct-run session, announce the PRD summary and record the gate with the session authorization words instead of waiting for a per-task confirmation; still stop once before interface/data/permission/dependency or irreversible changes.

If the requirement is ambiguous, go back to `grill` instead of inventing intent in the PRD.
