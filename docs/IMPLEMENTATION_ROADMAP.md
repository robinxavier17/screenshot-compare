# Implementation roadmap

Phases run in order. Each ends at a review boundary: work stops, results are reported with measured evidence, and the next phase starts only when the product owner approves. Item details and acceptance criteria are in [BACKLOG.md](BACKLOG.md).

| Phase                             | Goal                                            | Items                                                                                                                         | Exit criteria                                                                                                                        |
| --------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **0. Baseline** (this phase)      | Know exactly where the product stands.          | Analysis, quality checks, accuracy and performance baselines, governing documents.                                            | Documents reviewed and approved. Baseline committed.                                                                                 |
| **1. Trustworthy results**        | A result never looks cleaner than the evidence. | REL-01, REL-02, REL-03, ACC-05, ENG-02, ENG-03; added: FR-103, REL-06; proposed by the audit: REL-07                          | No silent degraded paths (tested). `edit-button` reports an Unread change. Accuracy gate runs in CI.                                 |
| **2. Comparison accuracy**        | Report the right change with the right label.   | ACC-01, ACC-02, ACC-03, ACC-04, REL-04, REL-05, ACC-06, SEC-01, SEC-02, ENG-01; proposed by the audit: ACC-07, ENG-09, ARC-01 | Strict recall ≥ 90 %, strict precision ≥ 90 %, 0 control false alarms, on the (grown) corpus. CSP in place. Adapter coverage ≥ 80 %. |
| **3. Platform foundations**       | The same engine runs in CI.                     | ENG-06, VRT-01, VRT-02, VRT-06                                                                                                | The CLI compares the corpus in Node with documented parity. JUnit output works in a sample pipeline.                                 |
| **4. Visual regression workflow** | Baselines, batches and pull-request checks.     | VRT-03, VRT-04, VRT-05                                                                                                        | A sample repository gates a pull request on screenshots, entirely on the runner.                                                     |
| **5. Hardening**                  | Ready for wider public use.                     | ENG-04, ENG-07, ENG-08, ENG-05                                                                                                | Chromium, Firefox and WebKit green. No serious accessibility violations. Performance budgets met.                                    |

## Why this order

1. **Honesty before accuracy.** The project rules forbid treating incomplete comparisons as successful. Phase 0 found three ways it happens today (see [ADR-0007](adr/0007-results-declare-completeness.md)). Fixing these first means that every later accuracy gain is reported honestly, and that the CI gate catches regressions from Phase 2 onwards.
2. **Accuracy before platform.** A CLI that makes CI pass or fail on a 64 % strict recall would spread the weakness. The biggest single gain is ACC-01 (up to 8 of 13 strict misses), and it's contained within `lib/core`.
3. **Platform before workflow.** Baselines, batches and the GitHub Action all need the Node engine (VRT-01).
4. **Hardening last, but not ignored.** ENG-05 dependency updates can happen in any phase as small, separate changes.

## Working rules per item

From the project instructions:

- one item, or a small related group, per branch, named after the backlog ID (for example `feature/REL-01-degraded-results`)
- acceptance criteria confirmed before coding
- tests added for new behaviour
- the quality gates run, and actual results recorded in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)
- no push or deploy without approval
