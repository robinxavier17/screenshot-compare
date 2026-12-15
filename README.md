# Screenshot Compare

**Find, review and report every text and visual change between two screenshots, entirely in the browser.**

Screenshot Compare reads the text in a Before and an After screenshot with OCR, matches it up, and shows what changed, disappeared or appeared, word by word, on both images. A pixel diff catches everything that isn't text. Reviewers step through changes with the keyboard, mark each one **Expected** or **Bug**, and export a report.

It's built for QA engineers, product owners, content and localisation reviewers, and anyone signing off a UI release. Screenshots never leave the device: the OCR engine ships with the app.

![Review screen: highlighted changes on both screenshots and the changes panel](docs/screenshot-compare.png)

| Start screen                        | Swipe view                          | Dark theme                        |
| ----------------------------------- | ----------------------------------- | --------------------------------- |
| ![Start](docs/screenshot-start.png) | ![Swipe](docs/screenshot-swipe.png) | ![Dark](docs/screenshot-dark.png) |

## Features

**Comparison**

- OCR text diff: Same, Changed, Removed and Added, with a word-level diff (`Copyright ~~2019~~ → 2026`) highlighted on both screenshots.
- Pixel diff layer that tints every changed pixel, including non-text changes such as colours, borders and icons, plus the share of pixels changed.
- **Visual changes**: areas whose pixels changed but no text change explains them are listed as reviewable items, either where OCR read no text ("Unread change") or where the text reads the same but looks different ("Same text, pixels differ"), and counted in the headline. Screenshots captured 1–3 px apart vertically are aligned first. When the whole page moved further, or Before is taller than After, the result is marked incomplete instead of listing false changes.
- **Side by side** or **Stacked** layouts, chosen automatically from the screenshots' shape (wide pages stack, phone screens sit side by side). Screenshots open fitted to the viewer.
- **Swipe** and **Blend** views that overlay Before on After.
- Fewer false alarms:
  - _Pixel-verified OCR_: if OCR reads identical pixels differently (`0` vs `O`), the pair is reported as Same.
  - _Ignore case, punctuation and numbers_, the last for dates, prices and IDs.
  - _Strict numbers_ (on by default): a change to a number's sign, currency, decimals, % or reference punctuation is always reported, tagged "Number changed", even when punctuation is ignored.
  - A light-on-dark second OCR pass for text on dark buttons and banners.
  - Regrouping for text that OCR splits differently on each side. The pieces are merged and compared, so a change inside them is still reported.
- **Ignore areas**: draw rectangles over clocks, ads or avatars. They apply to both screenshots and to the pixel diff.
- 12 OCR languages. English is built in; other models download once.

**Review workflow**

- A changes panel with status filters, search, and a review filter (_To review_, _Expected_, _Bugs_) with a progress bar.
- Keyboard first:

  | Key       | Action                                            |
  | --------- | ------------------------------------------------- |
  | `N` / `P` | Move to the next or previous change               |
  | `E` / `B` | Mark the selected change Expected or Bug          |
  | `V`       | Cycle views (Side by side, Stacked, Swipe, Blend) |
  | `R`       | Draw an ignore area                               |
  | `?`       | Help                                              |

- Linked zoom and scroll, Ctrl/Cmd + wheel zoom at the pointer, Space + drag to pan, and an expanded focus view.

**Reporting**

- A **self-contained HTML report** with image crops of every change and its review status, ready to attach to a ticket or share.
- CSV (for spreadsheets; cells a spreadsheet would run as formulas are escaped), JSON (for CI scripts), and Markdown copied to the clipboard (for pull requests).

## Privacy

Screenshots are processed entirely in your browser. Nothing you compare is uploaded.

- **Nothing is uploaded.** The app makes only plain downloads (`GET`) of its own files. Screenshots, OCR results and exports never leave the browser; exports are saved to your computer or copied to the clipboard.
- **Self-hosted OCR.** The Tesseract worker, WebAssembly core and English model are served by the app itself, not a CDN.
- **One exception, for languages other than English.** Choosing one downloads that language's model once from jsDelivr (for example `deu.traineddata.gz`). jsDelivr sees your IP address and the language chosen, never your screenshots. The Settings menu says so.
- **Stored on your device.** The OCR model is cached by the browser for faster reloads, and your theme choice is saved. Screenshots are never stored; they exist only in memory and are gone when the tab is closed or reloaded.
- **Outside the app's control.** The host (GitHub Pages) sees page visits, as with any website, and browser extensions can read any page you open.
- **Tested.** [`tests/e2e/privacy.spec.ts`](tests/e2e/privacy.spec.ts) records every network request during a full session (load, compare, upload, all exports) and fails on any upload, any request with a body, or any request to another site. It has been checked to fail when an upload is injected.

## Architecture

```mermaid
flowchart LR
  subgraph UI[React UI · features/compare]
    H[Header · file slots, export, settings]
    V[Viewers]
    C[Changes panel]
  end
  S[(Zustand store · 4 slices<br/>session · review · view · ui)]
  subgraph Core[lib/core · pure TypeScript]
    G[Grouping strategy] --> M[Match strategy] --> P[Pixel verify]
  end
  O[OcrProvider<br/>Tesseract adapter, 2 workers]
  W[Image worker<br/>pixel diff, light-on-dark mask]
  E[Exporter registry<br/>HTML · CSV · JSON · Markdown]
  UI <--> S
  S --> O --> S
  S --> W --> S
  S -- OCR lines + options --> Core -- rows --> UI
  UI --> E
```

| Pattern           | Where                                  | Why                                                                                                                                         |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pipeline**      | `lib/core/pipeline.ts` (`compareText`) | group → drop ignored → match → strict numbers → verify. A pure function, so it re-runs instantly on any setting change and is easy to test. |
| **Strategy**      | `lib/core/strategies.ts`               | Grouping (elements, lines, words) and matching (fuzzy, exact) are swappable. A new compare mode is one registry entry.                      |
| **Adapter**       | `lib/ocr/provider.ts` → `tesseract.ts` | The app depends on an `OcrProvider` interface, so another OCR engine can be added without touching the UI or the core.                      |
| **Registry**      | `lib/export`                           | Each export format implements `Exporter`; the Export menu lists them automatically.                                                         |
| **State machine** | `store/slices/session.ts`              | The job moves idle → loading → reading → ready / error. Each load gets a generation number, and results from an older load are discarded.   |
| **Slices**        | `store/slices/*`                       | One store composed from session, review, view and UI slices, so each concern lives in its own file and is tested on its own.                |
| **Command**       | `store.command`                        | One-shot viewer commands (centre on a change, fit width) without passing imperative refs between components.                                |
| **Selectors**     | `store/derive.ts` → `selectors.ts`     | Derived data (summary, filtered rows, status line) is pure and unit-tested; thin hooks memoise it outside the components.                   |
| **Union-find**    | `lib/view/overlay.ts`                  | Items linked by matching are grouped once per result, so hovering any of them is a constant-time lookup instead of a scan of every row.     |

## Performance

| Area          | What was done                                                                                                                        | Result                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Text matching | Banded Levenshtein (Ukkonen) with early exit at the threshold; property-tested against the textbook algorithm on 20,000 random cases | **8–10× faster**: 800 × 800 items about 2.0 s → 0.2–0.25 s (`npm run bench`, 2-vCPU cloud container, four runs on 10 December 2026: 8.2–10.3×) |
| OCR           | One Tesseract worker per screenshot, so both are read in parallel; worker, WebAssembly core and model are self-hosted                | Demo pair: 3.9 s with the original single-file app → 2.9 s (median of 3 cold runs)                                                             |
| Pixel work    | Pixel diff and light-on-dark mask run in a Web Worker with `OffscreenCanvas`                                                         | The page stays responsive during processing                                                                                                    |
| Re-matching   | OCR is cached per image and language, and pixel verification is cached per box pair                                                  | Settings, filters, swap and ignore areas update without reading the text again                                                                 |
| Rendering     | Virtualised changes list (TanStack Virtual), memoised highlight components, OCR library loaded on demand                             | Long lists stay smooth; 215 KB of gzipped JavaScript on first load (budget 250 KB)                                                             |

## Accuracy

Comparison quality is measured, not assumed. A labelled corpus of 38 screenshot pairs (edits, numbers, structure, reordered values, text that wraps differently, rendering, shifted pages, controls with no change) runs through the production build with real OCR, and every reported change is scored against the expected one ([test strategy](docs/TEST_STRATEGY.md#accuracy)).

| Measure (15 December 2026)                        | Result                                                                |
| ------------------------------------------------- | --------------------------------------------------------------------- |
| Strict recall / precision (right status and text) | 87.0 % / 87.0 %                                                       |
| Lenient recall / precision (change found at all)  | 89.1 % / 89.1 %                                                       |
| Control false alarms                              | 1 (OCR misreads a recoloured page)                                    |
| Visual checks                                     | 11 passed, 1 known miss (small colour change, REL-04)                 |
| Repeat runs                                       | Identical                                                             |
| End-to-end time, 1280 × 800 pair                  | 2.85–3.35 s median (2-vCPU cloud container; varies by run, same code) |

Raw results: [`docs/baselines/accuracy-2026-12-15-acc08.json`](docs/baselines/accuracy-2026-12-15-acc08.json). CI fails if accuracy drops below this baseline (`npm run accuracy:gate`, thresholds in [`benchmarks/accuracy/thresholds.json`](benchmarks/accuracy/thresholds.json)). Raising the strict figures is the goal of Phase 2 of the [roadmap](docs/IMPLEMENTATION_ROADMAP.md).

## Testing

- **Unit and integration (Vitest)**: 259 tests over `lib/`, the store and the accuracy tooling, including matching, strict numbers, regions, verification, the pixel routines (alignment, change grid), Visual changes, completeness warnings, every exporter (HTML escaping, CSV formula guarding), zoom maths, and the store's async flows (stale OCR runs discarded, failures, swap, caching) with the browser-only modules faked. Run `npm run test:coverage` for a coverage report.
- **End-to-end (Playwright)**: 17 tests against the production build with **real OCR**:
  - the first visit and the example comparison
  - keyboard triage
  - settings that re-match without reading the text again, and strict numbers
  - drawing an ignore area
  - swipe, blend and pixel changes
  - swap
  - reset and upload
  - invalid files
  - all export formats, including the clipboard
  - help and theme persistence
  - Visual changes: an edit OCR can't read, and the example's colour changes
  - honest results: a failed pixel comparison, a page that moved, a taller Before
  - a privacy check that fails if anything is uploaded
- **Accuracy**: the labelled corpus above, run twice to check that results repeat.
- **CI** (GitHub Actions) runs on pull requests and on pushes to `main`, `feature/**` and `phase-*/**`, in three jobs:
  - `checks`: format, lint (no warnings allowed), types, unused code, duplication, unit tests with coverage
  - `e2e`: build, then the end-to-end tests
  - `accuracy`: build, the corpus twice, then the accuracy gate; the results are kept as an artifact

  A separate workflow publishes to GitHub Pages from `main` only.

## Documentation

The repository is the source of truth for the project's state and plans:

- [CLAUDE.md](CLAUDE.md): project rules for contributors and AI agents
- [Implementation status](docs/IMPLEMENTATION_STATUS.md): current phase, test results, next task
- [Requirements](docs/PRODUCT_REQUIREMENTS.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) · [Backlog](docs/BACKLOG.md)
- [Test strategy](docs/TEST_STRATEGY.md) · [Traceability](docs/REQUIREMENTS_TRACEABILITY.md) · [Performance](docs/PERFORMANCE_BASELINE.md) · [Security and privacy](docs/SECURITY_PRIVACY.md)
- [Repository assessment](docs/REPOSITORY_ASSESSMENT.md) · [Phase reports](docs/phase-reports/) · [Decision records](docs/adr/) · [Changelog](docs/CHANGELOG.md)

## Getting started

Requires Node.js 20.9 or newer (`.nvmrc` pins 22).

```bash
npm install
npm run dev          # http://localhost:3000
```

| Command                                                       | What it does                                                                                                                                                                                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build` / `npm start`                                 | Static export to `out/`, then serve it                                                                                                                                                                                                    |
| `npm test` / `npm run test:coverage`                          | Unit and integration tests                                                                                                                                                                                                                |
| `npm run test:e2e`                                            | End-to-end tests (`npx playwright install chromium` once; build first)                                                                                                                                                                    |
| `npm run format:check` / `npm run lint` / `npm run typecheck` | Formatting, linting (no warnings allowed) and type checks                                                                                                                                                                                 |
| `npm run deadcode` / `npm run duplication`                    | Unused code (knip) and duplicated code (jscpd); both fail on any finding                                                                                                                                                                  |
| `npm run verify`                                              | Everything the CI `checks` job runs, plus the build: format, lint, types, unused code, duplication, unit tests with coverage, build. It doesn't run the end-to-end tests or the accuracy corpus, which need a browser. Run before pushing |
| `npm run accuracy`                                            | Accuracy and timing on the labelled corpus (build first; add `-- --repeat 2` to check results repeat)                                                                                                                                     |
| `npm run accuracy:gate`                                       | Fails if the last accuracy run is worse than the committed baseline                                                                                                                                                                       |
| `npm run bench`                                               | Matching benchmark                                                                                                                                                                                                                        |

`predev` and `prebuild` copy the Tesseract worker, WebAssembly core and English model into `public/ocr/`, which is git-ignored. To regenerate the example screenshots: `pip install Pillow && python3 scripts/generate-samples.py`.

## Deploying

`.github/workflows/deploy.yml` publishes to GitHub Pages on every push to `main`. Enable it once under **Settings → Pages → Source: GitHub Actions**. Any static host also works: serve `out/`.

## Limitations and roadmap

- OCR is approximate. Small, stylised or low-contrast text can be missed; rows with low OCR confidence are flagged.
- The pixel diff assumes the same layout width. Before is scaled to After's width. Vertical offsets of up to 3 px are aligned; larger or sideways moves are not yet (the result is marked incomplete when the whole page moved).
- Small colour changes can fall under the pixel tolerance and go unnoticed (REL-04 in the roadmap).
- Review decisions last for the session. Saving and loading a review session is a natural next step.
- Next ideas: batch comparison of many screenshot pairs, a CLI and GitHub Action for CI, and comparing against a copy deck or translation file.
