---
name: solmet-map
description: Read, initialize, or update the lazy project context map without turning it into a second spec or a history log.
disable-model-invocation: true
---

# Project map

Use only when a task is cross-module, or when an exploration produced reusable project structure facts. Do not pre-generate a full map at init.

## Read

1. Run `solmet map` to see status and staleness hints.
2. If the map exists, read only the sections relevant to this task. Do not load the whole file when it is large.
3. Verify statements against current code before relying on them. Code wins.
4. If `source_commit` is old or `scope` does not cover your paths, treat the map as stale.

## Create

- Small or unknown project: `solmet map --init` creates an empty template; fill it only after exploration.
- Large project: `solmet map --skeleton` adds a one-screen deterministic structure index. This does not scan semantics or replace code reading.
- The map is optional and never blocks a gate.

## Update

Write current-state facts only:

- scope/paths covered;
- entrypoints and call chains;
- reusable seams and test commands;
- conventions and invariants;
- risk zones;
- unknowns/areas not covered.

Rules:

- Delete false or stale statements; do not append a changelog, rework history or "previously we tried".
- Keep `source_commit`, `updated_at`, `scope`, `confidence` and `unknowns` current in the metadata block.
- `--skeleton` refreshes structure only and does not make old current facts fresh; after verifying/updating facts, set `source_commit` to the commit you verified against.
- Do not put task status, acceptance evidence, PRD content or code dumps in the map.
- One home per fact: confirmed durable rules go to `.solmet/spec/`; current investigations go to `.solmet/research/`; rejected/historical options go to `.solmet/research/decisions/` (not auto-recalled); session history goes to `.solmet/journal/`.
- Map is a cache, not a source of truth. When it disagrees with code, change the map.
