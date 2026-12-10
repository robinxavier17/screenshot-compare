# ADR-0006: A labelled accuracy corpus as the measure of comparison quality

- Status: Accepted for the harness (Phase 0). The CI gate is Proposed (Phase 1).
- Date: 10 December 2026

## Context

Before Phase 0, comparison quality was judged from one example pair. No measurement existed, so no improvement could be proven.

## Decision

`tests/accuracy/` holds:

- `cases.mjs`: labelled cases (HTML pages and their expected changes)
- `corpus/`: their rendered PNGs, committed so inputs are fixed across machines
- `score.mjs`: the scoring module, which has unit tests
- `run.mjs`: drives the production build in Chromium, as a user would, and scores the JSON export

`npm run accuracy` writes `tests/accuracy/results/latest.json` (git-ignored). Accepted baselines are copied to `docs/baselines/`.

Every accuracy fix starts by adding a case that fails, and ends with the new baseline committed.

## Consequences

- Improvements and regressions are measured, by category.
- About 75 s per run of 26 cases on a 2-vCPU container. Fast enough for CI as a separate job.
- The corpus is synthetic (Chromium-rendered pages). Real-world screenshots should be added (ACC-06), with permission and without personal data.
