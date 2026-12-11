# ADR-0006: A labelled accuracy corpus as the measure of comparison quality

- Status: Accepted for the harness (Phase 0). The CI gate is implemented (ACC-05) and ran green in GitHub CI on 10 December 2026.
- Date: 10 December 2026 (paths updated the same day, when the repository layout was reorganised before review)

## Context

Before Phase 0, comparison quality was judged from one example pair. No measurement existed, so no improvement could be proven.

## Decision

`benchmarks/accuracy/` holds the harness:

- `cases.mjs`: labelled cases (HTML pages and their expected changes)
- `score.mjs`: the scoring module, which has unit tests
- `run.mjs`: drives the production build in Chromium, as a user would, and scores the JSON export

`fixtures/accuracy/` holds the rendered PNGs, committed so inputs are fixed across machines.

`npm run accuracy` writes `benchmarks/accuracy/results/latest.json` (git-ignored). Accepted baselines are copied to `docs/baselines/`.

Every accuracy fix starts by adding a case that fails, and ends with the new baseline committed.

## Consequences

- Improvements and regressions are measured, by category.
- About 75 s per run of 26 cases on a 2-vCPU container. Fast enough for CI as a separate job.
- The corpus is synthetic (Chromium-rendered pages). Real-world screenshots should be added (ACC-06), with permission and without personal data.
