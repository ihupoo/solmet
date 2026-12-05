---
name: solmet-grilling
description: Interview the user through a design tree, one frontier per round, until no decision is silently assumed.
---

# Grilling discipline

Map the plan as a design tree. Every decision branches into decisions that depend on it.

Work in rounds:

- The frontier is every decision whose prerequisites are settled.
- Ask the whole frontier in one round, numbered.
- Give a recommended answer for each question.
- Word the question so “yes” accepts the recommendation.
- Wait for the user's answers before the next round.

Facts are your job: inspect the codebase, files and tools. Decisions are the user's: ask and wait.

A question whose answer depends on an open question belongs to a later round.

Stop when the frontier is empty. Summarize settled decisions, open assumptions, scope and non-goals. Do not act until the user confirms shared understanding.
