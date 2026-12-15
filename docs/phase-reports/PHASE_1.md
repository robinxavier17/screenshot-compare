# Phase 1 report: trustworthy results (quality review)

|                |                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Phase          | 1, Trustworthy results: "a result never looks cleaner than the evidence"                                                    |
| Review date    | 10 December 2026                                                                                                            |
| Code reviewed  | `0c1b558` on `feature/REL-02-03-visual-changes`, stacked on `phase-0/baseline`, REL-01 and FR-103; nothing pushed or merged |
| Requested by   | The product owner: a complete quality review against requirements, acceptance criteria and Definition of Done               |
| Recommendation | **Not ready for phase approval.** Three of the six roadmap items are not started, so one exit criterion is unmet.           |

The code reviewed was confirmed identical to commit `0c1b558` before any check ran (checksums of every source and document file, compared on both machines). Every result below was produced during this review; none is copied from an earlier record.

## 1. Scope and item status

| Item                                        | Roadmap | Status          | Acceptance criteria                                    |
| ------------------------------------------- | ------- | --------------- | ------------------------------------------------------ |
| REL-01 Surface degraded comparisons         | Phase 1 | Done            | 6 of 6 met                                             |
| REL-02 Flag changed areas OCR couldn't read | Phase 1 | Done            | Met together with REL-03 (9 of 9)                      |
| REL-03 Count and list pixel-only changes    | Phase 1 | Done            | Met together with REL-02                               |
| FR-103 Strict numeric validation            | Added   | Done            | All met; interpretation confirmed by the product owner |
| REL-06 Fixes from the independent review    | Added   | Done            | 11 of 11 met                                           |
| ACC-05 Accuracy gate in CI                  | Phase 1 | **Not started** | —                                                      |
| ENG-02 CI parity                            | Phase 1 | **Not started** | —                                                      |
| ENG-03 README accuracy fixes                | Phase 1 | **Not started** | —                                                      |

FR-103 and REL-06 were added to the phase by the product owner. Acceptance evidence for every delivered item is in [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md).

## 2. Exit criteria ([IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md))

| Exit criterion                         | Result                          | Evidence                                                                                                                                                                                                                                           |
| -------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No silent degraded paths (tested)      | **Met**, with limitations in §8 | Pixel-layer failure, empty side, page shift, taller Before and unlisted Visual changes each produce a warning, with unit and E2E tests. Corpus: `control-shift-down`, `shift-with-edit` and `height-before-taller` warn and are marked incomplete. |
| `edit-button` reports an Unread change | **Met**                         | Corpus run today: "No text differences found. 1 visual change found." (unread); E2E "a change OCR could not read is listed as a Visual change and can be reviewed".                                                                                |
| Accuracy gate runs in CI               | **Not met**                     | ACC-05 not started. CI (`.github/workflows/ci.yml`) runs lint, type checking, unit tests with coverage, build and E2E, but no accuracy check. The harness runs locally only.                                                                       |

## 3. Definition of Done for the delivered items

The project's Definition of Done is the quality-gate list in [CLAUDE.md](../../CLAUDE.md#quality-gates) with the commands in [TEST_STRATEGY.md](../TEST_STRATEGY.md#quality-gates-per-change).

| Gate                                       | REL-01 | FR-103 | REL-02 + REL-03 | REL-06 | Note                                                                                         |
| ------------------------------------------ | ------ | ------ | --------------- | ------ | -------------------------------------------------------------------------------------------- |
| Acceptance criteria first                  | Yes    | Yes    | Yes             | Yes    | Written in BACKLOG.md before code                                                            |
| Tests added, failing first                 | Yes    | Yes    | Yes             | Yes    |                                                                                              |
| All gates pass today                       | Yes    | Yes    | Yes             | **No** | One duplication finding in REL-06 code (§6, D1)                                              |
| Status recorded accurately                 | Yes    | Yes    | **No**          | **No** | Duplication results were recorded with a different command from the documented gate (§6, D2) |
| Documentation updated                      | Yes    | Yes    | Yes             | Yes    | Two stale lines (§6, D3)                                                                     |
| Committed under owner identity, not pushed | Yes    | Yes    | Yes             | Yes    | `6f5d279`, `76dfce5`, `cfc191e`, `0c1b558`                                                   |

## 4. Quality checks run in this review

All commands from the project's own scripts, on a clean build (`out/`, `.next/`, coverage and test results removed first). Cloud Linux container, 2 vCPU, Node 22, headless Chromium.

| Check                | Command                                                                 | Result                                                                            |
| -------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Formatting           | `npx prettier --check .`                                                | Pass                                                                              |
| Type checking        | `npm run typecheck`                                                     | Pass (exit 0)                                                                     |
| Linting              | `npm run lint -- --max-warnings 0`                                      | Pass (exit 0, 0 warnings)                                                         |
| Unit and integration | `npm run test:coverage`                                                 | **249 passed**, 15 files, exit 0                                                  |
| Production build     | `npm run build`                                                         | Pass                                                                              |
| E2E (real OCR)       | `npm run test:e2e`                                                      | **17 passed**, 0 failed, 0 flaky (run twice today: before and during this review) |
| Unused code          | `npm run deadcode` (knip)                                               | Pass, 0 findings                                                                  |
| Duplication          | `npx jscpd@4 --min-tokens 50 app components features lib store workers` | **1 clone**, 6 lines (0.08 %), in `lib/image/pixels.ts` (§6, D1)                  |
| Dependency audit     | `npm audit`                                                             | 0 vulnerabilities                                                                 |
| Privacy              | E2E "privacy" tests                                                     | Pass: no request leaves the page's origin                                         |
| Accuracy             | `npm run accuracy -- --repeat 2`                                        | 34 cases, deterministic across both runs (§5)                                     |
| Matching benchmark   | `npm run bench`, twice                                                  | 9.8× / 10.0× (300 items), 10.2× / 10.3× (800 items); same matches                 |
| First-load size      | Gzipped JS referenced by `index.html`                                   | 214.9 KB (budget 250 KB; Phase 0: 215 KB)                                         |

On the owner's Mac, the commit commands for REL-02 + REL-03 and REL-06 ran `npm run verify` (types, lint, unit tests, build) first and stopped on any failure, so those two commits show it passed there.

Coverage against [TEST_STRATEGY.md](../TEST_STRATEGY.md#coverage-expectations):

| Area                                  | Lines today            | Expectation              | Result                        |
| ------------------------------------- | ---------------------- | ------------------------ | ----------------------------- |
| `lib/core`, `lib/export`, `lib/view`  | 100 %, 100 %, 100 %    | stay ≥ 95 %              | Met                           |
| `store/slices`                        | 90.1 %                 | ≥ 85 %                   | Met                           |
| `lib/image`, `lib/ocr`, `store` hooks | 63.2 %, 42.3 %, 64.4 % | ≥ 80 % (ENG-01, Phase 2) | Not yet; not a Phase 1 target |

## 5. Accuracy against the baselines

| Baseline                             | Cases | Strict recall | Strict precision | Lenient recall | Control false alarms | Fully correct |
| ------------------------------------ | ----- | ------------- | ---------------- | -------------- | -------------------- | ------------- |
| Phase 0 (`accuracy-2026-12-10.json`) | 26    | 63.9 %        | 50.0 %           | 86.1 %         | 1                    | 16            |
| FR-103 (`…-fr103.json`)              | 31    | 68.3 %        | 54.9 %           | 87.8 %         | 1                    | 21            |
| REL-06 (`…-rel06.json`)              | 34    | 68.3 %        | 54.9 %           | 87.8 %         | 1                    | 24            |
| **Today**                            | 34    | **68.3 %**    | **54.9 %**       | **87.8 %**     | **1**                | **24**        |

- Today's run is identical, case by case, to the REL-06 baseline (found, detected, false alarms, reported, Visual kinds and Visual checks), and the two runs agree.
- **On the 26 Phase 0 cases, text accuracy is unchanged** (63.9 % strict recall, 23 of 36 found). The higher overall figure comes from the five FR-103 cases, all found. That is expected: Phase 1 is about honest results; text accuracy is Phase 2.
- Visual checks: 8 passed, 0 failed, 1 known miss (`control-colour-only`, REL-04).
- `edit-button`, `subtle-punctuation` and `subtle-case` said "No text differences found" at Phase 0; each now reports its change as a Visual change.

## 6. Defects found in this review

| ID  | Severity            | Finding                                                                                                                                                                                                                                                                                                                                                                             | Evidence                                                                     | Recommended fix                                                                                                                                                                                                      |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Low                 | REL-06 added a 6-line clone: the per-row set-up (row state, Before source, After row start) repeated in `changedCount` and `diffPixels`. _This review first named the wrong lines (the two candidate-counting callbacks); corrected when fixing it._                                                                                                                                | jscpd (documented settings): `lib/image/pixels.ts` lines 264–270 and 373–379 | **Fixed** on 10 December 2026: one shared row loop (`forEachComparedRow`) and one ranking helper (`rankOffsets`). jscpd: 0 clones. 249 tests unchanged and passing. Alignment search worst case 41–53 ms (unchanged) |
| D2  | Medium (process)    | The REL-02 + REL-03 and REL-06 records say "0 clones", but jscpd was run with different settings (`--min-lines 8`, different folders) from the documented gate. With the documented settings, today's code has 1 clone (D1). The REL-02 + REL-03 claim can't be re-checked, because that code has since changed. This breaks the rule "do not claim unexecuted checks have passed". | IMPLEMENTATION_STATUS.md, REL-02 + REL-03 and REL-06 gate tables             | Correct both records (done in this review, §10). Run gates only with the commands in TEST_STRATEGY.md, ideally through one script (ENG-02)                                                                           |
| D3  | Low                 | Stale statements: IMPLEMENTATION_STATUS.md says REL-06 is uncommitted (committed as `0c1b558`)                                                                                                                                                                                                                                                                                      | Status header                                                                | Corrected in this review                                                                                                                                                                                             |
| D4  | Low (known, ENG-03) | README: "about 209 KB" (measured 214.9 KB); "8.8–9.3× faster" (measured 9.8–10.3×); says `verify` covers everything CI checks (it doesn't run E2E)                                                                                                                                                                                                                                  | README.md lines 103, 107 and 176                                             | ENG-03                                                                                                                                                                                                               |

No test failed, and no gate except duplication reported a problem.

## 7. Performance against the baseline

Compared on the same machine, the Phase 0 code (`7c7e251`) and today's code built side by side and run alternately, twice each:

| Input                         | Phase 0 code          | Today                 | Verdict                             |
| ----------------------------- | --------------------- | --------------------- | ----------------------------------- |
| 1280 × 800 (24 cases), median | 2,843 ms and 2,876 ms | 2,846 ms and 2,864 ms | No change. Budget NFR-06: under 4 s |
| 2560 × 1600 (HiDPI)           | 3,384 ms and 3,908 ms | 2,874 ms and 3,369 ms | No slowdown                         |
| 1280 × 3200 (tall page)       | 8,443 ms and 7,939 ms | 9,434 ms and 9,436 ms | **Inconclusive** (see below)        |

- The tall page was about 1 s slower in both in-corpus runs. Run on its own, alternately, three times each, it varied too much to conclude: 8.5–10.1 s (Phase 0) and 9.0–10.6 s (today).
- The only work Phase 1 added there is in the pixel worker. Measured directly on that page's pixels, it grew from 22–26 ms to 42–60 ms: about 30 ms, far less than 1 s. So there is no confirmed slowdown, but tall pages should be timed with more runs (ENG-08).
- An earlier comparison across sessions suggested +9 % on standard pages. The A/B above shows that was machine drift, not the code.

## 8. Known limitations (accepted or scheduled)

| Limitation                                                                 | Effect                                                                                                                                                                                                                                   | Where it's addressed                        |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Colour changes smaller than the pixel tolerance are invisible              | `control-colour-only`: "Pixels identical" although the text and buttons changed colour. The headline doesn't claim "No differences found." here only because OCR reports a false alarm. On another page this can read as a clean result. | REL-04 (Phase 2); known miss in the harness |
| Only whole-page vertical offsets of up to 3 px are aligned                 | A page moved sideways lists Visual changes; larger moves are flagged as incomplete, not compared                                                                                                                                         | REL-05 (Phase 2)                            |
| Knock-on Visual rows when content moves locally                            | 14 extra rows across 4 corpus cases (accepted by the product owner until REL-05)                                                                                                                                                         | REL-05                                      |
| OCR can't read bordered buttons or very low-contrast text                  | Such edits show as "Unread change" without the words; `render-low-contrast` reports 6 false alarms                                                                                                                                       | ACC-04 (Phase 2)                            |
| Edits reported as Removed + Added instead of Changed                       | 8 of 13 strict misses at Phase 0, unchanged                                                                                                                                                                                              | ACC-01 (Phase 2)                            |
| After alignment, up to 3 edge rows are not compared                        | A change in those rows would be missed                                                                                                                                                                                                   | Documented; REL-05                          |
| A 1–3 px capture offset with no other change reads "No differences found." | The offset is shown only in the pixel figure and the JSON                                                                                                                                                                                | By design (REL-06 AC 1)                     |

## 9. Risks

| Risk                                                                                                                             | Likelihood          | Impact                            | Mitigation                                                           |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------- | -------------------------------------------------------------------- |
| Accuracy regressions slip in during Phase 2, because the harness isn't in CI                                                     | High without ACC-05 | High                              | Finish ACC-05 before Phase 2 starts                                  |
| GitHub CI has never run on Phase 1 code (nothing pushed). A CI-only difference (Linux fonts, a clean `npm ci`) is unverified     | Medium              | Medium                            | Push the branches (needs approval), and watch the first CI run       |
| Four stacked, unmerged branches (Phase 0 and Phase 1); the live site is built from `main`, which has none of the Phase 1 changes | Certain             | Medium                            | Decide a merge order and whether to deploy after approval            |
| Gate results recorded with non-standard commands (D2)                                                                            | Happened once       | Medium                            | One `npm` script that runs every gate exactly as documented (ENG-02) |
| Colour-only changes read as identical pixels                                                                                     | Medium              | High for colour-sensitive reviews | REL-04, early in Phase 2                                             |
| Tall-page timing unclear (§7)                                                                                                    | Low                 | Low                               | More runs under ENG-08                                               |

## 10. Changes made during this review

Documentation only; no code changed.

- This report.
- IMPLEMENTATION_STATUS.md: REL-06 marked committed (`0c1b558`); the duplication results in the REL-02 + REL-03 and REL-06 records corrected (D2); a history entry for this review.

## 11. Not executed

- GitHub Actions CI: nothing is pushed, so no remote CI run exists for Phase 1 code.
- Firefox and WebKit E2E (ENG-04, Phase 5).
- Automated accessibility checks (ENG-07, Phase 5).
- Timing on a typical laptop: all timings are from the 2-vCPU container.

## 12. Decisions (10 December 2026)

The product owner approved all three requests: the delivered items are accepted as increments; finishing D1, ACC-05, ENG-02 and ENG-03 is approved; pushing the stacked branches to GitHub is approved (no deployment, no merge into `main`).

**Update, 11 December 2026:** REL-07, the item the implementation audit added to close the phase, is done: content swapped between rows is now reported ([status](../IMPLEMENTATION_STATUS.md#rel-07-reordered-content)). Every Phase 1 item is done, every exit criterion is met, and the audit's release-blocking finding is fixed. **Phase 1 is ready for approval.**

**Signed off, 12 December 2026.** The product owner approved Phase 1 as complete and asked for Phase 2 to start. Merged into `main` by then: REL-07 and UX-01 (PR #6, `defa8e1`) and UX-02 (PR #7, `d7c2357`).

**Update, 10 December 2026 (evening):** the branches were pushed and merged into `main` (pull requests #5 and #3) and deployed. GitHub CI, including the new accuracy gate, ran green on the feature branch, all pull requests and `main`, so every exit criterion is met. The later [implementation audit](../IMPLEMENTATION_AUDIT.md) re-ran every check on `main` (all pass) but found one new high-severity defect against the phase goal: content swapped between rows is hidden (A1). It proposes REL-07 to close the phase before approval.

Progress the same day: D1 fixed; ACC-05, ENG-02 and ENG-03 implemented and passing locally ([status](../IMPLEMENTATION_STATUS.md#acc-05-eng-02-eng-03-ci-gates-and-readme)). Remaining before the phase can be approved: the first CI run on GitHub after the push.

## 13. Recommendation

**Not ready for phase approval.** The work delivered so far (REL-01, FR-103, REL-02, REL-03, REL-06) meets its acceptance criteria and passes every gate except one small duplication finding. It can be accepted as delivered increments. But the phase's own exit criterion "accuracy gate runs in CI" is unmet, and two more roadmap items are open.

To close Phase 1:

1. Fix D1 (shared counting helper; existing tests unchanged).
2. ACC-05: accuracy job in CI, failing on any drop below the committed baseline, with thresholds in one file.
3. ENG-02: `prettier --check` and knip in CI; one script that runs every documented gate; README describes what `verify` and CI each run.
4. ENG-03: correct the README figures (D4).
5. Push the branches (needs approval) so CI runs on Phase 1 code, then repeat this review's checks and confirm the CI run.

Decisions for the product owner:

- Accept REL-01, FR-103, REL-02, REL-03 and REL-06 as delivered increments, or hold them until the phase closes.
- Approve finishing the three open items, starting with ACC-05.
- Approve pushing the four stacked branches to GitHub (`phase-0/baseline` → `feature/REL-01-degraded-results` → `feature/FR-103-strict-numbers` → `feature/REL-02-03-visual-changes`) and choose when to merge them into `main`, so CI can run. No deployment is proposed.
