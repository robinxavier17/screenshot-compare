# Implementation audit and next-phase readiness

|              |                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date         | 10 December 2026                                                                                                                                                                                                                                                                                                                                                                        |
| Code audited | `main` at `ee299c7` (merge of pull request #3), the code deployed to the live site. Confirmed identical, file for file, to the working copy every check ran on (only git-ignored files differ)                                                                                                                                                                                          |
| Roles        | Independent senior solution architect, SDET, product owner and security engineer, at the product owner's request                                                                                                                                                                                                                                                                        |
| Method       | Every document read; every backlog item and requirement checked against source, tests and, where it matters, the running production build. Every check below was run during this audit; nothing is copied from earlier reports                                                                                                                                                          |
| Scope note   | The request mentions a master backlog for Phases 0–8. The repository defines Phases 0–5 only ([roadmap](IMPLEMENTATION_ROADMAP.md)); no Phase 6–8, MCP server, business-rules engine or SDK appears in any project document. Every item that exists is audited; the capabilities named in the request are assessed for architectural readiness in §6 and proposed for the roadmap in §8 |

## 1. Summary

- **Current phase: Phase 1 (Trustworthy results).** All six planned items and the two added ones are implemented. All three exit criteria are met: the accuracy gate ran green in GitHub CI on 10 December 2026, and the code is merged into `main` and deployed.
- **Phase 1 is not genuinely complete.** This audit found one new defect against Phase 1's own goal ("a result never looks cleaner than the evidence"): **swapping two prices between rows is reported as "No text differences found." with no listed change** (A1, high). Release-blocking for content and price reviews.
- **Every quality check passes:** 259 unit and integration tests, 17 E2E tests, build, lint (0 warnings), types, formatting, no unused code, no duplication, 0 vulnerabilities, and an accuracy gate identical to baseline.
- **Accuracy is unchanged since Phase 0 on the original 26 cases** (strict recall 63.9 %, precision 50.0 %). Phase 1 was about honest results, not accuracy. Phase 2's targets (≥ 90 %) are far away.
- **Other new findings:** JPEG recompression of an unchanged page produces 1 text and 2 Visual false alarms (A2, medium). Identical repeated rows are reported at the wrong row (A3, medium). There is no version in the JSON export format and no contract tests (A4, medium, a prerequisite for CI use). Several documents are stale (A8).
- **Recommendation:** close Phase 1 with one fix (REL-07, A1) and the documentation corrections, then start **Phase 2 (comparison accuracy)**. Bring forward three foundations needed by every later capability: a headless comparison function, a versioned result schema with contract tests, and Node adapters. Details in §8.

## 2. Quality checks run

Cloud Linux container, 2 vCPU, Node 22, headless Chromium (Playwright). Clean build (`out/`, `.next/`, coverage and test output removed first).

| Check                    | Command                                                        | Result                                                                                                                                        | Phase 0 baseline    |
| ------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Formatting               | `npm run format:check`                                         | Pass                                                                                                                                          | Not in CI then      |
| Linting                  | `npm run lint` (0 warnings allowed)                            | Pass                                                                                                                                          | Pass                |
| Type checking            | `npm run typecheck`                                            | Pass                                                                                                                                          | Pass                |
| Unused code              | `npm run deadcode` (knip 6.55.0)                               | Pass, 0 findings                                                                                                                              | 0 findings          |
| Duplication              | `npm run duplication` (jscpd 4.3.0, fails on any clone)        | Pass, 0 clones                                                                                                                                | 0 %                 |
| Unit and integration     | `npm run test:coverage`                                        | **259 passed**, 16 files                                                                                                                      | 95 tests at Phase 0 |
| Contract tests           | —                                                              | **None exist.** The exporter unit tests check fields, but no versioned schema or contract suite exists (A4)                                   | —                   |
| E2E (real OCR, Chromium) | `npm run test:e2e`                                             | **17 passed**, 0 flaky                                                                                                                        | 11 tests            |
| Production build         | `npm run build`                                                | Pass                                                                                                                                          | Pass                |
| Accuracy                 | `npm run accuracy -- --repeat 2`, then `npm run accuracy:gate` | Gate passed; identical to the REL-06 baseline in all 34 cases; deterministic                                                                  | 26 cases            |
| Matching benchmark       | `npm run bench`, twice                                         | 9.4× and 9.3× (300 items), 10.2× and 8.2× (800 items); same matches                                                                           | 9.5–10.5×           |
| First-load size          | gzipped JS referenced by `index.html`                          | 215.0 KB (budget 250 KB)                                                                                                                      | 215 KB              |
| Dependency security      | `npm audit` (all and production only)                          | 0 vulnerabilities                                                                                                                             | 0                   |
| Outdated dependencies    | `npm outdated`                                                 | 9 behind: patch releases (Next 16.5.1, Tailwind 4.3.5, fonts, TanStack Virtual) and majors (TypeScript 7, @types/node 26)                     | —                   |
| GitHub CI                | GitHub Actions page                                            | Every run since the push is green: CI on the feature branch, on the five pull requests and on `main` after each merge; both deploys succeeded | —                   |
| Accessibility (axe)      | —                                                              | **Not run**: no automated check exists (ENG-07)                                                                                               | —                   |
| Firefox, WebKit          | —                                                              | **Not run**: Chromium only (ENG-04)                                                                                                           | —                   |

Coverage (lines): `lib/core` 100 %, `lib/export` 100 %, `lib/view` 100 %, `store/slices` 90.1 %, `store` (hooks and derivations) 64.4 %, `lib/image` 63.7 %, `lib/ocr` 42.3 %; all files 80.3 %.

## 3. Quality assessment

### 3.1 Comparison and OCR matching accuracy

From today's accuracy run (34 cases, 41 expected changes):

| Measure                    | Today                     | Phase 0 (26 cases) | Phase 2 target  |
| -------------------------- | ------------------------- | ------------------ | --------------- |
| Strict recall / precision  | 68.3 % / 54.9 %           | 63.9 % / 50.0 %    | ≥ 90 % / ≥ 90 % |
| Same 26 cases as Phase 0   | 63.9 % / 23 of 36 found   | 63.9 % / 23 of 36  | —               |
| Lenient recall / precision | 87.8 % / 86.3 %           | 86.1 % / 84.8 %    | ≥ 95 %          |
| Control false alarms       | 1 (`control-colour-only`) | 1                  | 0               |
| Cases fully correct        | 24 of 34                  | 16 of 26           | ≥ 24 of 26      |

Where strict accuracy is lost (case by case):

| Category                                                          | Cases | Strict recall | Strict precision | Cause                                                                                              |
| ----------------------------------------------------------------- | ----- | ------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| Word edits                                                        | 3     | 0 %           | 0 %              | Edits below 75 % similarity become Removed + Added (ACC-01); a bordered button isn't read (ACC-04) |
| Low contrast                                                      | 1     | 0 %           | 0 %              | OCR misreads: 6 false alarms (ACC-04)                                                              |
| Dense page                                                        | 2     | 58.3 %        | 46.7 %           | Edits become Removed + Added; split lines                                                          |
| Light on dark, fonts                                              | 4     | 50 %          | 33.3 %           | OCR differences on dark buttons and monospace text                                                 |
| Subtle (case, punctuation)                                        | 4     | 50 %          | 100 %            | Ignored by default; now shown as Visual changes; ACC-02 (b) "Minor" decided, not built             |
| Numbers, strict numbers, added/removed, small text, HiDPI, shifts | 18    | 100 %         | 100 %            | —                                                                                                  |

### 3.2 Numeric and punctuation detection

Verified in code (`lib/core/numeric.ts`), unit tests (41 in `numeric.test.ts`, 27 strict-number pipeline integration tests), five corpus cases (all found) and an E2E test. Probed today through the pipeline: `1.5%` → `1.6%`, `1,000` → `1.000` and `10` → `10.0` are all reported as Changed with "Number changed". Known and documented limitation: numbers that differ only by spacing are not distinguished (`numeric.test.ts`, "documents the known limitation").

### 3.3 False positives and false negatives (probed in the production build)

| Probe                                                                       | Result                                                                                 | Verdict                          |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------- |
| **Two prices swapped between rows** (Basic £10 ↔ Pro £20, a rendered table) | "No text differences found." No listed change; pixel figure "<0.1 % of pixels changed" | **False negative (A1, high)**    |
| Middle row of five identical rows removed (pipeline)                        | Reported as Removed at the **last** row                                                | **Wrong location (A3, medium)**  |
| Unchanged page recompressed as JPEG (quality 75)                            | "1 text difference and 2 visual changes found."                                        | **False positives (A2, medium)** |
| Unchanged page moved 1–3 px                                                 | "No differences found." (aligned)                                                      | Correct (REL-06)                 |
| Page moved 40 px                                                            | Warning; Visual changes not listed                                                     | Correct, incomplete by design    |
| Colour-only change                                                          | "Pixels identical"; 1 OCR false alarm                                                  | Known miss (REL-04)              |
| One of five identical prices changed                                        | Changed at the right row, "Number changed"                                             | Correct                          |
| A button label OCR can't read changed                                       | "1 visual change found." (Unread)                                                      | Correct                          |

### 3.4 Full-resolution image processing

- OCR reads every screenshot at full resolution; images narrower than 1,800 px are upscaled 2× first.
- The pixel layer is **not** full resolution: it is limited to 1,200 × 8,000 px. On a 2560 px screenshot, a change smaller than about 4 layer px (2 × 2 source px) is counted in the pixel share but not listed. Since REL-06 the headline then says "No text differences found.", not "No differences found.", so the result is honest but the change isn't located. This is a design trade-off for speed, not a defect.
- Input limits: 20 MB, 50 million scaled pixels, 16,384 px scaled width. Probed: a 4000 × 13,000 image is rejected with a clear message, and a corrupt PNG gives "The source image could not be decoded." Neither path has an automated test (A5).

### 3.5 Performance and memory

| Input                        | Today (median, first run)    | Phase 0 record | Note                                                                                                               |
| ---------------------------- | ---------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1280 × 800 (24 cases)        | 2.85 s                       | 2.61 s         | The same-machine A/B in the Phase 1 review found no difference (2.84–2.88 s both builds); the gap is machine drift |
| 2560 × 1600                  | 3.9 s                        | 3.4 s, 2.9 s   | Varies run to run                                                                                                  |
| 1280 × 3200                  | 8.9 s                        | 7.9 s, 7.4 s   | Inconclusive in the Phase 1 review; the measured extra pixel work is about 30 ms                                   |
| 2560 × 12,800 (33 MP), probe | 23.5 s; 6 of 6 changes found | —              | Works; no budget defined (ENG-08)                                                                                  |

- Memory: the main-thread JavaScript heap peaked at 5–12 MB in every probe, including the 33 MP pair. That excludes the OCR workers, image bitmaps and canvases, so **total memory is not measured** (A6).
- Responsiveness: OCR and the pixel diff run in workers. Classifying Visual changes runs on the main thread: 2.6 ms for 500 rows in normal use, 23 ms for 16,700 regions, which are capped at 200 rows.

### 3.6 Error handling and recovery

- Load errors (not an image, too large, undecodable) give readable messages. Probed today.
- An OCR failure ends in the error state; a pixel-layer failure is a visible warning and is recorded in exports (REL-01, tested in E2E).
- Stale work: a new input supersedes older OCR runs, checked between passes (`isStale`). A strip already being read runs to completion. **There is no user-facing Cancel.** Workers are terminated on reset or a language change.
- Not handled: running out of memory on very large inputs. Not tested (A6).

### 3.7 UI and UX consistency

The headline, status tones (info, warning, error) and completeness notes now follow one rule set (ADR-0007). Visual changes use the same cards, filters, keyboard review and exports as text changes. Gaps:

- The alignment offset appears only in the pixel figure.
- Search for a Visual change uses its label ("visual", "unread", "same text"), which users may not guess.
- No automated accessibility check exists (ENG-07).

Not assessed: visual design review on real devices.

### 3.8 Security and privacy

| Control                   | State                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Screenshots stay local    | Verified by the privacy E2E test (no request leaves the origin)                                    |
| Content-Security-Policy   | **None** (SEC-01, Phase 2): privacy is enforced by code, not the browser                           |
| Non-English OCR models    | Downloaded from jsDelivr on choice, without an integrity check (documented in SECURITY_PRIVACY.md) |
| CI token permissions      | `ci.yml` has no `permissions:` block, so the default token permissions apply (SEC-02)              |
| Action pinning            | Actions pinned to major tags (`@v5`, `@v7`), not commit SHAs (SEC-02)                              |
| Tools fetched at run time | `knip@6.55.0`, `jscpd@4.3.0` and `serve@14` via `npx` (versions pinned; `serve` to its major only) |
| Dependencies              | 0 known vulnerabilities; 9 dependencies in production use                                          |

### 3.9 Backward compatibility

- JSON export: Phase 1 only **added** fields (`numberChanged`, `visual`, `completeness`, `summary.pixelOffset`) and one status value (`visual`), all listed in the changelog. Nothing was removed.
- But the JSON has **no format version**. A consumer can't tell the shapes apart, and no contract test protects them (A4).
- The headline wording changed ("…visual changes found."). Scripts that matched "differences found" needed updating; the E2E tests did.
- The live site was updated on 10 December 2026, and nothing persists between sessions, so there is no stored data to migrate.

### 3.10 Maintainability, technical debt, duplicate and unused code

- No duplication, no unused code or exports, no `any`, no `@ts-ignore`. Seven `eslint-disable` comments, each with a reason.
- **Debt 1: orchestration in hooks.** The end-to-end comparison (load → OCR → pixel layer → compare → Visual changes → completeness) is spread across the Zustand session slice (`store/slices/session.ts`) and React hooks (`store/selectors.ts`). Its parts are pure, but there's no single headless function. This blocks a CLI, an SDK, batches and an MCP server (§6).
- **Debt 2: `lib/image/pixels.ts`** (513 lines) mixes geometry, alignment, diffing and masks. Splitting alignment into its own module would help Phase 2 (REL-04, REL-05).
- **Debt 3:** adapter and hook coverage is low (`lib/ocr` 42 %, `lib/image` 64 %, `store` hooks 64 %; ENG-01).
- Dependency management: lean (9 runtime dependencies), lockfile committed, 9 updates available (A7). ENG-05 not started.

## 4. Test quality

The tests mostly assert behaviour, not just coverage:

- E2E tests check exact statuses, word-level `del`/`ins` text, exact headlines and the JSON content.
- Unit tests check exact objects.
- Corpus cases encode the expected change.

Weak assertions found are few: the summary and pixel figure checked by pattern (`/\d+% matched/`), and the example's change total read from the page rather than pinned.

| Scenario                   | Coverage today                                                                                   | Gap                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| False-positive suppression | Pixel verification (unit, corpus controls), strict numbers vs pixel identity, alignment controls | **No compression or font-rendering control** (A2)                         |
| Missed genuine differences | Corpus: 41 expected changes                                                                      | **No reordered content** (A1); no repeated-row location check (A3)        |
| Small numerical changes    | 41 numeric and 27 pipeline unit tests, 5 corpus cases, E2E                                       | Spacing-only digits (documented limitation)                               |
| Repeated text elements     | One unit test ("nearest of several identical candidates")                                        | No corpus case; rows removed among duplicates are mislocated (A3)         |
| Image alignment            | Unit (offsets, fractional, redraw check), corpus (1 px, 2 px, 40 px, 60 px)                      | Horizontal offsets untested (REL-05)                                      |
| Large screenshots          | Unit geometry for 1,200 × 20,000; corpus 1280 × 3200                                             | **No E2E or corpus case above 4 MP**; probe today: 33 MP works in 23.5 s  |
| OCR failures               | Unit (session: failure, stale run)                                                               | No E2E (can't be triggered without a fault hook)                          |
| Comparison cancellation    | Unit (stale runs discarded)                                                                      | **No user cancel exists**; mid-strip work isn't interrupted               |
| Incomplete results         | Unit + E2E: pixel failure, empty side, page shift, taller Before, capped list                    | —                                                                         |
| Memory limits              | None                                                                                             | **Not measured or tested** (A6)                                           |
| Invalid inputs             | E2E: non-image file                                                                              | **No test for oversize, corrupt, zero-size, paste or drag-and-drop** (A5) |

## 5. Implementation scorecard

### 5.1 Backlog items

Status key: **Verified** = fully implemented and verified · **Under-tested** = implemented but insufficiently tested · **Partial** · **Not implemented** · **Blocked** · **Refactor** = requires refactoring.

| ID     | Feature                                     | Priority | Implementation                   | Test status                       | Supporting source files                                                        | Known limitations                                                                       | Outstanding work            | Dependencies                                       | Next action                                   |
| ------ | ------------------------------------------- | -------- | -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------- | --------------------------------------------- |
| REL-01 | Surface degraded comparisons                | P0       | Verified                         | Unit + E2E                        | `lib/core/completeness.ts`, `store/derive.ts`, `store/slices/session.ts`       | OCR failure is all-or-nothing                                                           | —                           | —                                                  | None                                          |
| FR-103 | Strict numeric validation                   | P0       | Verified                         | Unit (41 + 27) + corpus (5) + E2E | `lib/core/numeric.ts`, `lib/core/pipeline.ts`                                  | Spacing-only digit differences                                                          | —                           | —                                                  | None                                          |
| REL-02 | Flag areas OCR couldn't read                | P0       | Verified                         | Unit + corpus + E2E               | `lib/core/grid.ts`, `lib/core/visual.ts`, `lib/image/pixels.ts`                | Words of unread areas unknown                                                           | —                           | ACC-04                                             | None                                          |
| REL-03 | Count and list pixel-only changes           | P0       | **Refactor**                     | Unit + corpus + E2E               | `lib/core/visual.ts`, `store/derive.ts`                                        | **A moved Same row explains its own pixel change, so reordered content is hidden (A1)** | REL-07                      | —                                                  | REL-07                                        |
| REL-06 | Review fixes for REL-02 + REL-03            | P0       | Verified                         | Unit + corpus + E2E + probes      | `lib/image/pixels.ts`, `lib/core/visual.ts`, `lib/core/grid.ts`                | Vertical alignment only, ±3 px                                                          | —                           | —                                                  | None                                          |
| ACC-05 | Accuracy gate in CI                         | P0       | Verified                         | Unit (10) + green in GitHub CI    | `benchmarks/accuracy/gate*.mjs`, `thresholds.json`, `.github/workflows/ci.yml` | Corpus is synthetic (ACC-06)                                                            | —                           | —                                                  | None                                          |
| ENG-02 | CI parity                                   | P0       | Verified                         | `verify` and CI green             | `package.json`, `.github/workflows/ci.yml`                                     | Tools fetched with `npx` at run time                                                    | —                           | —                                                  | None                                          |
| ENG-03 | README accuracy                             | P3       | Partial                          | Re-measured                       | `README.md`                                                                    | The benchmark range "9.8–10.3×" is narrower than observed today (8.2–10.2×)             | Widen the range             | —                                                  | Doc fix (A8)                                  |
| ACC-01 | Position-aware matching                     | P1       | Not implemented                  | —                                 | `lib/core/strategies.ts`                                                       | 8 of 13 strict misses at Phase 0                                                        | All                         | —                                                  | Phase 2, task 3                               |
| ACC-02 | Default text options ("Minor", decided (b)) | P1       | Not implemented                  | —                                 | `lib/core/text.ts`                                                             | Case and punctuation edits shown only as Visual                                         | All                         | ADR to write                                       | Phase 2, task 6                               |
| ACC-03 | Options recorded in exports                 | P1       | Not implemented                  | —                                 | `lib/export/index.ts`                                                          | FR-13 partial                                                                           | All                         | A4                                                 | Phase 2, task 5                               |
| ACC-04 | OCR robustness (bordered, low contrast)     | P1       | Not implemented                  | —                                 | `lib/ocr/*`                                                                    | 6 false alarms on low contrast                                                          | All                         | —                                                  | Phase 2                                       |
| REL-04 | Colour tolerance                            | P1       | Not implemented                  | Known miss in harness             | `lib/image/pixels.ts`                                                          | Colour-only changes read as identical                                                   | All                         | —                                                  | Phase 2, task 7                               |
| REL-05 | Alignment for larger and horizontal shifts  | P1       | Partial (±3 px vertical, REL-06) | Unit + corpus                     | `lib/image/pixels.ts`                                                          | Whole-page shifts flagged, not compared; knock-on rows                                  | Larger and horizontal moves | —                                                  | Phase 2                                       |
| ACC-06 | Grow the corpus                             | P1       | **Blocked**                      | —                                 | `benchmarks/accuracy/cases.mjs`                                                | Synthetic, English, Chromium                                                            | All                         | PO decision on corpus sources (open since Phase 0) | Decide sources                                |
| SEC-01 | Content-Security-Policy                     | P1       | Not implemented                  | —                                 | `app/layout.tsx`, `next.config.ts`                                             | —                                                                                       | All                         | —                                                  | Phase 2, task 8                               |
| SEC-02 | CI token permissions, pinned actions        | P1       | Not implemented                  | —                                 | `.github/workflows/*.yml`                                                      | Default permissions; tag pinning                                                        | All                         | —                                                  | Phase 2, task 8                               |
| ENG-01 | Adapter and hook coverage                   | P1       | Not implemented                  | 42–64 % today                     | `lib/ocr`, `lib/image`, `store/selectors.ts`                                   | —                                                                                       | All                         | —                                                  | Phase 2, task 9                               |
| ENG-06 | Lint rule for layer boundaries              | P1       | Not implemented                  | —                                 | `eslint.config.mjs`                                                            | —                                                                                       | All                         | —                                                  | Phase 3                                       |
| VRT-01 | Node adapters and shared orchestration      | P2       | Not implemented                  | —                                 | —                                                                              | Orchestration in hooks (§3.10)                                                          | All                         | ADR-0005 (Proposed)                                | Bring the headless function forward (task 10) |
| VRT-02 | CLI                                         | P2       | **Blocked**                      | —                                 | —                                                                              | —                                                                                       | All                         | VRT-01, A4                                         | Phase 3                                       |
| VRT-06 | Save and reopen a review session            | P2       | Not implemented                  | —                                 | —                                                                              | Review keys are stable (good basis)                                                     | All                         | A4                                                 | Phase 3                                       |
| VRT-03 | Baselines                                   | P2       | **Blocked**                      | —                                 | —                                                                              | —                                                                                       | All                         | VRT-02                                             | Phase 4                                       |
| VRT-04 | Batch comparison                            | P2       | **Blocked**                      | —                                 | —                                                                              | —                                                                                       | All                         | VRT-01                                             | Phase 4                                       |
| VRT-05 | GitHub Action                               | P2       | **Blocked**                      | —                                 | —                                                                              | —                                                                                       | All                         | VRT-02                                             | Phase 4                                       |
| ENG-04 | Firefox and WebKit                          | P2       | Not implemented                  | Chromium only                     | `playwright.config.ts`                                                         | —                                                                                       | All                         | —                                                  | Phase 5                                       |
| ENG-07 | Automated accessibility checks              | P2       | Not implemented                  | —                                 | —                                                                              | Manual measures only                                                                    | All                         | —                                                  | Phase 5                                       |
| ENG-08 | Tall pages, batches, memory                 | P3       | Not implemented                  | Probe: 33 MP in 23.5 s            | —                                                                              | Total memory unmeasured (A6)                                                            | All                         | —                                                  | Phase 5; measure earlier                      |
| ENG-05 | Dependency updates                          | P3       | Not implemented                  | `npm outdated`: 9                 | `package.json`                                                                 | —                                                                                       | Patch updates               | —                                                  | Any phase (A7)                                |

### 5.2 Requirements

| ID           | Requirement                                  | Verified state                    | Evidence today                                                                               |
| ------------ | -------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- |
| FR-01        | Load by picker, drag and drop, or paste      | Under-tested                      | Picker in E2E; drop and paste implemented (`EmptyState.tsx`, `useShortcuts.ts`) but untested |
| FR-02        | Reject non-images and oversized images       | Under-tested                      | Non-image in E2E; oversize and corrupt work (probed) but untested                            |
| FR-03        | Example pair                                 | Verified                          | E2E                                                                                          |
| FR-10        | OCR on the device                            | Verified                          | E2E, corpus                                                                                  |
| FR-11        | Same, Changed, Removed, Added with word diff | Partial                           | Edits under 75 % similarity are split; reorders hidden (A1)                                  |
| FR-12        | In-place edit as one Changed                 | Not implemented                   | ACC-01                                                                                       |
| FR-13        | Ignore options, visible in exports           | Partial                           | Options work; exports don't record them                                                      |
| FR-14        | Suppress OCR misreads with identical pixels  | Verified                          | Unit, corpus                                                                                 |
| FR-15        | Light text on dark                           | Partial                           | `render-light-on-dark` found; `render-button-on-dark` missed                                 |
| FR-16        | 12 languages; English offline                | Under-tested                      | English verified; other languages need the CDN and have no test                              |
| FR-17        | Tell the user about unreadable changed areas | Verified                          | Unit, corpus, E2E                                                                            |
| FR-103       | Strict numbers                               | Verified                          | Unit, corpus, E2E, probes                                                                    |
| FR-20        | Pixel layer and share                        | Verified                          | E2E                                                                                          |
| FR-21        | Pixel-only changes as reviewable items       | Refactor                          | Hidden when content is reordered (A1)                                                        |
| FR-22        | Small colour changes, configurable tolerance | Not implemented                   | REL-04                                                                                       |
| FR-23        | Different sizes, shifted content             | Partial                           | ±3 px vertical aligned; larger shifts flagged; taller Before flagged                         |
| FR-24        | Views, linked zoom and scroll                | Verified                          | E2E (stacked, swipe, blend); linked zoom unit-tested                                         |
| FR-25        | Ignore areas                                 | Verified                          | E2E                                                                                          |
| FR-30, FR-31 | Keyboard review; filters                     | Verified                          | E2E                                                                                          |
| FR-32        | Exports                                      | Verified (format unversioned, A4) | Unit + E2E                                                                                   |
| FR-33        | Save and reopen a session                    | Not implemented                   | VRT-06                                                                                       |
| FR-40–43     | CLI, baselines, batches, Action              | Not implemented                   | Phases 3–4                                                                                   |
| NFR-01       | Nothing leaves the device                    | Verified                          | Privacy E2E                                                                                  |
| NFR-02       | Privacy enforced by the browser              | Not implemented                   | SEC-01                                                                                       |
| NFR-03       | Honest results                               | Partial                           | All degraded paths tested; A1 makes a changed page look clean                                |
| NFR-04       | Determinism                                  | Verified on one machine and in CI | Two identical runs; CI gate green                                                            |
| NFR-05       | Accuracy measured and gated                  | Verified                          | Gate green locally and in CI                                                                 |
| NFR-06       | Under 4 s for 1280 × 800                     | Verified (container)              | 2.85 s median                                                                                |
| NFR-07       | Under 250 KB first load                      | Verified                          | 215.0 KB                                                                                     |
| NFR-08       | Accessibility, automated WCAG checks         | Partial                           | Manual only                                                                                  |
| NFR-09       | Four browsers                                | Partial                           | Chromium only                                                                                |
| NFR-10       | Quality gates in CI                          | Verified                          | CI green with every gate                                                                     |

## 6. Architectural readiness

| Capability                          | Ready? | What exists                                                                                        | Foundations needed first                                                                                                                                                                                                                      |
| ----------------------------------- | ------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intelligent visual change detection | Partly | Pure change grid and classification (`grid.ts`, `visual.ts`); alignment ±3 px; completeness record | Perceptual colour difference (REL-04), alignment beyond 3 px (REL-05), row-aware explanation (REL-07), region categories (icon, colour, layout) as a typed field. Anything AI-assisted must stay secondary and labelled (product principle 3) |
| Batch comparison                    | No     | Pure pipeline per pair                                                                             | **A headless comparison function** (load → OCR → pixels → compare → Visual → completeness) outside React and Zustand; memory budget (A6)                                                                                                      |
| Local project persistence           | Partly | Stable review keys; JSON export                                                                    | **A versioned result schema** (A4); session file format (VRT-06)                                                                                                                                                                              |
| Baseline management                 | No     | —                                                                                                  | CLI (VRT-02), versioned schema, a storage layout decision (ADR)                                                                                                                                                                               |
| Reusable SDK                        | Partly | `lib/core` and `lib/export` are runtime-neutral and fully tested                                   | Headless function; Node adapters for decoding, OCR and pixels (ADR-0005, Proposed); a defined public API; versioned schema; layer-boundary lint (ENG-06)                                                                                      |
| CLI                                 | No     | —                                                                                                  | SDK foundations above; JUnit output; exit codes from the completeness record                                                                                                                                                                  |
| Playwright integration              | No     | —                                                                                                  | SDK or CLI; a matcher or fixture API design                                                                                                                                                                                                   |
| Business rules                      | No     | Options (ignore case, punctuation, numbers), ignore areas, strategy registry (ADR-0003)            | A rules model applied after matching, with rule IDs in results (for example "prices must not change", "this region may change"); deterministic and testable; ADR                                                                              |
| MCP server                          | No     | —                                                                                                  | SDK and versioned schema. Sending results to an AI client means data leaves the comparison engine: requires an explicit privacy decision (ADR) under the project rule "do not transmit screenshots externally without approval"               |

**Foundational changes required before any of these:**

1. **A headless comparison function** in `lib/core` with injected adapters, used by the store, so the browser app and any CLI, SDK, batch or MCP server share one engine (part of VRT-01).
2. **A versioned result schema** with contract tests (A4).
3. **Node adapters** (ADR-0005).
4. **Row-aware matching and explanation** (A1, ACC-01), so that results are trustworthy enough to gate CI.

None of these is a product feature. 1 and 2 are small refactors with high leverage.

## 7. Findings

| ID  | Severity                                                | Finding                                                                                                                                                                                                                             | Evidence                                                                                                                                                           | Recommended fix                                                                           |
| --- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| A1  | **High, release-blocking for price and content review** | Content swapped between rows (two prices) is not reported: "No text differences found.", no listed change                                                                                                                           | Rendered table probe in the production build; pipeline probe; cause: text-only matching, and a moved Same row explains its own pixel region (`lib/core/visual.ts`) | REL-07 (§8, task 1)                                                                       |
| A2  | Medium                                                  | JPEG recompression of an unchanged page: 1 text and 2 Visual false alarms                                                                                                                                                           | Probe (quality 75)                                                                                                                                                 | ACC-07: compression and rendering-noise controls, then tolerance work with REL-04         |
| A3  | Medium                                                  | Among identical repeated rows, a removal is reported at the wrong row                                                                                                                                                               | Pipeline probe: middle row removed → Removed at the last row                                                                                                       | Position-aware matching (ACC-01) with a repeated-rows corpus case                         |
| A4  | Medium (prerequisite for CI use)                        | No version in the JSON export format; no contract tests                                                                                                                                                                             | `lib/export/index.ts`                                                                                                                                              | ENG-09: `formatVersion`, a JSON Schema, contract tests; record options (ACC-03)           |
| A5  | Low                                                     | Paste, drag and drop, oversize and corrupt inputs work but are untested                                                                                                                                                             | Probes; test search                                                                                                                                                | Add E2E cases (task 9)                                                                    |
| A6  | Low                                                     | Total memory (workers, bitmaps, canvases) never measured; no memory budget                                                                                                                                                          | Probes measure only the main-thread heap (≤ 12 MB)                                                                                                                 | Measure with CDP process metrics on 4, 16 and 33 MP pairs; set a budget (ENG-08, earlier) |
| A7  | Low                                                     | 9 dependencies behind (patch releases; TypeScript 7 and @types/node 26 are majors)                                                                                                                                                  | `npm outdated`                                                                                                                                                     | Patch updates now (ENG-05); majors after review                                           |
| A8  | Low                                                     | Stale documents: statuses still "awaiting the first CI run" (NFR-05, NFR-10, ACC-05, ENG-02); ADR-0006 says the CI gate is Proposed; the Phase 1 report and status say "no merge, no deployment"; README benchmark range too narrow | Document review                                                                                                                                                    | Corrected in this audit (§9)                                                              |
| A9  | Low                                                     | No user-facing Cancel; a superseded OCR strip runs to completion                                                                                                                                                                    | `lib/ocr/tesseract.ts`, `store/slices/session.ts`                                                                                                                  | Cancel button that terminates the OCR workers (Phase 5 or with batches)                   |
| A10 | Info                                                    | The pixel layer is capped at 1,200 px wide; changes under about 2 × 2 source px on wide screenshots are counted but not located                                                                                                     | `layerGeometry`                                                                                                                                                    | Accept; reconsider with batch performance work                                            |

## 8. Next implementation plan

**Current phase:** Phase 1, all items implemented, exit criteria met, merged and deployed.

**Is Phase 1 genuinely complete?** No. A1 breaks the phase goal on a realistic input. Close it with REL-07, which is small and contained in `lib/core`, then put Phase 1 up for approval.

**Outstanding P0 issues:** A1 (REL-07). All earlier P0 backlog items are done.

**Release-blocking defects:** A1, for anyone relying on the tool to catch price or content swaps. Nothing else blocks.

**Recommended next phase:** Phase 2, comparison accuracy (strict recall and precision ≥ 90 %, 0 control false alarms), with tasks 4 and 10 added because every later phase depends on them.

### The next 10 tasks

1. **REL-07: Report reordered content** (P0, Phase 1 close-out). A row whose text matched a different row's position is reported, and a moved Same row only explains pixel regions when its whole block moved.
   - Unit: in a table of three rows, swapping the prices of rows 1 and 2 reports two changes (Changed, or a new status "Moved" if the ADR chooses it), each at the right row.
   - A consistent block move (a page shift, or rows moved up after a removal) still produces no extra rows.
   - Corpus: a new case `struct-swapped-values` (prices swapped) is found; no existing case gets worse; the gate passes.
   - The headline is never "No text differences found." for a swap.
   - ADR for the chosen model ("Moved" status or Changed with position context).
2. **DOC-01: Record the verified state** (P0, docs). Done in this audit (§9): statuses, ADR-0006, Phase 1 report, README range. Accept when the product owner has reviewed this audit.
3. **ACC-01: Position-aware matching** (P1). The acceptance criteria are in the backlog, plus:
   - a corpus case for removal among identical repeated rows, reported at the right row (A3);
   - strict recall rises with no new control false alarms.
4. **ENG-09 + ACC-03: Versioned result schema and contract tests** (P1, foundation).
   - JSON gains `formatVersion` and the active options.
   - A JSON Schema file lives in the repository.
   - A contract test validates every exporter fixture against it.
   - Every later shape change bumps the version, with a changelog entry.
5. **ACC-07: Compression and rendering-noise controls** (P1).
   - New controls: JPEG at quality 75 and 90, and a font-hinting difference.
   - The false alarms are measured, then reduced to 0 on these controls (with REL-04's tolerance work), with no loss of recall.
6. **ACC-02: "Minor" changes for case and punctuation** (P1, decided (b)).
   - ADR written.
   - Case-only and punctuation-only edits are listed as Minor (text rows, not Visual).
   - `subtle-case` and `subtle-punctuation` are found strictly.
   - Exports carry the new label.
7. **REL-04: Colour tolerance** (P1).
   - `control-colour-only` reports a same-text Visual change; its known miss becomes a pass.
   - Tolerance is configurable and recorded in exports.
   - No new false alarms on the nudge or JPEG controls.
8. **SEC-01 + SEC-02: CSP and CI hardening** (P1).
   - A CSP that allows only the app's origin plus jsDelivr when a language is chosen; the privacy E2E asserts the header or meta tag.
   - Workflows declare least-privilege `permissions:`; actions are pinned to SHAs.
9. **ENG-01 + input tests: Adapter coverage and untested inputs** (P1).
   - `lib/ocr`, `lib/image` and `store` hooks reach ≥ 80 % lines.
   - E2E covers paste, drag and drop, an oversized image and a corrupt image.
   - Total memory is measured on 4, 16 and 33 MP pairs, and a budget is set in PERFORMANCE_BASELINE.md (A5, A6).
10. **ARC-01: A headless comparison function** (P1, foundation; first part of VRT-01).
    - `compareScreenshots(inputs, adapters, options)` lives in `lib/core` and returns the result plus completeness, with no React or Zustand.
    - The store and hooks use it.
    - All E2E tests and the accuracy gate pass unchanged.
    - A unit test runs it with fake adapters.

Then continue Phase 2 with ACC-04 and REL-05, and Phase 3 with VRT-01 (Node adapters), VRT-02 and VRT-06.

**Proposed for the roadmap (product-owner decision needed):** the capabilities in the request that the roadmap doesn't contain yet:

- intelligent region categories, after Phase 2;
- a business-rules engine, after the versioned schema;
- an SDK and Playwright integration, with Phase 3;
- an MCP server, after the SDK, with a privacy ADR.

They could become Phases 6–8 if the product owner wants them.

## 9. Resolution (11 December 2026)

The product owner approved the audit's recommendations: REL-07 as the last Phase 1 item; ACC-07, ENG-09 and ARC-01 into Phase 2; Phases 6–8 added to the roadmap. **A1 is fixed by REL-07** ([ADR-0008](adr/0008-reordered-content-matched-by-position.md)): the audit's rendered table now reads "2 differences found.", both prices at their rows, and the new corpus case `struct-swapped-values` passes. Evidence: [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#rel-07-reordered-content). The other findings remain scheduled as listed in §8.

## 10. Documentation updated by this audit

- This document.
- IMPLEMENTATION_STATUS.md: Phase 1 state (CI green, merged, deployed), audit findings, next tasks.
- BACKLOG.md: ACC-05 and ENG-02 Done; ENG-03 corrected; new proposed items REL-07, ACC-07, ENG-09, ARC-01.
- PRODUCT_REQUIREMENTS.md and REQUIREMENTS_TRACEABILITY.md: verified statuses (NFR-05 and NFR-10 Done; FR-21 and NFR-03 Partial because of A1; FR-01, FR-02 and FR-16 under-tested).
- ADR-0006: the CI gate is implemented.
- phase-reports/PHASE_1.md: CI result, merge, deployment and the audit.
- README.md: benchmark range.
- CHANGELOG.md: documentation entry.

No product code was changed by this audit.
