# Engineering audit (Engineering Excellence Programme V2.0, Phase 0)

|                |                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------- |
| Commit audited | `526be784c009e3d7133ce282245ab10109d169f7` (`main`, 15 December 2026 11:39 UTC: ACC-01 and ACC-08 merged, PR #8)  |
| Repository     | Clean export of that commit; `npm ci` from the committed lockfile                                                 |
| Environment    | Cloud Linux container, 2 vCPU, no GPU; Node 22.23.5, npm 10.9.9; headless Chromium (Playwright 1.65)              |
| Scope          | Phase 0 only: evidence and baseline. No production code was changed.                                              |
| Previous audit | [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md) (10–11 December 2026). Its open findings are re-checked below. |

Findings from the external ChatGPT and Gemini reviews were treated as hypotheses and checked against the code. Each finding below says how it was verified: **reproduced** (shown to happen, with the command or input), **traced** (the faulty code path was followed line by line but could not be triggered here), or **hypothesis** (plausible, not yet shown).

## 1. Summary

The codebase is in good shape for its size (about 7,400 lines of application code). The comparison core is pure, cycle-free and well tested (98 % line coverage), quality gates are strict and all pass, and accuracy results are repeatable across processes. The external reviews over-estimated several risks: HTML and CSV export injection, SVG content, decompression bombs in Chromium and duplicated derived computation were all checked and found mitigated or absent.

The audit found **5 confirmed correctness defects** that matter to users, 3 of them reproduced:

| ID    | Defect                                                                                                       | Severity | Verified                 |
| ----- | ------------------------------------------------------------------------------------------------------------ | -------- | ------------------------ |
| V2-01 | A comparison too large to run is exported as complete, with "No differences found"                           | High     | Reproduced               |
| V2-02 | An obsolete OCR job can terminate the worker of the newer job                                                | Medium   | Traced                   |
| V2-03 | Ignore areas land in a different place on the other screenshot when the heights differ                       | Medium   | Traced (code arithmetic) |
| V2-04 | Hindi and Malayalam vowel signs (and decomposed accents) are stripped, so changed words can compare as equal | Medium   | Reproduced               |
| V2-05 | Removing one of several identical labels (a repeated "Edit") is reported on the wrong row                    | Medium   | Reproduced               |

The largest engineering risks are: comparison runs synchronously during React render and refuses inputs above 1,000,000 item pairs; deployment is not gated by CI; and the image layer, OCR adapter and store hooks (41–65 % coverage) are tested mainly through E2E, not real-browser integration tests.

## 2. Engineering baseline

All commands are the repository's own scripts, run in order on the clean export.

| Step                                  | Result                                                                                                                                  | Time    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `npm ci`                              | Passed; **0 vulnerabilities**. Warning: `eslint-plugin-import@2.32.0` (via `eslint-config-next`) does not declare support for ESLint 10 | 14 s    |
| `npm run format:check`                | Passed                                                                                                                                  | 5 s     |
| `npm run lint` (`--max-warnings 0`)   | Passed, 0 warnings                                                                                                                      | 7 s     |
| `npm run typecheck`                   | Passed, 0 errors                                                                                                                        | 4 s     |
| `npm run deadcode` (knip 6.55.0)      | Passed, nothing unused                                                                                                                  | 2 s     |
| `npm run duplication` (jscpd 4.3.0)   | Passed, 0 clones                                                                                                                        | 2 s     |
| `npm run test:coverage`               | **307 passed** (21 files); lines 84.2 %, branches 83.1 % (scope `lib/**`, `store/**`; no thresholds configured)                         | 5 s     |
| `npm run build`                       | Passed (static export)                                                                                                                  | 10 s    |
| `npm run test:e2e`                    | **18 passed**, Chromium only                                                                                                            | 113 s   |
| `npm run bench` (matching)            | 300 × 300 items: 42 ms (production banded matcher) vs 426 ms full table; 800 × 800: **210 ms** vs 2,236 ms; identical results           | < 1 min |
| `npm run accuracy -- --repeat 2`      | 38 cases, deterministic within the run                                                                                                  | 293 s   |
| `npm run accuracy` (separate process) | Every case identical to the first run                                                                                                   | 156 s   |
| `npm run accuracy:gate`               | Passed (38 ≥ 38 cases, 87 % ≥ 87 % recall and precision, 1 ≤ 1 control false alarm, 0 failed visual checks, deterministic)              | < 1 s   |

### 2.1 Accuracy (38 labelled pairs)

| Measure                          | Result                                               |
| -------------------------------- | ---------------------------------------------------- |
| Strict recall / precision        | **87.0 % / 87.0 %** (40 of 46)                       |
| Lenient recall / precision       | 89.1 % / 89.1 %                                      |
| Fully correct cases              | 31 of 38                                             |
| False alarms                     | 6 (1 on a control)                                   |
| Visual checks                    | 11 passed, 0 failed, 1 known miss (REL-04)           |
| End-to-end time, 1280 × 800 pair | median 2.85 s; slowest case 8.4–10.0 s (1280 × 3200) |

By category, the gaps are: subtle (2 of 4: both hidden by the default case and punctuation options, ACC-02), word edit (2 of 3: a bordered button OCR does not read, ACC-04), low contrast (0 of 1, 4 false alarms, ACC-04), fonts (1 of 2: "5 of 10" grouped as "5", see §5.4), dense (11 of 12: the same bordered button). Every other category is 100 %.

The historical review figures (69.8 % / 56.6 % strict, 35 cases) are superseded: they were measured before ACC-01 and ACC-08.

### 2.2 Coverage by area

| Area                                           | Lines        | Branches | Notes                                                                                        |
| ---------------------------------------------- | ------------ | -------- | -------------------------------------------------------------------------------------------- |
| `lib/core`                                     | 98.5 %       | 94.1 %   | Already meets the V2 target (95 / 90)                                                        |
| `lib/export`                                   | 100 %        | 91.1 %   |                                                                                              |
| `lib/view`                                     | 100 %        | 94.7 %   |                                                                                              |
| `store/slices`                                 | 86.2 %       | 76.0 %   |                                                                                              |
| `store`                                        | 64.7 %       | 72.9 %   | `selectors.ts` 0 % (React hooks; covered by E2E only)                                        |
| `lib/image`                                    | 64.9 %       | 57.1 %   | `canvas.ts`, `probe.ts` 0 %; `pixel-changes.ts` 6 %; `worker-client.ts` 15 %; `load.ts` 41 % |
| `lib/ocr`                                      | 41.5 %       | 47.7 %   | `tesseract.ts` 1 %                                                                           |
| `features/`, `components/`, `app/`, `workers/` | not measured |          | Outside the coverage scope; exercised by E2E only                                            |

The low figures are all browser-API code (canvas, workers, Tesseract) that Node unit tests cannot run without mocks. They need real-browser integration tests, not more mocks (§6).

### 2.3 Bundle and assets

| Measure                                 | Result                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| JavaScript loaded by `index.html`       | **218 KB gzipped** (8 scripts); NFR-07 budget 250 KB, **not enforced in CI**   |
| All JavaScript / CSS chunks             | 229 KB / 8 KB gzipped                                                          |
| OCR assets (loaded on first comparison) | `worker.min.js` 109 KB; one of three WASM cores ≈ 3.8 MB; English model 2.9 MB |
| `out/` total                            | 16 MB                                                                          |

### 2.4 Environmental limits

- Firefox and WebKit are not installed in this environment; all browser results are Chromium.
- Non-English OCR models download from `cdn.jsdelivr.net`, which this sandbox blocks, so V2-02's trigger (a language change during a read) could not be exercised.
- Timings are from a 2-vCPU container: compare runs on the same machine only.
- GitHub branch protection settings need admin access and could not be inspected.

## 3. Confirmed defects

### V2-01 Oversized comparison exported as complete with "No differences found"

**Fixed 15 December 2026** ([BACKLOG.md](BACKLOG.md#v2-01)).

- **Severity:** High (breaks the project rule "never silently treat incomplete comparisons as successful"). **Confidence:** high, reproduced.
- **Where:** `lib/core/pipeline.ts` 321–333 (the `tooMany` early return has empty rows); `lib/core/completeness.ts` 12–35 (`completenessOf` has no input for `tooMany`); `store/derive.ts` 144–155; `features/compare/header/ExportMenu.tsx` 48–69 (export is allowed whenever a result exists).
- **Evidence:** a unit-level probe with 1,001 items per side (over 1,000,000 pairs): `tooMany=true rows=0 complete=true`; the JSON export has `changes: []` and the HTML report says "No differences found." with no incomplete banner. The status line in the app is correct ("Too many text elements to compare…"); only the completeness record and the exports are wrong.
- **Root cause:** ADR-0007's completeness record was built before `tooMany` existed as a way to be incomplete, and `tooMany` was never added to it.
- **Impact:** a reviewer exporting a large page gets a report that says the screenshots match.
- **Fix:** add `notCompared: "too-many"` (or `textCompared: false`) to `Completeness`; `complete` false; a note in `incompletenessNotes`; exports show the banner. Alternative: disable export for `tooMany`; rejected, since exporting the honest "not compared" state is still useful in CI.
- **Effort:** S. **Dependencies:** none (ENG-09 later versions the field).
- **Acceptance criteria:** a `tooMany` result has `complete: false`; JSON, HTML, Markdown and CSV exports say the text was not compared; the status line is unchanged.
- **Tests:** unit (completeness, each exporter); E2E with a generated pair over the limit.

### V2-02 Obsolete OCR job terminates the newer job's worker

- **Severity:** Medium. **Confidence:** high, traced (not triggerable here: needs a non-English model).
- **Where:** `lib/ocr/tesseract.ts` 42–71 (`worker()` discards the slot when the language changes), 139–147 (`discard(side)` terminates whatever is in the slot _now_); `store/slices/session.ts` 204–220 (a failed read calls `discard(side)`).
- **Sequence:** job A reads the Before side with worker W1. The user changes language, so job B calls `worker(side, newLanguage)`, which terminates W1 and puts W2 in the slot. A's in-flight `recognize` rejects; A's catch calls `discard(side)`, which terminates **W2**, owned by B. B then fails with "Could not read the screenshots". A is stale and silent.
- **Related (V2-10):** progress callbacks are stored per side, not per job (`tesseract.ts` 40, 102), so a stale job's pass can capture the progress of a newer one (the newer job's progress is then dropped).
- **Fix:** give each read an owned worker handle; `discard` only terminates the worker it was given (compare identity before deleting the slot). Store progress callbacks per job. Alternatives: a queue serialising all OCR (simpler, slower); per-language worker pools (more memory).
- **Effort:** M. **Acceptance criteria:** a stale job can never terminate or receive progress for a newer job's worker; failure of a stale job is silent; covered by a deterministic test with a fake Tesseract module that resolves and rejects on command.
- **Tests:** unit with an injected fake `createWorker` (requires making the factory injectable: see H7); E2E switching language mid-read once a local test model is available.

### V2-03 Ignore areas land elsewhere on the other screenshot when heights differ

- **Severity:** Medium. **Confidence:** high, traced by arithmetic.
- **Where:** `lib/core/regions.ts` 4–9 (`insideAnyRegion` uses fractions of _each side's own_ height), 12–26 (`regionFromDrag` stores fractions of the screenshot it was drawn on); `lib/image/pixels.ts` 170–180 (the pixel layer applies the same fractions to the _layer_, which has After's height).
- **Example:** Before 1280 × 800, After 1280 × 1600 (a full-page capture). An area drawn on Before over y 600–700 (fractions 0.75–0.875) ignores y 1200–1400 on After for text, and y 1200–1400 of the layer for pixels, while Before's text at 600–700 is also ignored. Three different places are ignored for one drawn area.
- **Root cause:** regions have no reference coordinate space. The pixel layer maps both screenshots to After-width pixels from the top (`layerGeometry`), but regions use per-image fractions.
- **Fix:** store regions in layer coordinates (After width, pixels from the top), the space in which the two screenshots are already aligned for the pixel diff, and convert to each side through the same geometry. This is the first use case for explicit coordinate types (§5.3).
- **Effort:** M. **Acceptance criteria:** an area drawn on either side covers the same content on both when widths match and heights differ; text and pixel ignores agree; existing same-size behaviour unchanged.
- **Tests:** unit (conversion both ways, fractional coordinates, different heights and widths); E2E with a different-height pair (none exists today: the current ignore test uses same-size screenshots).

### V2-04 Combining marks stripped: changes in Hindi, Malayalam and decomposed accents are missed

**Fixed 16 December 2026** ([BACKLOG.md](BACKLOG.md#v2-04)), together with a related defect found while fixing it: the OCR noise filter also ignored marks, so words such as "में" were dropped before comparison. H10 (locale-dependent case folding) is fixed by the same change.

- **Severity:** Medium (Hindi and Malayalam are offered languages; "Ignore punctuation" is on by default). **Confidence:** high, reproduced.
- **Where:** `lib/core/text.ts` 13–19: `replace(/[^\p{L}\p{N}]+/gu, " ")` treats combining marks (`\p{M}`) as punctuation.
- **Evidence:** `normalize("नमस्ते दुनिया")` → `"नमस त द न य"`; `"മലയാളം"` → `"മലയ ള"`; decomposed `"café"` → `"cafe"` while composed `"café"` stays `"café"`. Two words differing only in a vowel sign normalise to the same text, so a real change reads as Same.
- **Fix:** NFC-normalise first and keep marks: `[^\p{L}\p{M}\p{N}]`. Also use `toLowerCase()` (locale-independent) instead of `toLocaleLowerCase()` for deterministic results across machine locales (H10).
- **Effort:** S. **Acceptance criteria:** words differing only in a combining mark are Changed; composed and decomposed forms are equal; existing corpus unchanged.
- **Tests:** unit with Devanagari, Malayalam, decomposed Latin, Turkish dotted/dotless i; an accuracy case rendered in a non-Latin script (needs the bundled model for that language or a local test model).

### V2-05 Removing one of several identical labels is reported on the wrong row

- **Severity:** Medium (the highlight points at the wrong element). **Confidence:** high, reproduced. Earlier audit finding A3, still open.
- **Where:** `lib/core/pipeline.ts` 218–230: among equal scores, pairs are taken by raw distance between box centres, with no correction for content moving up after a removal.
- **Evidence:** a list of four rows, each a name and an "Edit" button; the second row is removed and the rows below move up 100 px. The result: `removed Bruno@200` (right) and `removed Edit@400` (wrong: Dmitri's button, which still exists).
- **Fix:** break ties among equal scores by shift-corrected distance, using the local shift of the nearest unique anchors (the same idea ACC-01 uses for position pairing).
- **Effort:** M. **Acceptance criteria:** the removed duplicate is reported on the row that was removed, for removals and insertions in lists of identical labels; no change on the existing corpus.
- **Tests:** unit (lists, tables, insertions above, mixed shifts); accuracy case with repeated buttons.

### Lower-severity confirmed defects

| ID    | Defect                                                                                                                                                              | Where                                          | Fix (effort)                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| V2-06 | Image-worker request leaks its pending entry if `postMessage` throws (e.g. a clone error); requests have no timeout                                                 | `lib/image/worker-client.ts` 50–58             | Delete the entry and reject on throw; optional timeout (S)                    |
| V2-07 | Main-thread fallback of the pixel diff never closes its two `ImageBitmap` copies                                                                                    | `lib/image/pixel-changes.ts` 46–89             | `try/finally` closing `b` and `a` (S)                                         |
| V2-08 | OCR results for replaced screenshots stay cached until Reset (the cache grows with every replacement)                                                               | `store/slices/session.ts` 115–147, 224–227     | Drop keys of released images (S)                                              |
| V2-09 | An exception while building an export (e.g. a crop) is an unhandled rejection with no message                                                                       | `features/compare/header/ExportMenu.tsx` 48–82 | `try/catch` with an error toast (S)                                           |
| V2-10 | Progress of a newer OCR job can be captured by a stale one (see V2-02)                                                                                              | `lib/ocr/tesseract.ts` 40, 102                 | Per-job callbacks, with V2-02 (S)                                             |
| V2-11 | Deployment is not gated by CI: `deploy.yml` runs on every push to `main` regardless of `ci.yml`                                                                     | `.github/workflows/deploy.yml` 4–7             | Deploy on `workflow_run` of a successful CI, or one workflow with `needs` (S) |
| V2-12 | The privacy test checks destinations with `startsWith(baseURL)` (accepts `127.0.0.1:41730`), has no negative test proving it detects a leak, and ignores WebSockets | `tests/e2e/privacy.spec.ts` 37–45              | Compare parsed origins; add a negative test and a `websocket` listener (S)    |
| V2-13 | Undecodable files show the browser's message "The source image could not be decoded."                                                                               | `lib/image/load.ts` 30                         | Map to "This file isn't a supported image (PNG, JPEG, WebP, GIF, BMP)" (S)    |
| V2-14 | Markdown export leaves `~~` and bare URLs, which GitHub renders as strikethrough and links                                                                          | `lib/export/index.ts` 65–71                    | Escape `~`; wrap URLs so they aren't autolinked (S)                           |
| V2-15 | No licence file: `package.json` and the repository are "UNLICENSED" (all rights reserved), which blocks the planned public rollout                                  | `package.json`; repository root                | Owner decision: choose a licence (S)                                          |

## 4. Architectural risks and hypotheses

| ID  | Risk                                                                                                                                                                                                                                                | Evidence                                                                   | Next step                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | Comparison runs synchronously in `useMemo` during render. The banded matcher takes 210 ms at 800 × 800 items in Node; reflow and position steps add to it. Every settings change re-runs it. Large pages could block input.                         | `store/selectors.ts` 56–69; `npm run bench`                                | Profile in Chromium at 200 / 800 / 1,000 items per side before changing anything; then a worker or an indexed matcher                    |
| H2  | Above 1,000,000 candidate pairs (about 1,000 items per side) the comparison is refused. Long full-page captures may reach that in UI-elements mode.                                                                                                 | `lib/core/pipeline.ts` 26, 321                                             | Measure item counts on real long pages (ACC-06); exact-text index plus spatial pruning would remove the cap                              |
| H3  | Pixel diffs cannot be cancelled: one worker processes requests in order, so quickly drawn ignore areas queue full-image diffs and the latest result waits for all of them.                                                                          | `store/slices/session.ts` 55–71; `lib/image/worker-client.ts`              | Measure on a 2560 × 1600 pair; then latest-wins (skip superseded requests in the worker)                                                 |
| H4  | Images are decoded before dimensions are checked. **Chromium is safe:** a 20,000 × 20,000 PNG (416 KB) was rejected in 1.2 s and a 60,000 × 60,000 PNG (3.5 MB) refused by the decoder, both without a crash. Firefox and Safari not checked.       | `lib/image/load.ts` 27–42; real-browser probe                              | Check Firefox and WebKit (ENG-04); read PNG/JPEG/WebP header dimensions first only if either fails                                       |
| H5  | Non-English models: jsDelivr at a pinned version path, cached in IndexedDB, with no integrity check. A tampered or poisoned model stays cached.                                                                                                     | `lib/ocr/tesseract.ts` 16–25; tesseract.js `worker-script/index.js` 130    | Fetch the model ourselves with a SHA-256 check, then hand it to Tesseract (feasible; replaces "accepted risk" in SECURITY_PRIVACY.md §3) |
| H6  | E2E runs without the GitHub Pages base path; base-path bugs would only show after deploy.                                                                                                                                                           | `playwright.config.ts` 30–34; `deploy.yml` 28–32                           | Run the E2E smoke tests against a base-path build                                                                                        |
| H7  | Session state is module-scoped (`generation`, `revision`, `provider`, `regionId`), and the store creates `TesseractProvider` directly. No defect today (one store), but it blocks independent store instances, fake providers in tests, and ARC-01. | `store/slices/session.ts` 41–51, 202                                       | Move counters into the slice closure; inject the provider factory (with V2-02)                                                           |
| H8  | Layer boundaries are kept by convention only. Verified today: `lib/core` imports nothing outside itself and there are no import cycles. The store imports infrastructure (`lib/image`, `lib/ocr`).                                                  | Import graph of `app`, `components`, `features`, `lib`, `store`, `workers` | ENG-06: ESLint `no-restricted-imports` per layer (no new tool needed)                                                                    |
| H9  | The HTML report encodes two PNG crops per change synchronously on the main thread; size and time at 300–1,000 changes are unmeasured.                                                                                                               | `lib/image/probe.ts` 59–75; `ExportMenu.tsx` 68                            | Benchmark 10 / 50 / 300 / 1,000 changes (time, size, responsiveness) before redesigning                                                  |
| H10 | `toLocaleLowerCase()` makes results depend on the machine's locale (Turkish "I" → "ı").                                                                                                                                                             | `lib/core/text.ts` 15; `lib/core/numeric.ts` 35                            | Fixed with V2-04                                                                                                                         |
| H11 | No React error boundary: an exception during render (including in the comparison, which runs during render) blanks the whole app.                                                                                                                   | No `app/error.tsx` or boundary component                                   | Add a boundary that keeps the screenshots and shows a recoverable error                                                                  |

## 5. Assessment by area

### 5.1 Architecture, SOLID, coupling

- **Good:** strategy registries (grouping, matching, export), adapter interface for OCR, pure pipeline, slices per concern, workers for pixel work, ADRs for every significant decision (ADR-0001 to 0010).
- **Dependency inversion:** the domain is clean; the store depends on concrete infrastructure (H7, H8).
- **Single responsibility:** `session.ts` combines state, orchestration, cancellation and resource release (291 lines). Splitting orchestration into an application service is worth doing with V2-02 and ARC-01, not separately.
- **Rewrite:** not needed.

### 5.2 Algorithms and complexity

| Step                       | Complexity                                                  | Notes                                                                                                 |
| -------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Matching                   | O(n·m) candidates, banded edit distance with length pruning | Capped at 1,000,000 pairs (H2). Deterministic tie-breaks. Repeated labels: V2-05                      |
| Reorder detection (REL-07) | O(p²) over matched pairs                                    | 19.6 ms at 1,200 pairs (measured 11 Dec)                                                              |
| Position pairing (ACC-01)  | O(r·a) over leftovers                                       | 28 ms at 600 × 600 (measured 12 Dec)                                                                  |
| Word flow (ACC-08)         | Patience anchors + DP on small gaps                         | 34 ms for 3,000 words; ranges over 250,000 cells without unique words are left unaligned (documented) |
| Strip de-duplication (OCR) | O(w²) per page over words (`seen.some`)                     | `tesseract.ts` 124; negligible at current sizes, quadratic on very dense pages: hypothesis            |

### 5.3 Coordinate spaces

Six spaces are in use, all as plain numbers or `Box`: natural image px; OCR px (natural × `ocrScale`, divided back in `extract.ts` 51–54); layer px (After width, capped by `MAX_LAYER_WIDTH/HEIGHT`, `pixels.ts` 150–162); region fractions (per drawing side, V2-03); overlay percentages (`lib/view/overlay.ts`); CSS px with zoom (`usePointerTools.ts` 34). Conversions are correct where they are tested; the one confirmed defect is the missing reference space for regions. Recommendation: branded types for **natural px, layer px and region coordinates only** (where values cross module boundaries), not for every rectangle.

### 5.4 Correctness notes

- `render-mono`: "5 of 10" is grouped by OCR as "5" + "of 10"; the change "5" → "7" is found and scored leniently. A grouping issue, not matching.
- Same-text visual changes and pixel alignment (REL-04, REL-05) are tracked.

### 5.5 Concurrency and resources

Stale results are guarded by generation and revision counters, and images and object URLs are released on replace and reset (verified in `session.ts`). Gaps: V2-02, V2-06, V2-07, V2-08, V2-10, H3. Cancellation is logical only; Tesseract work for a stale job continues until its current strip finishes.

### 5.6 Security and privacy

Checked and mitigated: HTML export escaping (unit-tested with `<script>`), CSV formula injection (tested), SVG upload (rejected by the decoder; the embedded script does not run, verified in Chromium), mislabelled files (rejected), secrets (none), `npm audit` (0). Open, already tracked: SEC-01 (Content-Security-Policy by `<meta>`; GitHub Pages cannot set headers, so `frame-ancestors` and report-only are unavailable), SEC-02 (CI permissions, action SHA pinning). New: V2-11, V2-12, V2-14, H5. Licences: MIT, Apache-2.0, ISC, BSD, OFL fonts; the LGPL `sharp-libvips` and CC-BY `caniuse-lite` are build-time only and are not shipped.

### 5.7 Testing

Strong: deterministic accuracy harness with a gate, 18 E2E journeys including privacy, behaviour-named unit tests, tests written first for recent features. Gaps: no coverage thresholds; browser-API code covered only end to end; Chromium only (ENG-04); no automated accessibility checks (ENG-07); expect timeout of **90 s for every assertion** (`playwright.config.ts` 8), which hides slowness; no holdout set and no real screenshots in the corpus (ACC-06); no negative privacy test (V2-12).

### 5.8 CI/CD

Good: `npm ci`, Node from `.nvmrc`, lockfile committed, accuracy gate, artefacts on failure, concurrency groups. Gaps: V2-11 (deploy not gated); actions pinned to tags, not SHAs (SEC-02); `ci.yml` has no `permissions` block (SEC-02); no `timeout-minutes` on any job (default 6 hours); knip, jscpd and serve run through `npx --yes` at pinned versions but outside the lockfile, so their integrity is not locked; no Dependabot or CodeQL; the bundle budget (NFR-07) is documented but not checked.

### 5.9 Accessibility

Status line and toasts use `aria-live`; the changes list is virtualised; statuses carry text labels in the list, chips and exports, so colour is not the only signal there. On the screenshots themselves, highlights differ by colour only (UX-02); the accessible name of each highlight carries the status. No automated checks yet (ENG-07); keyboard and screen-reader verification has not been done.

### 5.10 Documentation

Thorough and current: architecture, ADRs, requirements with traceability, test strategy, security and privacy, performance baseline, phase reports. Missing for V2: coordinate-space reference (§5.3 is a start), worker protocol and resource-ownership notes, release and rollback instructions, contribution guide, licence.

## 6. Recommendations already implemented or not needed

| Recommendation (external reviews)                | Finding                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Fix HTML injection in reports                    | Already escaped and tested                                                                        |
| Fix CSV formula injection                        | Already guarded and tested                                                                        |
| Reject active SVG                                | The decoder already rejects SVG; script does not run                                              |
| Guard against decompression bombs                | Chromium safe (H4); check other browsers before building header parsing                           |
| Move graph and union-find logic out of the store | Already pure (`lib/view/overlay.ts`, `store/derive.ts`)                                           |
| Avoid repeated derived computation               | `useResult` has a single call site; no duplication                                                |
| Exact-match and banded edit distance             | Banded, early-exit edit distance with length pruning already in place (10× faster)                |
| Domain purity                                    | Verified: no imports out of `lib/core`, no cycles                                                 |
| Typed configuration for every threshold          | Not recommended (YAGNI): only thresholds shared across modules or exported in results should move |
| Branded types for every rectangle                | Not recommended: target the three spaces that cross boundaries (§5.3)                             |
| General plugin framework                         | Not needed: the registries cover today's extension points                                         |

Already tracked in the backlog: SEC-01, SEC-02, ENG-01, ENG-04, ENG-06, ENG-07, ENG-08, ENG-09, ARC-01, REL-04, REL-05, ACC-02, ACC-03, ACC-04, ACC-06, ACC-07.

## 7. Feasibility of the V2 accuracy targets

| Target                                  | Now                     | Assessment                                                                                                                                                                                                                                                       |
| --------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict recall ≥ 90 %, precision ≥ 90 %  | 87.0 % / 87.0 %         | Reachable on this corpus: ACC-02 (2 misses) and ACC-04 (3 misses, 4 false alarms) together would pass 90 %. But tuning against these 38 cases risks over-fitting: a holdout set and real screenshots (ACC-06) must come first, or the figure will not mean much. |
| Lenient recall ≥ 97 %, precision ≥ 95 % | 89.1 % / 89.1 %         | Depends on ACC-04 (OCR of bordered and low-contrast text); unknown until measured on real screenshots.                                                                                                                                                           |
| Zero false alarms on identical controls | 1 (colour-only control) | The false alarm is OCR reading a recoloured button differently (REL-04 / ACC-04). Truly identical images already give 0.                                                                                                                                         |

## 8. Prioritised technical debt register

Effort: S < 1 day, M 1–3 days, L > 3 days. Priority P0 = do first.

| ID                     | Title                                                              | Type           | Sev.   | Conf.  | Pri. | Effort | Depends on           |
| ---------------------- | ------------------------------------------------------------------ | -------------- | ------ | ------ | ---- | ------ | -------------------- |
| V2-01                  | Too-large comparison exported as complete                          | Defect         | High   | High   | P0   | S      | —                    |
| V2-11                  | Deploy not gated by CI                                             | Defect (CI)    | Medium | High   | P0   | S      | —                    |
| V2-04                  | Combining marks stripped by normalisation                          | Defect         | Medium | High   | P0   | S      | —                    |
| V2-05                  | Duplicate-label removal on the wrong row                           | Defect         | Medium | High   | P1   | M      | —                    |
| V2-03                  | Ignore areas have no reference space                               | Defect         | Medium | High   | P1   | M      | —                    |
| V2-02                  | Stale OCR job terminates newer worker (+ V2-10)                    | Defect         | Medium | High   | P1   | M      | H7                   |
| H11                    | React error boundary                                               | Risk           | Medium | Medium | P1   | S      | —                    |
| ENG-06                 | Lint rule enforcing layer boundaries (H8)                          | Tracked        | Low    | High   | P1   | S      | —                    |
| V2-12                  | Privacy test: origin parsing, negative test, WebSockets            | Defect (test)  | Low    | High   | P1   | S      | —                    |
| SEC-02                 | CI permissions, SHA-pinned actions, timeouts, Dependabot           | Tracked        | Medium | High   | P1   | S      | —                    |
| V2-06–09               | Resource and error-handling leaks                                  | Defects        | Low    | High   | P2   | S each | —                    |
| V2-13, V2-14           | Error wording; Markdown autolinks and strikethrough                | Defects        | Low    | High   | P2   | S      | —                    |
| H7                     | Injectable OCR provider, per-store session state                   | Risk           | Low    | High   | P2   | M      | —                    |
| H5                     | Model integrity check (SHA-256) for non-English models             | Risk           | Medium | Medium | P2   | M      | —                    |
| ACC-06                 | Holdout set and real screenshots                                   | Tracked        | High   | High   | P1   | L      | —                    |
| ACC-02, ACC-04         | Default options; OCR of bordered and low-contrast text             | Tracked        | Medium | High   | P2   | M–L    | ACC-06 first         |
| H1, H2, H9, H3         | Measure: main-thread comparison, pair cap, report size, diff queue | Measurement    | Medium | Medium | P2   | M      | Benchmarks first     |
| NFR-07 gate            | Bundle budget checked in CI                                        | Enhancement    | Low    | High   | P2   | S      | —                    |
| ENG-04, ENG-07, ENG-01 | Firefox/WebKit, axe, real-browser integration tests                | Tracked        | Medium | High   | P2   | M–L    | —                    |
| H6                     | E2E smoke against a base-path build                                | Risk           | Low    | Medium | P3   | S      | —                    |
| SEC-01                 | Content-Security-Policy by `<meta>`                                | Tracked        | Medium | High   | P2   | M      | H5 (allowed origins) |
| V2-15                  | Licence                                                            | Owner decision | Medium | High   | P1   | S      | —                    |

## 9. Proposed implementation programme (for review)

The V2 phase order is kept, adjusted to the verified risks: the cheap, protective items move first.

1. **Correctness and honesty** (Phase 1): V2-01, V2-04, V2-05, V2-03, H11, V2-09. Then, because they are small and protect everything after: V2-11 (deploy gate) and ENG-06 (layer lint).
2. **Concurrency and resources** (Phase 2): H7 then V2-02 with V2-10 (injectable provider makes the stale-job test possible), V2-06, V2-07, V2-08; measure H3.
3. **Architecture and coordinates** (Phase 3): branded coordinate types for natural, layer and region space (building on V2-03); session orchestration as an application service; ENG-09 result schema.
4. **Accuracy** (Phase 4): ACC-06 holdout and real screenshots first, then per-stage diagnostics (which step first went wrong in a failed case), then ACC-02 and ACC-04 against the holdout.
5. **Performance and exports** (Phase 5): benchmarks for H1, H2, H9 in Chromium; optimise only what they show; bundle budget in CI.
6. **Testing** (Phase 6, but regression tests are written with every item above): real-browser integration tests for canvas, workers and OCR (ENG-01), Firefox and WebKit (ENG-04), axe (ENG-07), V2-12, assertion timeouts reduced to defaults with explicit OCR waits.
7. **CI/CD and release** (Phase 7): SEC-02, SEC-01, H5, tools into the lockfile, job timeouts, Dependabot, release and rollback notes, licence (V2-15, owner decision).

Each item follows the V2 workflow: acceptance criteria and tests first, smallest cohesive change, measured accuracy and performance, documentation and this register updated.

## 10. Case-study metrics to track

| Metric                                    | Baseline (526be78)                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| Strict recall / precision                 | 87.0 % / 87.0 % (38 cases)                                                          |
| Lenient recall / precision                | 89.1 % / 89.1 %                                                                     |
| Control false alarms                      | 1                                                                                   |
| Unit tests / E2E journeys                 | 307 / 18 (Chromium only)                                                            |
| Line coverage: core / image / OCR / store | 98.5 / 64.9 / 41.5 / 64.7 %                                                         |
| Initial JavaScript (gzipped)              | 218 KB (budget 250 KB, unenforced)                                                  |
| Matching, 800 × 800 items                 | 210 ms (Node)                                                                       |
| End-to-end, 1280 × 800 pair               | 2.85 s median                                                                       |
| Confirmed defects open                    | 15 (V2-01 to V2-15)                                                                 |
| Quality gates enforced in CI              | format, lint, types, dead code, duplication, unit, E2E, accuracy (deploy not gated) |
