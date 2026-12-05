---
name: solmet-memory-recording
description: Record confirmed decisions and durable conventions in one home, without turning memory into task state.
---

# Memory recording discipline

Use memory only for reusable knowledge, not task status.

Before writing anything, apply two tests:

- Future-task test: only rules that a different future task could violate belong in `.solmet/spec/`. Descriptions of how this feature is built, laid out or ordered belong to the PRD and the code.
- Contract test: state the agreed behavior itself, concretely enough to judge without reading the implementation. If changing the fact would need product agreement (formats, interaction shape, empty/error behavior), write it in spec and keep code in sync. If changing it is pure refactoring (component names, CSS, function signatures, pixel-level choices), keep it out.

Choose one home:

- `.solmet/spec/` for durable contracts and conventions;
- `.solmet/research/project-context.md` for reusable current structure facts (a cache, not a rule);
- `.solmet/research/` for current investigations and tradeoffs;
- `.solmet/research/decisions/` for rejected or historical options; it is not auto-recalled;
- `.solmet/journal/` for the session log, linking to the topic.

Rules:

- Update the document that already owns the rule; do not duplicate it.
- Replace, do not append: when the same fact changes, update the owning document in place with the new value and date; do not keep the old value next to it or create a `xxx-v2.md` file.
- Preserve exact strings verbatim: hosts, IDs, dates, commands and error text stay as written.
- Read counts from structured task state (`TASK.md` checks and gates), not from prose such as "failed three times".
- Project context is current-state only: delete stale statements; do not append a changelog or rework history.
- Do not put requirements, acceptance evidence, task status or code dumps in the project map.
- Keep conditions with the rule: “when X, do not Y” is not “never Y”.
- Distinguish confirmed decisions, implemented capabilities and inference.
- An agreed future policy is not implemented; label it.
- Rejected approaches stay in `research/decisions/` and are labeled rejected; do not surface them in default recall.
- Journal links to the topic; it does not copy the body.
- Update affected docs in the same task when code changes behavior.
- Archive stale research; do not surface it in default recall.
- Do not write task status, checklists or acceptance evidence into memory.

Optional: a cheaper model may draft journal or `remember` summaries; implementation and checks stay on the main model.
