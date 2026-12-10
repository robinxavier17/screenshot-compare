# Test strategy

## Levels

| Level                     | Tool                                               | Location                     | What it proves                                                                                                                     | Runs in                                                                                    |
| ------------------------- | -------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Static                    | TypeScript (strict), ESLint, Prettier, knip, jscpd | whole repo                   | Types, lint rules, formatting, no unused code, no duplication                                                                      | `npm run verify` (types, lint), CI (types, lint), manual (format, knip, jscpd): see ENG-02 |
| Unit                      | Vitest                                             | `tests/unit`                 | Pure logic: core pipeline, text, strategies, exporters, pixel routines, view maths, store slices and derivations, accuracy scoring | `npm test`, CI                                                                             |
| Component and integration | Vitest with fakes                                  | `tests/unit/session.test.ts` | Store flows with the image, OCR and pixel modules faked: loading, stale runs, failures, swap, caching                              | `npm test`, CI                                                                             |
| End-to-end                | Playwright (Chromium)                              | `tests/e2e`                  | Real OCR in a real browser against the production build: every user flow, exports, privacy                                         | `npm run test:e2e` (after build), CI                                                       |
| Accuracy                  | Playwright-driven harness                          | `benchmarks/accuracy`        | Comparison quality against labelled ground truth, by category, plus timing and determinism                                         | `npm run accuracy` (after build). CI gate planned (ACC-05).                                |
| Performance               | `benchmarks/matching.ts`, harness timings          | `benchmarks/`                | Matching speed, end-to-end time per pair                                                                                           | `npm run bench`, `npm run accuracy`                                                        |

## Accuracy

**Corpus.** `benchmarks/accuracy/cases.mjs` defines each case as two HTML pages and the expected changes. `npm run accuracy -- --render` renders them with Chromium into `fixtures/accuracy/<case>/{before,after}.png`, which are committed so the inputs don't depend on local fonts.

**Run.** `npm run build && npm run accuracy`. For each case the harness opens the production build, chooses both files as a user would, waits for the result, downloads the JSON export and scores it. Add `--repeat 2` to check determinism, and `--only <case-id>` to run one case.

**Scoring** (`benchmarks/accuracy/score.mjs`, unit-tested):

- An expected change is **found** when a reported change has the same status and contains the expected text on each side (case and spacing ignored).
- A reported change is **correct** when it accounts for at least one expected change. Otherwise it is a **false alarm**.
- **Strict recall** = found ÷ expected. **Strict precision** = correct ÷ reported.
- **Lenient** scoring also accepts an edit reported as a Removed row plus an Added row whose texts overlap the label. The reviewer still sees the change, only the label is wrong. Lenient recall and precision show how much of the strict gap is labelling rather than detection.
- **Control false alarms**: changes reported on cases where nothing changed.
- **Visual changes** (REL-02 + REL-03) are scored separately: rows with status `visual` are left out of the text metrics above, so those stay comparable with earlier baselines. A case's `expectVisual` lists the Visual kinds it must report; the three controls must report none. The harness re-exports until the pixel layer has finished (at most 10 s) so Visual rows are not missed, and prints a ✓ or ✗ per checked case (`summary.visualChecks`). A case may name the backlog item that will fix a Visual change the app can't see yet (`knownVisualMiss`); it is then reported as a known miss, not a pass or a failure. `expectStatus` is a pattern the status line must match (REL-06).

**Rules.**

- A new accuracy weakness gets a failing case first.
- A change to matching, grouping, OCR or pixel settings is accepted only with a harness run that shows no regression against the committed baseline.
- Accepted results are copied to `docs/baselines/accuracy-<date>.json`, with the app commit.

**Limits of the corpus** (to address in ACC-06): synthetic pages, one UI style, English only, mostly 1280 × 800 at 1×, Chromium rendering only.

## Quality gates per change

As required by the project instructions. Record actual results; never record a check as passed if it wasn't run.

| Gate                          | Command                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| Type checking                 | `npm run typecheck`                                                                         |
| Linting                       | `npm run lint`                                                                              |
| Formatting                    | `npx prettier --check .`                                                                    |
| Unit and integration          | `npm test` (`npm run test:coverage` for coverage)                                           |
| E2E                           | `npm run build && npm run test:e2e`                                                         |
| Accuracy (comparison changes) | `npm run build && npm run accuracy`                                                         |
| Production build              | `npm run build`                                                                             |
| Unused code and duplication   | `npm run deadcode`, `npx jscpd@4 --min-tokens 50 app components features lib store workers` |
| Security                      | `npm audit`, privacy E2E test                                                               |
| Performance (if relevant)     | `npm run bench`, harness timings, bundle size from the build                                |

## Coverage expectations

| Area                                  | Baseline (lines) | Expectation     |
| ------------------------------------- | ---------------- | --------------- |
| `lib/core`, `lib/export`, `lib/view`  | 100 %            | stay ≥ 95 %     |
| `store/slices`                        | 89.5 %           | ≥ 85 %          |
| `lib/image`, `lib/ocr`, `store` hooks | 50 %, 42 %, 61 % | ≥ 80 % (ENG-01) |

## Not yet covered

- Firefox and WebKit (ENG-04)
- automated accessibility checks (ENG-07)
- memory use and very large batches (ENG-08)
- visual snapshot tests of the app's own UI. Not planned: E2E asserts behaviour, and the README screenshots are regenerated deliberately.
