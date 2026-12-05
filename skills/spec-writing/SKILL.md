---
name: solmet-spec-writing
description: Write a thin, living spec: intent, acceptance, seams, decisions and out-of-scope, not an implementation manual.
---

# Spec writing discipline

- Write what the user should observe and why; do not write a step-by-step implementation.
- Prefer one high test seam; reuse existing seams before adding new ones.
- Include out-of-scope and rejected options; these cannot be recovered from code.
- Do not include file paths or long code snippets; decision-rich prototype fragments are the exception.
- Separate confirmed behavior, agreed-but-not-implemented policy, and inference.
- Keep one current rule in the document that already owns it; link instead of copying.
- Remove the `solmet:draft` marker only when the document is complete.
- Update affected docs in the same task when implementation changes behavior.
- The PRD is the evaluation oracle; code is the implementation, tests are the executable checks, and the manual acceptance list is the user's acceptance.
