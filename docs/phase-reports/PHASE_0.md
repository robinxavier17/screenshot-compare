# Phase 0 report: baseline

|          |                                                                                |
| -------- | ------------------------------------------------------------------------------ |
| Phase    | 0, Baseline                                                                    |
| Dates    | 10 December 2026                                                               |
| Branch   | `phase-0/baseline` (commit `1ed150f`, plus the documentation-layout follow-up) |
| App code | `9da1a75`, unchanged; no product features added                                |
| Status   | **Complete. Awaiting product owner review.**                                   |

## Scope (as authorised)

Analyse the entire repository, execute the existing quality checks, establish comparison accuracy and performance baselines, validate earlier assumptions against the current source, create the required documentation, and present the assessment and a prioritised plan. Don't implement new product features.

## Deliverables

| Deliverable                                               | Location                                                                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Repository assessment and claim validation                | [REPOSITORY_ASSESSMENT.md](../REPOSITORY_ASSESSMENT.md)                                                                     |
| Requirements (FR and NFR IDs, accuracy targets)           | [PRODUCT_REQUIREMENTS.md](../PRODUCT_REQUIREMENTS.md)                                                                       |
| Architecture as built, layer rules, limitations           | [ARCHITECTURE.md](../ARCHITECTURE.md)                                                                                       |
| Roadmap (phases 0–5) and backlog with acceptance criteria | [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md), [BACKLOG.md](../BACKLOG.md)                                      |
| Test strategy and quality gates                           | [TEST_STRATEGY.md](../TEST_STRATEGY.md)                                                                                     |
| Traceability: requirement → code → test → status          | [REQUIREMENTS_TRACEABILITY.md](../REQUIREMENTS_TRACEABILITY.md)                                                             |
| Status, accuracy baseline, root causes                    | [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md)                                                                     |
| Performance baseline and method                           | [PERFORMANCE_BASELINE.md](../PERFORMANCE_BASELINE.md)                                                                       |
| Security and privacy review                               | [SECURITY_PRIVACY.md](../SECURITY_PRIVACY.md)                                                                               |
| Decision records 0001–0007                                | [adr/](../adr/)                                                                                                             |
| Accuracy harness, corpus, raw baseline                    | `benchmarks/accuracy/`, `fixtures/accuracy/`, [`baselines/accuracy-2026-12-10.json`](../baselines/accuracy-2026-12-10.json) |
| Project rules                                             | [CLAUDE.md](../../CLAUDE.md)                                                                                                |

## Quality gates (actual results)

| Gate                                 | Result                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| Type checking                        | Pass                                                                                    |
| Linting                              | Pass (0 errors, 0 warnings)                                                             |
| Formatting                           | Pass                                                                                    |
| Unit tests                           | 95 passed before Phase 0; 100 with the new scoring tests                                |
| Integration (store flows with fakes) | Included in the unit run; pass                                                          |
| E2E (real OCR, Chromium)             | 11 passed                                                                               |
| Production build                     | Pass                                                                                    |
| Unused code and duplication          | 0 findings; 0 % duplication                                                             |
| Security                             | `npm audit` 0 vulnerabilities; privacy E2E passed; review in SECURITY_PRIVACY.md        |
| Accuracy                             | Baseline measured (strict recall 63.9 %, precision 50.0 %), deterministic across 2 runs |
| Performance                          | Baseline measured (median 2.6 s per 1280 × 800 pair)                                    |
| Regression impact                    | None: app code unchanged; the harness and docs are additive                             |

## Key findings

1. Engineering quality is high and the comparison core is cleanly layered.
2. Accuracy is the main weakness: 8 of the 13 strict misses are a labelling problem (position-blind matching), 2 come from the default options, and 3 from OCR.
3. Three paths show a degraded result as clean, which breaks the "never silently treat incomplete comparisons as successful" rule.
4. Security gaps: no Content-Security-Policy, and the CI token isn't least-privilege.

## Deviations and lessons

- The master prompt was not a separate file; the project instructions arrived during the phase and are now `CLAUDE.md`.
- `AGENTS.md` is git-ignored in this repository, so project rules can't live there. It now only points to `CLAUDE.md`.
- PNGs are re-encoded when copied to the Mac. Decoded pixels were verified identical (same pixel hash on both machines), so the committed fixtures are exactly the measured inputs.
- Corrected during review: the end-to-end median for 1280 × 800 pairs is 2.6 s (2.8 s was the median over all 26 cases). A line count and a case count in the status were also corrected before commit.

## Prioritised plan for Phase 1 onwards

The full plan with acceptance criteria is in [BACKLOG.md](../BACKLOG.md), and the phases are in [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md).

| Order | Item                                            | Why now                                          | Expected effect                                                    |
| ----- | ----------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| 1     | REL-01 Surface degraded comparisons             | Project rule; small and contained                | No silent pixel-layer loss; empty side is a warning                |
| 2     | REL-02 + REL-03 Unread and pixel-only changes   | Closes the "No text differences" false all-clear | `edit-button` flagged; headline counts pixel changes               |
| 3     | ACC-05 + ENG-02 Accuracy gate and CI parity     | Protects every later change                      | CI fails on any accuracy regression                                |
| 4     | ACC-01 Position-aware matching                  | Largest accuracy gain, contained in `lib/core`   | Up to 8 of 13 strict misses fixed (strict recall up to about 86 %) |
| 5     | ACC-02 Default options (decision)               | Cheap once decided                               | Up to 2 more                                                       |
| 6     | ACC-04, REL-04, REL-05 OCR and pixel robustness | Harder; measured by the harness                  | Low-contrast and colour cases                                      |
| 7     | SEC-01, ENG-01, ACC-06, ACC-03                  | Hardening and evidence                           | CSP; ≥ 80 % adapter coverage; bigger corpus                        |
| 8     | VRT-01 → VRT-05 Platform                        | Needs trustworthy, accurate results first        | CLI, baselines, batch, GitHub Action                               |

## Decisions requested from the product owner

1. Approve the phase order (honesty, then accuracy, then platform).
2. ACC-02: how case and punctuation edits are reported by default. Recommendation: report them as "Minor", which keeps today's lenient matching while making the edit visible.
3. ADR-0007 (results declare completeness) and ADR-0005 (Node adapters): accept, or request changes.
4. Whether real product screenshots can be added to the corpus (ACC-06), and from where.

## Sign-off

Approved by the product owner on 10 December 2026: the phase order, and decisions 2 (ACC-02: option (b), "Minor") and 3 for ADR-0007. ADR-0005 stays Proposed until Phase 3 starts, and the corpus sources for ACC-06 (decision 4) are still open.

| Role          | Name         | Decision | Date             |
| ------------- | ------------ | -------- | ---------------- |
| Product owner | Robin Xavier | Approved | 10 December 2026 |
