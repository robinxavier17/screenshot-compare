# Product requirements

|         |                                                                                                                                               |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Product | Screenshot Compare                                                                                                                            |
| Owner   | Robin Xavier                                                                                                                                  |
| Status  | Statuses verified by the [implementation audit](IMPLEMENTATION_AUDIT.md), 10 December 2026                                                    |
| Related | [Architecture](ARCHITECTURE.md) · [Roadmap](IMPLEMENTATION_ROADMAP.md) · [Backlog](BACKLOG.md) · [Traceability](REQUIREMENTS_TRACEABILITY.md) |

## 1. Objective

An intelligent, privacy-first visual regression testing and UI validation platform. It tells a reviewer, with evidence, what changed between two renderings of a user interface, in text and in pixels, and lets them sign the change off as expected or raise it as a bug.

Today the product is a browser app that compares one pair of screenshots. The objective is broader: repeatable comparisons in CI, baselines, and batches. This document states the requirements for both, and marks which exist today.

## 2. Users and jobs

| User                             | Job to be done                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| QA engineer                      | Confirm a release changed only what it was meant to; log every unexpected change as a bug with evidence. |
| Product owner                    | Sign off a UI change quickly without reading code.                                                       |
| Content or localisation reviewer | Check that copy, prices, dates and translations changed exactly as specified.                            |
| Developer or CI pipeline         | Fail a build when a screen changes unexpectedly, without sending screenshots to a third party.           |

## 3. Principles (apply to every requirement)

1. **Local-first.** Screenshots are processed on the user's device or CI runner. Nothing leaves without explicit approval.
2. **Honest results.** An incomplete or degraded comparison is never presented as a clean pass.
3. **Deterministic first.** The same inputs and settings give the same result. Any AI-assisted interpretation is secondary and labelled.
4. **Evidence over assertion.** Every reported change points to where it is on both images.

## 4. Functional requirements

Status: **Done** (implemented and tested), **Partial** (exists with known gaps), **Planned** (not started). Evidence for each status is in the [traceability matrix](REQUIREMENTS_TRACEABILITY.md).

### Input

| ID    | Requirement                                                                    | Status                                               |
| ----- | ------------------------------------------------------------------------------ | ---------------------------------------------------- |
| FR-01 | Load a Before and an After screenshot by file picker, drag and drop, or paste. | Done; paste and drag and drop untested (audit A5)    |
| FR-02 | Reject non-image files and oversized images with a clear message.              | Done; oversize and corrupt files untested (audit A5) |
| FR-03 | Provide an example pair so a first-time user can see the tool work.            | Done                                                 |

### Text comparison

| ID     | Requirement                                                                                                                                                                                                                                                                                                                                               | Status                                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-10  | Read text from both screenshots with OCR on the device.                                                                                                                                                                                                                                                                                                   | Done                                                                                                                                                  |
| FR-11  | Classify each text item as Same, Changed, Removed or Added, with a word-level diff for Changed.                                                                                                                                                                                                                                                           | Done: edits in place paired by position (ACC-01); reordered content by position (REL-07); text that wraps differently matched as a word flow (ACC-08) |
| FR-12  | Report an in-place edit as one Changed item, whatever the size of the edit.                                                                                                                                                                                                                                                                               | Done (ACC-01, ACC-08)                                                                                                                                 |
| FR-13  | Offer options to ignore case, punctuation and numbers; the active options are visible in results and exports.                                                                                                                                                                                                                                             | Partial: options exist; exports do not record them.                                                                                                   |
| FR-14  | Suppress OCR misreads where the pixels are identical.                                                                                                                                                                                                                                                                                                     | Done                                                                                                                                                  |
| FR-15  | Read light text on dark backgrounds.                                                                                                                                                                                                                                                                                                                      | Done                                                                                                                                                  |
| FR-16  | Support at least 12 OCR languages; English works offline.                                                                                                                                                                                                                                                                                                 | Done; only English tested end to end                                                                                                                  |
| FR-17  | Tell the user when parts of a screenshot that changed could not be read as text.                                                                                                                                                                                                                                                                          | Done (REL-02): Visual rows of kind `unread`                                                                                                           |
| FR-103 | Strict numeric validation: a change to a number's digits, sign, currency, decimal or thousands separator, percent sign, or the punctuation inside a reference number (order, invoice, SKU, phone, date, time, version) is always reported, even when punctuation or case is ignored. On by default; switched off only by "Ignore numbers" or by the user. | Done (10 Dec 2026)                                                                                                                                    |

### Visual comparison

| ID    | Requirement                                                                                     | Status                                                                                                                  |
| ----- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| FR-20 | Show a pixel-difference layer and the share of pixels changed.                                  | Done                                                                                                                    |
| FR-21 | List pixel-only changes (no text involved) as reviewable items.                                 | Done (REL-03; reordered content fixed by REL-07)                                                                        |
| FR-22 | Detect small but real colour changes, with a configurable tolerance.                            | Planned (REL-04)                                                                                                        |
| FR-23 | Compare screenshots of different sizes or with shifted content without flagging the whole page. | Partial: vertical offsets up to 3 px aligned (REL-06); larger shifts and a taller Before flagged, not compared (REL-05) |
| FR-24 | Side by side, Stacked, Swipe and Blend views, with linked zoom and scroll.                      | Done                                                                                                                    |
| FR-25 | Ignore areas (clocks, ads) that apply to text and pixel comparison.                             | Done                                                                                                                    |

### Review and reporting

| ID    | Requirement                                                       | Status           |
| ----- | ----------------------------------------------------------------- | ---------------- |
| FR-30 | Step through changes by keyboard; mark each Expected or Bug.      | Done             |
| FR-31 | Filter by status, review state and text.                          | Done             |
| FR-32 | Export HTML (self-contained, with crops), CSV, JSON and Markdown. | Done             |
| FR-33 | Save and reopen a review session from a local file.               | Planned (VRT-06) |

### Platform (visual regression testing)

| ID    | Requirement                                                                                                                          | Status                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| FR-40 | Run the same comparison from the command line in Node.js, with JSON and JUnit output and a non-zero exit code on unexpected changes. | Planned (VRT-01, VRT-02) |
| FR-41 | Store approved baselines and compare new screenshots against them.                                                                   | Planned (VRT-03)         |
| FR-42 | Compare many screenshot pairs in one run, with a summary.                                                                            | Planned (VRT-04)         |
| FR-43 | A GitHub Action that runs the CLI in a pull request.                                                                                 | Planned (VRT-05)         |

## 5. Non-functional requirements

| ID     | Requirement                                                                                                                                                              | Measure                                                                                                      | Status                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Privacy: no screenshot, OCR result or export leaves the device.                                                                                                          | Automated network test fails on any upload or cross-site request.                                            | Done                                                                                                                          |
| NFR-02 | Privacy is enforced by the browser, not only by code.                                                                                                                    | Content-Security-Policy limits connections to the app's own origin (and the language-model CDN when chosen). | Planned (SEC-01)                                                                                                              |
| NFR-03 | Honest results: a degraded comparison (OCR or pixel layer failed, text unreadable in changed areas, empty side) is shown as a warning or error, never as a clean result. | Every degraded path has a test that asserts a visible warning.                                               | Done for Phase 1 scope: every degraded path warns (REL-01, REL-02, REL-03, REL-06) and reordered content is reported (REL-07) |
| NFR-04 | Determinism: identical inputs and settings give identical results.                                                                                                       | Accuracy harness run twice gives identical output.                                                           | Done on one machine and browser; cross-browser not measured (ENG-04).                                                         |
| NFR-05 | Accuracy, measured on the labelled corpus in `benchmarks/accuracy`.                                                                                                      | Strict recall and precision; targets in §6.                                                                  | Done: gate green locally and in GitHub CI (ACC-05, 10 Dec 2026)                                                               |
| NFR-06 | Performance: a 1280 × 800 pair compares in under 4 s on a typical laptop; the page stays responsive.                                                                     | End-to-end median from the harness.                                                                          | Done (2.6 s median on a 2-vCPU container)                                                                                     |
| NFR-07 | First load stays small: under 250 KB of gzipped JavaScript before OCR is needed.                                                                                         | Build output.                                                                                                | Done (215 KB)                                                                                                                 |
| NFR-08 | Accessibility: keyboard operable, labelled controls, reduced-motion respected; WCAG 2.2 AA checked automatically.                                                        | axe checks in E2E.                                                                                           | Partial: manual measures only (ENG-07).                                                                                       |
| NFR-09 | Works in current Chrome, Edge, Firefox and Safari.                                                                                                                       | E2E on all three engines.                                                                                    | Partial: Chromium only in CI (ENG-04).                                                                                        |
| NFR-10 | Code quality gates pass on every change: types, lint, format, unit, E2E, build, no unused code.                                                                          | CI.                                                                                                          | Done: every gate in CI, green on `main` (ENG-02, 10 Dec 2026)                                                                 |

## 6. Accuracy targets

Measured with `npm run accuracy` on the corpus in `benchmarks/accuracy/cases.mjs` (26 labelled pairs, 36 expected changes). Definitions are in [TEST_STRATEGY.md](TEST_STRATEGY.md#accuracy).

| Metric                                            | Baseline (10 Dec 2026) | Target after Phase 2 |
| ------------------------------------------------- | ---------------------- | -------------------- |
| Strict recall (right change, right label)         | 63.9 %                 | ≥ 90 %               |
| Strict precision                                  | 50.0 %                 | ≥ 90 %               |
| Lenient recall (change shown, label may be wrong) | 86.1 %                 | ≥ 95 %               |
| False alarms on no-change controls                | 1 in 3 controls        | 0                    |
| Cases fully correct                               | 16 of 26               | ≥ 24 of 26           |

After FR-103 (10 December 2026) the corpus has 31 cases (5 strict-number cases added): strict recall 68.3 %, strict precision 54.9 %, lenient recall 87.8 %, 21 of 31 cases fully correct, 1 control false alarm ([`accuracy-2026-12-10-fr103.json`](baselines/accuracy-2026-12-10-fr103.json)). On the 31-case corpus without FR-103 the figures were 56.1 % and 50.0 %, with 16 of 31 fully correct.

Targets apply to the corpus as it grows; a new case that exposes a weakness is added before the fix, so the fix is measured.

## 7. Out of scope (for now)

- Cloud processing or accounts. Any future hosted option must be opt-in and is a separate decision record.
- AI-generated explanations of changes. If added, they sit beside deterministic results and never change them.
- Capturing screenshots (the platform compares screenshots it is given; capture is left to Playwright, Cypress or similar).
