---
name: solmet-tdd
description: Red-green-refactor at the agreed seam, one vertical slice at a time.
---

# TDD discipline

- Work one vertical slice at a time.
- Start with the smallest failing check at the agreed seam.
- Make it pass with the simplest change.
- Refactor while keeping the check green.
- Do not change acceptance criteria or the PRD manual acceptance list to make the check pass.
- If the seam is wrong, stop and revisit the spec; do not invent a new seam mid-implementation.
- Keep tests at external behavior; avoid coupling to private helpers.
