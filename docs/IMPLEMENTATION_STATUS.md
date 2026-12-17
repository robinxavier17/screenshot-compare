# Implementation status

Read this first at the start of every session (project instructions, "Session continuity").

|                |                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Active phase   | **Phase 2, Accuracy: in progress** (started 12 December 2026)                                                                                    |
| Active feature | V2 Phase 1: V2-01 and V2-04 done; next V2-05                                                                                                     |
| Last updated   | 15 December 2026                                                                                                                                 |
| Branch         | `main` at `4244159` (audit merged, PR #9); V2-01 on `fix/V2-01-too-many-incomplete` (`9f00ad9`, not merged); V2-04 for `fix/V2-04-unicode-marks` |
| Phase 0        | Complete and signed off on 10 December 2026: [phase report](phase-reports/PHASE_0.md)                                                            |
| Phase 1        | Complete and signed off on 12 December 2026: [phase report](phase-reports/PHASE_1.md)                                                            |

## V2 programme, Phase 1

### V2-04: Combining marks and Unicode equivalence

Acceptance criteria: [BACKLOG.md](BACKLOG.md#v2-04). Finding: [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) §3 and H10.

- `lib/core/text.ts`: `normalize` puts text in NFC first, folds case with `toLowerCase()` (locale-independent) and keeps combining marks (`\p{M}`) with "Ignore punctuation".
- `lib/core/numeric.ts`: the strict number check folds case the same way.
- `lib/ocr/extract.ts`: the noise filter counts marks as part of a word, so "में" (share 0.33 before, 1.0 now) is kept.
- The list's search box still lower-cases with the browser's locale: it matches what the user types and does not affect comparison results.
- Tests written first: 7 of 9 failed before the change (`tests/unit/unicode.test.ts`: Devanagari, Malayalam, decomposed Latin, a simulated Turkish locale, a vowel-sign change reported as Changed, the OCR filter).
- No non-English benchmark case: the benchmark has only the bundled English model (ACC-06).

| Check                        | Result                                                   |
| ---------------------------- | -------------------------------------------------------- |
| Unit tests                   | 321 passed                                               |
| `npm run verify`             | Passed (0 clones)                                        |
| E2E                          | 18 passed                                                |
| Accuracy, `--repeat 2`, gate | Every case identical to the ACC-08 baseline; gate passed |

### V2-01: Comparisons too large to run are never exported as complete

Acceptance criteria: [BACKLOG.md](BACKLOG.md#v2-01). Finding: [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) §3.

- `lib/core/types.ts`, `lib/core/completeness.ts`: `textCompared` in the completeness record and its note; `store/derive.ts` sets it from `result.tooMany`; `lib/export/index.ts`: the HTML report says "The text was not compared." instead of "No differences found."
- Tests written first: 6 failed before the change. New `tests/unit/too-many.test.ts` runs a comparison of 1,001 × 1,001 items through `resultCompleteness` to the JSON, HTML and Markdown exports. Three full-record expectations gained the new field (additive).

| Check                        | Result                                                   |
| ---------------------------- | -------------------------------------------------------- |
| Unit tests                   | 312 passed                                               |
| `npm run verify`             | Passed (0 clones, coverage 84.2 % lines)                 |
| E2E                          | 18 passed                                                |
| Accuracy, `--repeat 2`, gate | Every case identical to the ACC-08 baseline; gate passed |

## Phase 2

### ACC-08: Text that wraps differently

Requested by the product owner on 15 December 2026, after a real comparison of a narrow card against a full-width page matched only 7 of 208 rows. Acceptance criteria: [BACKLOG.md](BACKLOG.md#acc-08). Decision: [ADR-0010](adr/0010-text-that-reflows-is-matched-as-a-word-flow.md). The product owner's screenshots were not used for development or tests; all test text is invented.

- New: `lib/core/align.ts` (word alignment: prefix/suffix, patience anchors, DP), `lib/core/flow.ts` (reflow recovery), `lib/core/layout.ts` (aligned / reflowed / unknown), `lib/core/place.ts` (geometry shared with REL-07 and ACC-01).
- Pipeline: match → layout → reflow recovery → (aligned layouts only) REL-07 reorders and ACC-01 pairing → strict numbers → pixel-verify. Strategy flag `readFlow` (off for Exact whole lines).
- Completeness gains `layoutsDiffer`; on different layouts no Visual rows are listed and the status line says so (JSON export field added; existing fields unchanged).
- Corpus: `control-reflow`, `reflow-edits`, `reflow-moved` (38 cases). The 35 existing fixtures are byte-identical to `main`.

| Check                        | Result                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests                   | 307 passed: 12 flow, 5 alignment, layout guard, completeness and Visual tests written first                                                                         |
| `npm run verify`             | Passed: format, lint, types, dead code, 0 clones, coverage 84.2 % lines, build                                                                                      |
| E2E                          | 18 passed, including a new test that loads a reflowed pair                                                                                                          |
| Accuracy, `--repeat 2`, gate | 38 cases, deterministic; strict recall and precision 87.0 % / 87.0 %; lenient 89.1 % / 89.1 %; the 35 existing cases unchanged; control false alarms 1; gate passed |
| Performance                  | 3,000-word reflowed page with 3 % edits: 34 ms, every edit found; harness median 2,845 ms                                                                           |

### ACC-01: Position-aware matching

Started 12 December 2026, done 15 December 2026. Acceptance criteria: [BACKLOG.md](BACKLOG.md#acc-01). Decision: [ADR-0009](adr/0009-edits-in-place-matched-by-position.md).

- `lib/core/position.ts`: leftover Removed and Added text in the same place (same line, overlapping columns, shift of the nearest matched rows) is one Changed row, "Matched by position". Strategy flag `pairByPosition`.
- 35 cases: strict recall 69.8 % → 86.0 %, precision 56.6 % → 86.0 %, false alarms 23 → 6. Lenient scoring now also credits a Changed row over part of a label (`benchmarks/accuracy/score.mjs`, tested).
- Built-in example: "Postal address" → "Phone number" (a field replaced in the same place) is now one Changed row; the example's After image lost the header name "Alex M." (only those pixels changed; `scripts/generate-samples.py` updated) so it still shows a Removed row. Two E2E tests updated.
- Worst case measured directly: 600 × 600 leftovers paired in 28 ms.

## Any time

### UX-02: Colour-only highlights

Requested by the product owner on 11 December 2026. Acceptance criteria: [BACKLOG.md](BACKLOG.md#ux-02).

- `lib/view/highlight.ts` (new): `highlightFill(selected, hovered)`, the one fill rule for every highlight; the underline (`markShadow`) is removed from `features/compare/viewer/Layers.tsx`.
- `app/globals.css`: Added is yellow (`--added`, `--hl-added`), Changed is blue (`--changed`, `--hl-changed`); `lib/export/index.ts` HTML report colours match.
- Contrast of status text: 5.9–6.5:1 on white, 8.1–11.8:1 on the dark panel (WCAG AA needs 4.5:1).
- Tests: 5 new unit tests in `tests/unit/highlight.test.ts`, written first (they failed because the module did not exist).
- Checked by screenshots of the example comparison, Before and After viewers, light and dark mode.

### UX-01: Readable highlight for matching text

Requested by the product owner on 11 December 2026. Acceptance criteria: [BACKLOG.md](BACKLOG.md#ux-01).

- `lib/view/overlay.ts`: each highlight box gets `match` — `"exact"` when a Same row's text is identical on both sides, `"equivalent"` when it is Same only through the ignore options or identical pixels, none for differences.
- `features/compare/viewer/Layers.tsx` and `app/globals.css`: matching text uses a fill that extends 2 px past the OCR box and no underline; exact matches use the new light green tokens `--hl-match` / `--match`; equivalent matches keep the grey `--hl-same`. Hover and selection deepen the fill; no ring is drawn.
- Tests: 4 new unit tests in `tests/unit/view.test.ts` (written first; 3 failed before the change, all pass after).
- Checked by screenshots of the example comparison with the Same filter on: light mode, dark mode, and a selected match ("Dashboard", `aria-pressed=true`, deeper fill, no ring).
- The accuracy harness was not re-run: the change is in presentation only (`lib/view`, the viewer and CSS) and does not touch comparison results.

## Phase 1

### REL-07: Reordered content

Status: **Done**, 11 December 2026. The last Phase 1 item, approved by the product owner after the [implementation audit](IMPLEMENTATION_AUDIT.md) found that two prices swapped between table rows gave "No text differences found." with nothing listed (finding A1). Design: [ADR-0008](adr/0008-reordered-content-matched-by-position.md). Eight acceptance criteria were refined in [BACKLOG.md](BACKLOG.md#rel-07) before the code. Tests came first and failed: 4 of the 8 pipeline tests (the 4 block-move guards passed already), the classifier test, and the new corpus case (0 of 2 found).

What changed:

- `lib/core/reposition.ts` (new, pure): `repositionReordered`. Two matched pairs in the same column whose vertical order is reversed are reordered. Each reordered Before item is re-paired with what now sits at its old position (another reordered item, or an Added one), as Same or Changed by its text. Reordered items with nothing at their old position keep their match and are marked `reordered`. Cost: 3 ms for 200 pairs, 5 ms for 600, 20 ms for 1,200.
- `lib/core/pipeline.ts`: runs it between matching and the number check; match type "Matched by position". `lib/core/types.ts`: `Row.repositioned`, `Row.reordered`.
- `lib/core/visual.ts`: a reordered row no longer explains the pixels under it.
- `lib/export/index.ts`: Markdown adds "(matched by position)" to the status cell; JSON, CSV and HTML show the match type.
- Corpus: new case `struct-swapped-values` (35 cases). New baseline `docs/baselines/accuracy-2026-12-11-rel07.json`; `thresholds.json` raised to it (35 cases, 69.8 %, 56.6 %, 1).

Acceptance criteria (all met):

| AC                                     | Evidence                                                                                                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Order inversion                     | `reposition.test.ts`: swaps, a list and a rotation detected; different columns never compared                                                                                                                                                   |
| 2. Re-paired by position               | `reposition.test.ts`: rotation of three; an item with nothing at its old position keeps its match, marked `reordered`                                                                                                                           |
| 3. Reordered rows don't explain pixels | `visual.test.ts` "lists the pixel change of a reordered Same row"                                                                                                                                                                               |
| 4. Swapped prices                      | Unit: two Changed rows at rows 1 and 2, "Number changed", "Matched by position". Corpus: "2 differences found.", 2 of 2. The audit's own rendered table, re-run in the production build: "2 differences found." with both changes at their rows |
| 5. Single-column reorder               | `reposition.test.ts`                                                                                                                                                                                                                            |
| 6. Block moves untouched               | Unit: removed row, inserted row, 40 px shift, identical values. Corpus: all 34 existing cases identical to the REL-06 baseline (two runs)                                                                                                       |
| 7. Corpus                              | `struct-swapped-values` found strictly; gate passed                                                                                                                                                                                             |
| 8. Exports                             | `export.test.ts` "rows matched by position in exports"                                                                                                                                                                                          |

Quality gates (run 11 December 2026):

| Gate                                                                                                                    | Result                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run verify` from a clean state (format, lint with 0 warnings, types, knip, jscpd, unit tests with coverage, build) | Pass. **269 tests** (was 259: 10 new). 0 clones. All files 81.2 % lines                                                                                                                                            |
| E2E                                                                                                                     | **17 passed**                                                                                                                                                                                                      |
| Accuracy, `--repeat 2`, gate                                                                                            | 35 cases, deterministic, strict recall 69.8 % (was 68.3 %), precision 56.6 % (was 54.9 %), lenient 88.4 % / 86.8 %, control false alarms 1, 25 fully correct; gate passed                                          |
| Performance                                                                                                             | A/B on the same machine, previous build against REL-07, twice each: harness median 3,347 and 3,367 ms against 3,346 and 3,346 ms (no change). Today's machine is slower than yesterday's (2.85 s), for both builds |

Deliberate changes to existing tests: none. The new tests were added; `thresholds.json` moved to the new baseline (its consistency test passes).

Known limitations:

- Identical values swapping places stay invisible: correct, as the page looks the same.
- A removal among identical repeated rows is still reported at the wrong row (audit A3; ACC-01).
- A reorder is reported per position ("A → B", "B → A"), not as "A moved down". A "Moved" view could come with VIS-01 (ADR-0008).

### ACC-05, ENG-02, ENG-03: CI gates and README

Status: **implemented and passing locally, 10 December 2026. ACC-05 and ENG-02 await their first CI run** (their acceptance criteria require one; nothing has been pushed yet). ENG-03 is done. Approved by the product owner after the [Phase 1 review](phase-reports/PHASE_1.md). Refined acceptance criteria were written in [BACKLOG.md](BACKLOG.md#acc-05) before the code; the gate's tests were written first and failed (module missing).

What changed:

- `benchmarks/accuracy/thresholds.json` (new): the one thresholds file, taken from `accuracy-2026-12-10-rel06.json`: at least 34 cases, strict recall ≥ 68.3 %, strict precision ≥ 54.9 %, control false alarms ≤ 1, no failed Visual check (known misses allowed), identical repeated runs.
- `benchmarks/accuracy/gate-check.mjs` (new, pure) and `gate.mjs` (new, CLI): `npm run accuracy:gate` prints each metric against its threshold and exits 1 on any breach or a missing results file.
- `package.json`: every gate is a script with pinned tools (`format:check`, `lint` with no warnings allowed, `deadcode` = knip 6.55.0, `duplication` = jscpd 4.3.0 failing on any clone, `accuracy:gate`); `verify` = format, lint, types, unused code, duplication, unit tests with coverage, build.
- `.github/workflows/ci.yml`: `checks` runs the same scripts as `verify` (without the build); new `accuracy` job (build, corpus twice, gate, results uploaded as an artifact whether or not the gate passes); runs on pushes to `main`, `feature/**` and `phase-*/**` and on pull requests. `deploy.yml` unchanged: `main` only.
- README (ENG-03): measured figures with their machine, current test counts and E2E list, a new Accuracy section, the exact contents of `verify` and each CI job, updated limitations. TEST_STRATEGY.md: the gate table now uses the scripts and shows what `verify` and each CI job run.

Acceptance criteria:

| Item   | AC                                      | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACC-05 | 1. One thresholds file                  | `thresholds.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ACC-05 | 2. Gate, pure decision, unit-tested     | `accuracy-gate.test.ts`: passes at baseline; each of strict recall, strict precision, control false alarms and case count, made worse alone, fails with one named failure; a failed Visual check fails and names the case; a known miss passes; non-deterministic or single runs fail; better results pass. Locally: the gate **failed** on a stale one-case result (cases 1 < 34; repeat 1) and **passed** on today's full run (34 cases, 68.3 %, 54.9 %, 1, 0 failed, deterministic) |
| ACC-05 | 3. Thresholds only with a baseline      | `accuracy-gate.test.ts` "match the baseline they name"                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ACC-05 | 4. CI job                               | `ci.yml` job `accuracy`; YAML parsed and checked (jobs `checks`, `e2e`, `accuracy`)                                                                                                                                                                                                                                                                                                                                                                                                    |
| ACC-05 | 5. Passes locally and in CI             | Locally: passed. **CI: pending** (first push)                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ENG-02 | 1. One script per gate, pinned          | `package.json`; `duplication` proven to exit 1 on a single clone and 0 without (scratch folder)                                                                                                                                                                                                                                                                                                                                                                                        |
| ENG-02 | 2. `verify` = CI `checks` + build       | `npm run verify` from a clean state: exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ENG-02 | 3. CI runs the same, on work branches   | `ci.yml`. **CI: pending** (first push)                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ENG-02 | 4. README and TEST_STRATEGY describe it | README "Getting started" and "Testing"; TEST_STRATEGY "Quality gates per change"                                                                                                                                                                                                                                                                                                                                                                                                       |
| ENG-03 | 1–5. README facts                       | 214.9 KB measured; bench 9.8–10.3× (two runs); 259 unit and 17 E2E tests; CI sentence; Accuracy section; limitations                                                                                                                                                                                                                                                                                                                                                                   |

Quality gates (run 10 December 2026, after D1 and these changes):

| Gate                                                                                                              | Result                                                                                  |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run verify` (format, lint with 0 warnings, types, knip, jscpd, unit tests with coverage, build), clean state | Pass. **259 tests** (was 249: 10 new). jscpd 0 clones. Coverage: all files 80.3 % lines |
| E2E                                                                                                               | **17 passed**                                                                           |
| Accuracy, `--repeat 2`, then `accuracy:gate`                                                                      | Identical to the REL-06 baseline in every case; deterministic; gate passed              |
| Performance                                                                                                       | Alignment search after D1: 41–53 ms worst case (unchanged); harness median 2,848 ms     |
| Security and privacy                                                                                              | No app code change apart from D1; privacy E2E passes                                    |

Known limitations:

- The first CI run may read some text differently from the measuring container (different CPU, possibly a different WebAssembly variant). If the gate fails there, the difference will be investigated and reported before any threshold changes.
- `deadcode` and `duplication` download their pinned tools with `npx` at run time, so they need network access (as before).

### REL-06: Fixes from the independent review

Status: **Done**, 10 December 2026. The product owner asked for an independent review of REL-01, FR-103 and REL-02 + REL-03, then a fix plan, then the fixes. The review is saved in [reviews/2026-12-10-REL-02-03-review.md](reviews/2026-12-10-REL-02-03-review.md); the plan and its eleven acceptance criteria were written in [BACKLOG.md](BACKLOG.md#rel-06) before any code. The tests came next and failed first: 4 test files could not load the missing modules and 6 assertions failed. The 3 new corpus cases failed on the old build (`control-nudge-1` and `control-nudge-2`: 23 false Visual changes each; `height-before-taller`: 4 false Visual changes and no warning).

What changed:

- `lib/core/grid.ts` (new, pure): the change grid (changed pixels and tight bounds per 8 px cell), `markBox`, and `gridRegions`, which grows regions from the cells that are left. The worker sends the grid instead of finished regions.
- `lib/core/visual.ts`: `classifyChanges` replaces `classifyRegions`. Text rows claim the cells they explain first, then regions are grown from the rest (M3). Before boxes are compared at the layer's alignment offset, and the page-shift check uses what remains after it (H1). At most 200 Visual rows, the largest; the rest are counted (L2).
- `lib/image/pixels.ts`:
  - `layerGeometry` draws both screenshots at one exact scale and reports a cropped Before strip (M1, H2).
  - `alignmentOffset` and `comparePixels` try offsets of up to ±3 After px. On a downscaled layer the offset is fractional, so the best candidate is picked with interpolated rows, then Before is redrawn at that exact offset by the canvas and the offset is kept only if that at least halves the changed pixels (H1). `diffPixels` diffs at the offset, skipping edge rows with no counterpart.
- `lib/image/canvas.ts`: `readPixels` can draw at a vertical offset. The worker and its fallback pass the redraw; bitmaps are now closed in a `finally`.
- `lib/core/completeness.ts`: `uncomparedBefore` and `visualNotListed`, with their notes (H2, L2).
- `lib/core/pipeline.ts`: `ComparisonResult` gains `visualNotListed` and `pixelLayer` (share changed, offset in After px, uncompared Before px). Pixel verification clears `numberChanged` (L1).
- `store/derive.ts`: `applyPixelLayer` (pure; formerly inside the `useResult` hook) and `resultCompleteness`. The headline says "No differences found." only for a complete result with a pixel share of exactly 0 (M2). Search matches a Visual row's label and kind (L3). `formatPixelChange` adds "(aligned by N px)".
- UI and exports: the pixel figure shows the alignment; JSON `summary.pixelOffset` (After px; null without a pixel layer).
- Accuracy harness: `knownVisualMiss` and `expectStatus`; `control-colour-only` now expects a same-text Visual change and is reported as a known miss until REL-04 (M4). New cases `control-nudge-1`, `control-nudge-2` and `height-before-taller` (34 in all); `--render --only <id>` renders one case.
- Found while implementing: `tsc` also type-checked the copy of the image worker inside the `out/` build folder, so after a source change `npm run verify` failed until the next build. `tsconfig.json` now excludes `out`.

Review probes, re-run on the fixed production build (each pair fed through the app, results read from its JSON export):

| Probe                                                                   | Before REL-06                                                | After REL-06                                                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Page moved 1 px / 2 px (1280 wide)                                      | 23 false Visual changes each                                 | "No differences found.", "Pixels identical (aligned by 1 px / 2 px)"                                                    |
| Page moved 1, 2, 3 px down and 2 px up (2560 wide, layer at 0.47 scale) | not measured                                                 | "No differences found." in all four, aligned by 1, 2, 3 and −2 px                                                       |
| Before 150 px taller, block in the extra strip (1000 wide)              | "No differences found." and "Pixels identical"               | Warning: "The Before screenshot is 150 px taller than After, so its bottom 150 px were not checked for visual changes." |
| Before 150 px taller (1280 wide, rounding case)                         | 4 false Visual changes                                       | 0 Visual changes, same warning                                                                                          |
| 1×1 and 2×2 px change (2560 wide)                                       | "No differences found." next to "<0.1% of pixels changed"    | "No text differences found."                                                                                            |
| Icon 6 px from a changed price; card background around it               | Not listed                                                   | Listed (unit tests)                                                                                                     |
| 16,700-region noise pattern (pure functions, 1,000 text rows)           | 16,700 Visual rows; classification 142 ms on the main thread | 200 rows and "16500 more visual changes were not listed."; classification 23 ms                                         |

Acceptance criteria (all met):

| AC                                  | Evidence                                                                                                                                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Small offsets                    | `pixels.test.ts` "alignment" (6 tests); `visual.test.ts` offset tests; corpus `control-nudge-1` and `-2`: no text differences, no Visual rows; probes above; JSON `summary.pixelOffset`; `export.test.ts` |
| 2. Taller Before                    | `layerGeometry` tests; `completeness.test.ts`; `derive.test.ts`; corpus `height-before-taller` (status note matched); E2E "a taller Before is flagged…"                                                   |
| 3. Exact scale                      | `layerGeometry` test (890.625, not rounded); `height-before-taller`: 0 Visual rows                                                                                                                        |
| 4. No false all-clear               | `derive.test.ts` "never says No differences while any pixel changed"; probes dot1, dot2                                                                                                                   |
| 5. Text explains only its own cells | `visual.test.ts` icon and card tests; `grid.test.ts` merge distance (15 px merge, two cells apart don't); REL-02 + REL-03 AC 1 corrected                                                                  |
| 6. Honest controls                  | Harness: `control-colour-only` reported as "known miss" (REL-04); controls without `expectVisual` must have 0 Visual rows                                                                                 |
| 7. Pixel-identical rows             | `pipeline.test.ts` "clears Number changed…"                                                                                                                                                               |
| 8. Bounded list                     | `visual.test.ts` cap test (250 regions → 200 largest, 50 counted); `completeness.test.ts` note                                                                                                            |
| 9. Search                           | `derive.test.ts` "finds Visual changes by their label and kind"                                                                                                                                           |
| 10. Test gaps                       | `applyPixelLayer` unit-tested (scales, offset in After px, uncompared strip in Before px); E2E asserts the example's 2 same-text Visual changes                                                           |
| 11. No regression                   | Text metrics identical to the FR-103 baseline in all 31 existing cases; deterministic across 2 runs; performance below                                                                                    |

Deliberate changes to existing tests (all others unchanged):

- The 6 region tests moved from `pixels.test.ts` to `grid.test.ts`, because regions are now grown from the grid. Their expectations are unchanged.
- `visual.test.ts`: the tests call `classifyChanges` with a grid instead of `classifyRegions` with regions; two exact results gain `notListed: 0`; the result fixture gains `visualNotListed` and `pixelLayer`.
- `derive.test.ts` "says No differences only when the pixel layer finished and found nothing" now supplies a pixel share of 0 (AC 4). Fixtures gain the new fields.
- Exact completeness objects in `completeness.test.ts`, `export.test.ts` and the E2E "a failed pixel comparison…" gain `uncomparedBefore: null` and `visualNotListed: 0`. The session test's mocked layer gains `grid`, `offset` and `croppedBefore`.

Quality gates (run 10 December 2026; none assumed):

| Gate                                            | Result                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type checking, linting (0 warnings), formatting | Pass                                                                                                                                                                                                                                                 |
| Unit and integration                            | **249 passed** (was 219: 30 new)                                                                                                                                                                                                                     |
| Coverage                                        | `lib/core` 100 % lines; all files 80.24 % lines (was 78.15 %)                                                                                                                                                                                        |
| E2E (real OCR)                                  | **17 passed** (15 existing, one with the change listed above, plus 2 new)                                                                                                                                                                            |
| Production build                                | Pass                                                                                                                                                                                                                                                 |
| Unused code (knip), duplication (jscpd)         | knip: 0 findings. jscpd: recorded as "0 clones", but run with non-standard settings; with the documented settings the REL-06 code has 1 clone (6 lines, `lib/image/pixels.ts`). Corrected in the [Phase 1 review](phase-reports/PHASE_1.md) (D1, D2) |
| Accuracy (34 cases, 2 runs, deterministic)      | Text metrics unchanged: strict recall 68.3 %, precision 54.9 %, control false alarms 1. Visual checks 8 passed, 0 failed, 1 known miss. Baseline `docs/baselines/accuracy-2026-12-10-rel06.json`                                                     |
| Performance                                     | A/B on the same machine, alignment on against off, twice each: harness median 2,876 and 2,869 ms against 2,855 and 2,860 ms (within noise). Offset search on a 1,200 × 8,000 layer, worst case: 45–56 ms (in the worker)                             |
| Security and privacy                            | No new network use or storage; privacy E2E passes                                                                                                                                                                                                    |

Known limitations:

- Only vertical offsets are aligned. A page moved 3 px sideways still lists 2 unread Visual changes (probe). REL-05 covers larger and horizontal moves.
- After alignment, the up to 3 edge rows that have no counterpart are not compared.
- When a page moved by 1–3 px and nothing else changed, the result is "No differences found." The pixel figure says "aligned by N px" and the JSON records the offset.
- Knock-on Visual rows (accepted until REL-05): 2 cases gained one each, because merging no longer hides a moved element next to moved text (`struct-removed-row` 4 → 5, `struct-added-row` 3 → 4).

### REL-02 + REL-03: Visual changes

Status: **Done**, 10 December 2026. Delivered together because they share one design. The design, nine acceptance criteria and eleven edge cases were written before the code ([BACKLOG.md](BACKLOG.md#rel-02--rel-03-acceptance-criteria-refined-10-december-2026-before-implementation)). The unit tests were written next and failed first.

Measured before the change: `edit-button`, `subtle-punctuation` and `subtle-case` all said "No text differences found" while the pixel layer showed a change.

What changed:

- `lib/image/pixels.ts`: `changedRegions` groups changed pixels into connected regions (8 px cells, 8-neighbour, specks under 4 px dropped). It runs where the pixel layer runs (worker or fallback); `PixelChangeLayer` carries `regions`.
- `lib/core/visual.ts` (new, pure): `classifyRegions` decides which regions a text row explains and labels the rest `unread` or `same-text`; it detects a whole-page vertical shift and then lists nothing.
- `lib/core/pipeline.ts`: `withVisualChanges` merges Visual rows into a result (pure, idempotent); new status `visual` sorted after Added and before Same; `VISUAL_KIND_LABEL` and `VISUAL_DESCRIPTION`; `ComparisonResult.layoutShift`.
- `lib/core/completeness.ts`: `layoutShift` in the record, with the note "Content moved by about N px, so visual changes outside text were not checked."
- `store/selectors.ts`: `useResult` adds Visual rows once the pixel layer for the current inputs is ready; `useCompleteness` passes the shift. `store/derive.ts`: `counts.visual`, `textDifferences`, and the new headline. Review filters include Visual.
- UI: a "Visual" status chip and colour (`--visual`, `--hl-visual`); Visual cards show a description instead of Before and After text and keep Expected and Bug.
- Exports: JSON `status: "visual"` and `visual: { kind }` (null on text rows), `completeness.layoutShift`; CSV and Markdown show the kind; the HTML report describes the change.
- Accuracy harness: re-exports until the pixel layer has finished, scores Visual rows separately, and checks `expectVisual` (new in `cases.mjs` for 3 cases) and "no Visual rows" on controls.

Acceptance criteria (all met):

| AC                          | Evidence                                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Region detection         | `pixels.test.ts`: 6 new `changedRegions` tests (single glyph, close glyphs merged, far apart split, specks, ignore areas, empty layer)                                                     |
| 2. Classification           | `visual.test.ts`: explained by Changed, Removed, Added and moved Same rows; `unread` and `same-text`; different widths through the layer scale; position-based ids                         |
| 3. Shifted pages            | `visual.test.ts` and `completeness.test.ts`; E2E "a page that moved down is flagged…"; accuracy: `control-shift-down` 40 px and `shift-with-edit` 60 px reported, no Visual rows           |
| 4. Review like text changes | `derive.test.ts` (filters, summary); E2E: Visual chip count 1, "Unread change" card marked Bug, `review: "bug"` in JSON                                                                    |
| 5. Headline                 | `derive.test.ts`: both kinds, only visual, "No differences found." versus a pending layer, shift warning; E2E exact text "No text differences found. 1 visual change found."               |
| 6. Text metrics unchanged   | `derive.test.ts` summary; accuracy text metrics identical to the FR-103 baseline in all 31 cases                                                                                           |
| 7. Exports                  | `export.test.ts` "Visual changes in exports" (JSON, CSV, Markdown, HTML); E2E JSON `visual.kind` and `completeness.layoutShift`                                                            |
| 8. Corpus                   | `edit-button` 1 unread; `subtle-punctuation` 1 same-text; `subtle-case` same-text (plus 2 knock-on unread, see limitations); 3 controls 0 Visual rows. Text recall and precision unchanged |
| 9. No regression            | Every existing test passes. Deliberate test changes, each listed below                                                                                                                     |

Deliberate changes to existing tests (all others unchanged, checked by diffing against `76dfce5`):

- Unit `derive.test.ts` "summarize": the exact summary object gains `counts.visual: 0` and `textDifferences: 3`. Fixtures gain the new typed fields (`visual: true` in the "all" filter, `regions: []` on a pixel layer, `layoutShift: null`); `session.test.ts`, `completeness.test.ts` and `export.test.ts` gain those fields too (additions only).
- E2E (headline wording, AC 5): five waits for `/differences? found/` now also accept "changes found" (3 in `compare.spec.ts`, 2 in `privacy.spec.ts`).
- E2E: `openExample` also waits for the pixel figure, because Visual rows arrive with the pixel layer.
- E2E "keyboard review…": counted differences from rendered cards. The list is virtualised, and the example now has 16 differences (11 text, 5 visual), more than fit, so the test reads the app's own total and checks the "To review" count instead.
- E2E "a failed pixel comparison…": the exact `completeness` object gains `layoutShift: null`, and a new assertion checks that no Visual rows are listed without a pixel layer (edge case "pending or failed").

The bundled example now shows 5 Visual changes, all real when checked against the screenshots: the "Save changes" button and the "Popular" badge changed colour (same-text), and three are the border of the new banner (unread).

Quality gates (run 10 December 2026; none assumed):

| Gate                                            | Result                                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type checking, linting (0 warnings), formatting | Pass                                                                                                                                                                                                                                                                   |
| Unit and integration                            | **219 passed** (was 189: 30 new)                                                                                                                                                                                                                                       |
| Coverage                                        | `lib/core` 100 % lines (99.19 % statements); all files 78.15 % lines (was 76.2 %)                                                                                                                                                                                      |
| E2E (real OCR)                                  | **15 passed** (13 existing, with the changes listed above, plus 2 new)                                                                                                                                                                                                 |
| Production build                                | Pass                                                                                                                                                                                                                                                                   |
| Unused code (knip), duplication (jscpd)         | knip: 0 findings. jscpd: recorded as "0 clones", but run with non-standard settings; not re-checkable, as the code has since changed. Corrected in the [Phase 1 review](phase-reports/PHASE_1.md) (D2)                                                                 |
| Accuracy (31 cases, 2 runs, deterministic)      | Text metrics identical to the FR-103 baseline in every case: strict recall 68.3 %, precision 54.9 %, 21 fully correct cases, control false alarms 1. Visual checks 6 of 6 passed. 16 Visual rows in total. Baseline `docs/baselines/accuracy-2026-12-10-rel02-03.json` |
| Performance                                     | Harness median 2,840 ms against 2,856 ms for FR-103 (separate runs; within noise). Worst case measured directly: `changedRegions` 26.5 ms on a 1,200 × 8,000 layer with 400 regions (in the worker); `classifyRegions` 2.6 ms for 500 rows                             |
| Security and privacy                            | No new network use or storage; privacy E2E passes                                                                                                                                                                                                                      |

Known limitations:

- **Knock-on Visual rows.** Without per-band alignment, elements that move with a local shift are listed as unread changes: 12 rows in 4 cases (`struct-removed-row` 4, `struct-added-row` 3, `render-button-on-dark` 3, `subtle-case` 2). They are real pixel changes caused by a reported change, but they add review work. Recorded as evidence for REL-05.
- An unread change says where pixels changed, not what the words were (OCR still can't read the bordered button; ACC-04).
- Small colour changes under the per-channel tolerance of 40 are still invisible (`control-colour-only`; REL-04).
- Visual rows appear only once the pixel layer finishes, so the headline can change shortly after the text result first appears.

### FR-103: Strict numeric and punctuation validation

Status: **Done**, 10 December 2026. Requested by the product owner. Requirement, nine acceptance criteria and an edge-case table were written before the code ([BACKLOG.md](BACKLOG.md#fr-103)). The tests were written next and failed first (a missing module, a missing option, and 22 assertion failures). One more edge case found while designing (sentence punctuation next to a number) was added to the criteria and tests before implementation.

Measured before the change: with default options, 14 of 23 realistic numeric edits were reported as Same through `compareText`. With real OCR, 0 of 5 new corpus cases were found, and every one said "No text differences found".

What changed:

- `lib/core/numeric.ts` (new, runtime-neutral): `numericSignature` and `numbersDiffer`.
- `lib/core/pipeline.ts`: `checkNumbers` runs after matching and before pixel verification. A new option, `strictNumbers`, is on by default. `Row.numberChanged` is new.
- UI: a "Strict numbers" setting (disabled while "Ignore numbers" is on) and a "Number changed" tag on change cards.
- JSON export: `numberChanged` per change (an added field only).
- Accuracy corpus: 5 `strict-*` cases (31 in total) and a new baseline file.

Acceptance criteria (all met):

| AC                                                                                | Evidence                                                                                            |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1. Every evidence edit is reported, with `numberChanged`                          | Integration: 14 `it.each` cases in `pipeline.test.ts`; real OCR: 5 of 5 `strict-*` cases found      |
| 2. Representation, not value (`1.50`→`1.5`)                                       | `numeric.test.ts` "trailing zero"                                                                   |
| 3. Case follows "Ignore letter case"                                              | Unit and integration tests for both settings                                                        |
| 4. Spacing, dash variants, full-width forms and sentence punctuation not reported | 8 unit "does not report" cases; integration "keeps … as Same"                                       |
| 5. Prose punctuation unaffected                                                   | Unit and integration "Save changes!"                                                                |
| 6. "Ignore numbers" wins                                                          | Integration test; E2E (toggle disabled, no difference)                                              |
| 7. Option on by default; off restores old behaviour                               | Integration "restores the earlier behaviour exactly"; `store.test.ts`; E2E                          |
| 8. JSON `numberChanged`; card tag                                                 | `export.test.ts`; E2E checks the tag                                                                |
| 9. No regression                                                                  | Existing unit and E2E pass unchanged; harness: the original 26 cases identical, no new false alarms |

Quality gates (run 10 December 2026; none assumed):

| Gate                                            | Result                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type checking, linting (0 warnings), formatting | Pass                                                                                                                                                                                                                      |
| Unit and integration                            | **189 passed** (was 120: 69 new)                                                                                                                                                                                          |
| Coverage                                        | `lib/core` 100 % lines (99.35 % statements); all files 76.2 % lines                                                                                                                                                       |
| E2E (real OCR)                                  | **13 passed** (12 existing, unchanged, plus 1 new)                                                                                                                                                                        |
| Production build                                | Pass                                                                                                                                                                                                                      |
| Unused code, duplication                        | 0 findings, 0 %                                                                                                                                                                                                           |
| Accuracy (31 cases, 2 runs, deterministic)      | Strict recall 56.1 % → **68.3 %**, precision 50.0 % → **54.9 %**, fully correct cases 16 → **21**, false alarms 23 → 23, control false alarms 1 → 1. The only cases that changed are the 5 `strict-*` (0 → 1 found each). |
| Performance                                     | Harness median 2,857 → 2,853 ms per 1280 × 800 pair (no measurable impact)                                                                                                                                                |
| Security and privacy                            | No new network use or storage; privacy E2E passes                                                                                                                                                                         |

Known limitations:

- Numbers that differ only by a space (`1 2`→`12`) aren't reported. This is deliberate, to tolerate OCR spacing, and documented and tested.
- Short numeric edits below the similarity threshold are still labelled Removed + Added rather than Changed (the `edit-title` style; ACC-01).
- Prose punctuation follows "Ignore punctuation", whose default is the open decision ACC-02.

### REL-01: Surface degraded comparisons

Status: **Done**, 10 December 2026. Acceptance criteria and tests were written before the code ([BACKLOG.md](BACKLOG.md#rel-01)). The new unit tests failed first (4 assertion failures and 3 files that couldn't load), then passed.

What changed:

- `lib/core/completeness.ts` (new, runtime-neutral): `completenessOf` and `incompletenessNotes`. `Completeness` and `PixelLayerState` types are in `lib/core/types.ts`. `ComparisonResult` gains `emptySides`; `empty` is kept.
- `store/slices/session.ts`: a pixel-layer failure is stored as `pixelFailure` (with the key of the inputs and the message) instead of being swallowed. Stale failures are ignored; success, new files, swap and reset clear it.
- `store/derive.ts`: `pixelChangesKey` (moved from the session slice) and `pixelLayerState`. The status line gains a `warning` tone and appends the incompleteness notes, keeping the differences count. A pixel layer that is still running isn't announced.
- UI:
  - the status line has an amber warning tone and a `data-tone` attribute
  - the changes panel shows "Pixel check failed"
  - the pixel figure and the exported pixel figure appear only when they match the current inputs (this fixes a stale figure shown just after drawing an ignore area)
- Exports: JSON `completeness` field (backward compatible); HTML and Markdown "Incomplete comparison" note; CSV unchanged.

Acceptance criteria (all met):

| AC                                                   | Evidence                                                                                                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Completeness record                               | `completeness.test.ts` (every combination)                                                                                                                                                      |
| 2. Failure recorded, stale ignored, cleared, retried | `session.test.ts`: 4 new tests                                                                                                                                                                  |
| 3. Visible warning tone and wording                  | `derive.test.ts`: 5 new tests; E2E checks the text, `data-tone="warning"` and the pill                                                                                                          |
| 4. OCR failure still ends in the error state         | Existing test "an OCR failure is reported and the worker is discarded" passes unchanged                                                                                                         |
| 5. Exports                                           | `export.test.ts`: 5 new tests (JSON field and backward compatibility, HTML and Markdown notes, no change when complete, CSV unchanged); E2E JSON assertion                                      |
| 6. No change when nothing is degraded                | Accuracy harness: per-case results identical to the baseline for all 26 cases; deterministic across 2 runs. One unit test deliberately updated (old empty-side wording), as recorded in the AC. |

Quality gates (run 10 December 2026; none assumed):

| Gate                                    | Result                                                                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Type checking                           | Pass                                                                                                                                                                                                                                                   |
| Linting                                 | Pass (0 warnings)                                                                                                                                                                                                                                      |
| Formatting                              | Pass                                                                                                                                                                                                                                                   |
| Unit and integration                    | **120 passed** (was 100: 20 new; 1 rewritten as recorded in AC 6)                                                                                                                                                                                      |
| E2E (real OCR)                          | **12 passed** (11 existing, unchanged, plus 1 new)                                                                                                                                                                                                     |
| Production build                        | Pass                                                                                                                                                                                                                                                   |
| Unused code (knip), duplication (jscpd) | 0 findings; 0 %                                                                                                                                                                                                                                        |
| Regression: accuracy harness            | Identical to the baseline in every case (strict recall 63.9 %, precision 50.0 %)                                                                                                                                                                       |
| Performance                             | A/B on the same machine, baseline and REL-01 builds run alternately twice: mean 2,635 ms against 2,706 ms per 1280 × 800 pair. The medians range from 2.38 to 2.85 s for both builds. No measurable impact: the difference is within run-to-run noise. |
| Security and privacy                    | No new network requests or storage; privacy E2E passes. The E2E failure stub is test-only (`page.addInitScript`); production code has no test hooks.                                                                                                   |

Known limitations, which remain for REL-02 and REL-03:

- Text that OCR cannot read on either side is still invisible: the `edit-button` case still reads "No text differences found".
- The headline still doesn't count pixel-only changes.

## Phase 0: what was done

1. Analysed the whole repository: 90 tracked source files: about 5,400 lines of app code, plus about 1,800 lines of tests and scripts. Layer boundaries were checked by reading every `lib/` import.
2. Ran every existing quality check (results below).
3. Validated each claim in the README against the code or a new measurement. See [REPOSITORY_ASSESSMENT.md](REPOSITORY_ASSESSMENT.md#claim-validation).
4. Built an accuracy harness (`benchmarks/accuracy`, [ADR-0006](adr/0006-labelled-accuracy-corpus.md)) with 26 labelled cases and measured the baseline twice.
5. Measured performance: end-to-end per pair, matching benchmark, bundle and asset sizes.
6. Wrote the governing documents: requirements, architecture, roadmap, backlog, test strategy, this status file, traceability, and seven ADRs. Then reorganised the documentation to the agreed layout: project rules in [CLAUDE.md](../CLAUDE.md) (`AGENTS.md` is git-ignored here, so it only points there); [PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md); [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md); [CHANGELOG.md](CHANGELOG.md); the phase report in [phase-reports/PHASE_0.md](phase-reports/PHASE_0.md); tooling in `benchmarks/`, inputs in `fixtures/`.

No product feature was added or changed. The only code added or moved is measurement tooling: `benchmarks/accuracy/*`, `tests/unit/accuracy-score.test.ts`, the matching benchmark (moved from `scripts/bench-match.ts` to `benchmarks/matching.ts`), the `accuracy` and `bench` npm scripts, a knip entry, and one `.gitignore` line for the harness output.

## Quality checks (10 December 2026)

Environment: cloud Linux container, 2 vCPU, Node 22.23.5, Chromium (Playwright). Every check below was run; none are assumed.

| Check            | Command                              | Result                                                                                                                                          |
| ---------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatting       | `npx prettier --check .`             | Pass                                                                                                                                            |
| Types            | `npm run typecheck`                  | Pass (strict)                                                                                                                                   |
| Lint             | `npm run lint`                       | Pass: 0 errors, 0 warnings. 7 suppressions, each with a written reason                                                                          |
| Unsafe casts     | search for `any` and `as unknown as` | 1, justified (`self as unknown as DedicatedWorkerGlobalScope` in the worker)                                                                    |
| Unused code      | `npm run deadcode` (knip)            | Pass: 0 findings                                                                                                                                |
| Duplication      | `jscpd@4 --min-tokens 50`            | 0 % (0 clones in 73 files)                                                                                                                      |
| Unit tests       | `npm test`                           | **95 passed** before Phase 0; **100 passed** with the 5 new scoring tests                                                                       |
| Coverage (lines) | `npm run test:coverage`              | All 75.3 %; `lib/core` 100 %; `lib/export` 100 %; `lib/view` 100 %; `store/slices` 89.5 %; `store` 61.1 %; `lib/image` 50.2 %; `lib/ocr` 42.3 % |
| Production build | `npm run build`                      | Pass                                                                                                                                            |
| E2E (real OCR)   | `npm run test:e2e`                   | **11 passed** (1.2 min)                                                                                                                         |
| Dependencies     | `npm audit`                          | 0 vulnerabilities                                                                                                                               |
| Outdated         | `npm outdated`                       | Patch and minor: next 16.5.1, tailwind 4.3.5, react-virtual, fonts. Major: TypeScript 7, @types/node 26                                         |

## Baseline results

Full data: [`docs/baselines/accuracy-2026-12-10.json`](baselines/accuracy-2026-12-10.json). Definitions: [TEST_STRATEGY.md](TEST_STRATEGY.md#accuracy).

### Accuracy

26 cases, 36 expected changes, default settings. The run was repeated twice with **identical results** (deterministic).

| Metric                                            | Value                               |
| ------------------------------------------------- | ----------------------------------- |
| Cases fully correct                               | 16 of 26                            |
| Strict recall                                     | **63.9 %** (23 of 36)               |
| Strict precision                                  | **50.0 %** (23 of 46 reported rows) |
| Lenient recall (change shown, label may be wrong) | 86.1 % (31 of 36)                   |
| Lenient precision                                 | 84.8 % (39 of 46)                   |
| False alarms on no-change controls                | 1 (in `control-colour-only`)        |

By category (strict recall / lenient recall):

| Category                                            | Cases | Strict | Lenient | Notes                                                     |
| --------------------------------------------------- | ----- | ------ | ------- | --------------------------------------------------------- |
| Numbers (price, date, count)                        | 3     | 100 %  | 100 %   |                                                           |
| Added / removed rows and nav items                  | 3     | 100 %  | 100 %   | including rows that move other rows                       |
| Small text (11 px), HiDPI (2×), layout shift + edit | 3     | 100 %  | 100 %   |                                                           |
| Word edits                                          | 3     | 0 %    | 67 %    | labelled Removed + Added; button edit not read            |
| Subtle (letter, punctuation, case, email)           | 4     | 50 %   | 50 %    | punctuation and case ignored by default                   |
| Light on dark                                       | 2     | 50 %   | 100 %   | button label edit labelled Removed + Added                |
| Fonts (serif, mono)                                 | 2     | 50 %   | 100 %   | mono digits split from their phrase                       |
| Low contrast (13 px light grey)                     | 1     | 0 %    | 0 %     | OCR misreads; 6 false alarms                              |
| Dense pages                                         | 2     | 58 %   | 92 %    | the tall page is perfect; the release page is mislabelled |

Root causes of the 13 strict misses (each checked in code or by probing what OCR read):

| Cause                                                                         | Misses              | Evidence                                                                                                                            | Fix                      |
| ----------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Matching ignores position: pairs below 75 % similarity become Removed + Added | 8                   | `lib/core/pipeline.ts`; similarities measured: "Account settings" → "Profile settings" 0.56, "Save changes" → "Update profile" 0.21 | ACC-01                   |
| Case and punctuation ignored by default                                       | 2                   | `DEFAULT_OPTIONS` in `pipeline.ts`                                                                                                  | ACC-02 (decision needed) |
| OCR did not read text in the bordered secondary button, on either side        | 2                   | Probe of the Same rows: "Cancel" absent even on identical screenshots                                                               | ACC-04, REL-02           |
| OCR misread 13 px light grey text                                             | 1 (+6 false alarms) | Reported "2S Nortt", "ZUZ0"                                                                                                         | ACC-04                   |

### Honesty of results (project rule: never treat incomplete as successful)

| Finding                                                 | Evidence                                                                                                                                           | Fix    |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A changed button label gave "No text differences found" | `edit-button` case                                                                                                                                 | REL-02 |
| The headline ignores pixel changes                      | 3 cases with real edits (`edit-button`, `subtle-punctuation`, `subtle-case`) say "No text differences found" while the pixel layer reports changes | REL-03 |
| A pixel-layer failure is swallowed                      | `.catch(() => undefined)` in `store/slices/session.ts`                                                                                             | REL-01 |
| A real colour change reads as "Pixels identical"        | `control-colour-only` (`#111827` → `#1f2937`, per-channel tolerance 40)                                                                            | REL-04 |
| A pure 40 px shift marks 3.1 % of pixels changed        | `control-shift-down`                                                                                                                               | REL-05 |

### Performance

Median **2.6 s** per 1280 × 800 pair end to end; 7.9 s for a 1280 × 3200 page; first-load JavaScript 215 KB gzipped; matching 9.5–10.5× faster than the textbook algorithm. Details and method: [PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md).

## Blockers and known limitations

- No blockers.
- The corpus is synthetic, English only, and rendered by Chromium; real-world accuracy may differ (ACC-06).
- Timings come from a 2-vCPU container, not a typical laptop. They are comparable run to run, not absolute.
- Cross-browser behaviour, accessibility (automated) and memory use were not measured.
- Not re-verified in Phase 0: the README statement that the privacy test "has been checked to fail when an upload is injected" (a past mutation check). The test itself passes.

## Next steps

1. **REL-07 done** (11 December 2026): the last Phase 1 item. With it, every Phase 1 item is done and the audit's release-blocking finding (A1) is fixed. **Phase 1 is ready for approval.**
2. Product-owner decisions on 11 December 2026: REL-07 approved as the Phase 1 close-out; ACC-07, ENG-09 and ARC-01 accepted into Phase 2; Phases 6–8 added to the roadmap (VIS-01, RUL-01, SDK-01, PWT-01, MCP-01 proposed).
3. Next, after approval: Phase 2. The order recommended by the audit (§8): ACC-01, ENG-09 with ACC-03, ACC-07, ACC-02, REL-04, SEC-01 with SEC-02, ENG-01 with the input tests, ARC-01; then ACC-04 and REL-05.
4. Still open: ADR-0005; corpus sources for ACC-06.

## History

| Date        | Phase | Summary                                                                                                                                                                                                                                                             |
| ----------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10 Dec 2026 | 0     | Baseline assessment, accuracy harness, governing documents. No product changes.                                                                                                                                                                                     |
| 10 Dec 2026 | 0     | Documentation layout reorganised (CLAUDE.md, benchmarks/, fixtures/, performance, security, changelog, phase report). 2.6 s median corrected.                                                                                                                       |
| 10 Dec 2026 | 1     | REL-01 done: degraded comparisons (pixel-layer failure, empty sides) surfaced in the UI and exports. 120 unit, 12 E2E; accuracy unchanged.                                                                                                                          |
| 10 Dec 2026 | 1     | FR-103 done: strict numeric validation. 189 unit, 13 E2E; strict recall 56.1 → 68.3 % on 31 cases; no new false alarms.                                                                                                                                             |
| 10 Dec 2026 | 1     | REL-02 + REL-03 done: Visual changes listed and counted; shifted pages flagged. 219 unit, 15 E2E; text metrics unchanged; Visual checks 6 of 6.                                                                                                                     |
| 10 Dec 2026 | 0, 1  | Product-owner decisions recorded: ADR-0007 accepted, Phase 0 signed off, FR-103 interpretation confirmed, ACC-02 = (b), knock-on Visual rows accepted.                                                                                                              |
| 10 Dec 2026 | 1     | Independent review (2 high, 4 medium, 3 low findings) and REL-06 fixes. 249 unit, 17 E2E; text metrics unchanged; Visual checks 8 of 8 plus 1 known miss.                                                                                                           |
| 10 Dec 2026 | 1     | Phase 1 quality review: all gates re-run (249 unit, 17 E2E, build, audit); accuracy identical to the REL-06 baseline; 1 duplication finding; not ready for approval (ACC-05, ENG-02, ENG-03 open).                                                                  |
| 10 Dec 2026 | 1     | Decisions: delivered items accepted as increments; D1, ACC-05, ENG-02, ENG-03 and pushing approved. D1 fixed (0 clones).                                                                                                                                            |
| 10 Dec 2026 | 1     | ACC-05, ENG-02, ENG-03: accuracy gate, CI parity, README. 259 unit, 17 E2E, gate passed locally; awaiting the first CI run.                                                                                                                                         |
| 10 Dec 2026 | 1     | Merged into `main` (pull requests #5, #3) and deployed; CI green. Implementation audit: all checks pass; new findings A1–A10; REL-07 proposed.                                                                                                                      |
| 11 Dec 2026 | 1     | Decisions recorded; Phases 6–8 added. REL-07: reordered content matched by position. 269 unit, 17 E2E; strict recall 69.8 %; Phase 1 ready for approval.                                                                                                            |
| 12 Dec 2026 | 2     | Phase 1 signed off; Phase 2 started with ACC-01.                                                                                                                                                                                                                    |
| 15 Dec 2026 | 2     | ACC-01 (position pairing) and ACC-08 (text that wraps differently) done. 307 unit, 18 E2E; 38 cases, strict recall and precision 87.0 %.                                                                                                                            |
| 15 Dec 2026 | 2     | Engineering Excellence Programme V2.0, Phase 0: baseline at `526be78` (all gates pass; accuracy repeatable across processes); 5 confirmed correctness defects (3 reproduced), 10 smaller ones, 11 risks; programme proposed for review. No production code changed. |
| 15 Dec 2026 | V2-1  | Programme approved. V2-01 done: comparisons too large to run are recorded and exported as incomplete. 312 unit, 18 E2E; accuracy unchanged.                                                                                                                         |
