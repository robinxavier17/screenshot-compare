# Changelog

User-visible and developer-relevant changes, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). There are no release tags yet. Entries are grouped by date and reference commits, and each backlog item adds its own entry when it lands.

## Unreleased

### Fixed (V2-04)

- Hindi, Malayalam and other scripts with combining marks: with "Ignore punctuation" on, vowel signs and accents are now kept as part of words, so a change of vowel sign is reported. Words such as "में", which the OCR noise filter used to drop, are now read.
- Composed and decomposed spellings of the same letters (for example "é" typed two ways) are treated as the same text.
- "Ignore letter case" and the strict number check now fold case the same way on every machine, whatever the browser's language (a Turkish locale used to turn "I" into "ı").

### Fixed (V2-01)

- A comparison skipped because it was too large (over one million text pairs) is no longer reported as complete. The completeness record gains `textCompared` (false in that case); the HTML report and Markdown show the incomplete-comparison note, and the HTML report says "The text was not compared." instead of "No differences found."

### Added (ACC-08, text that wraps differently)

- Screenshots of the same content at different widths (a card against a full page, mobile against desktop) are compared as a flow of words: text on both sides is Same however it wraps, and only the words that differ are reported. Moved paragraphs are found too.
- The comparison now detects whether the two layouts line up. On different layouts, visual changes are not listed (the pixels of two layouts cannot be compared) and the status line says the text was compared as a flow of words. The JSON export's completeness record gains `layoutsDiffer`.

### Changed (ACC-01, position-aware matching)

- An edit in place is one Changed row, "Matched by position", even when the old and new text are very different ("Account settings" → "Profile settings", "5" → "7"). Only on layouts that line up.
- Example screenshots: the header name is removed in After, so the example still shows a Removed row now that the replaced form field is one Changed row.
- Accuracy: 38 cases, strict recall 69.8 % → 87.0 %, strict precision 56.6 % → 87.0 %.

### Changed (UX-02, colour-only highlights)

- Every comparison highlight is now a plain colour fill, with no underline or ring: Removed red, Added yellow, Same green (grey when equal only through the ignore options), Changed blue (was amber, too close to the new yellow), Visual pink. Hover and selection deepen the fill. The status chips, the list and the HTML export use the same colours.

### Changed (UX-01, matching text highlight)

- Matching text (the Same filter) is easier to read. Text identical on both sides now has a light green fill with no underline or outline, and the fill sits just outside the letters. Text that is equal only because of the ignore options or identical pixels keeps a plain grey fill. A selected or hovered match has a deeper fill; no ring or line is drawn over matching text. Highlights for differences are unchanged.

### Backlog (11 December 2026)

- Proposed TXT-01 (report text size changes, with an option to ignore them), INP-01 (load an image from a URL in the web app) and INP-02 (capture a web page from a URL through the CLI, locally).

### Fixed (REL-07, reordered content)

- Values that swap rows (for example two prices in a pricing table) are now reported. Before, each value found its identical twin and the result read "No text differences found." with nothing listed. Now each position is compared with what it shows: "£10.00 → £20.00" at row 1, "£20.00 → £10.00" at row 2, labelled "Matched by position", with "Number changed". Shifts, insertions and removals are unaffected ([ADR-0008](adr/0008-reordered-content-matched-by-position.md)).
- Exports: re-paired rows have the match type "Matched by position" (JSON `match`, CSV, HTML); Markdown adds "(matched by position)" to the status.
- Accuracy corpus: new case `struct-swapped-values` (35 cases); strict recall 69.8 %, precision 56.6 %. New baseline `docs/baselines/accuracy-2026-12-11-rel07.json`; the CI thresholds moved up with it.

### Documentation (11 December 2026)

- Phases 6–8 added to the roadmap (region categories and business rules; SDK and Playwright integration; MCP server), with proposed items VIS-01, RUL-01, SDK-01, PWT-01, MCP-01.

### Documentation (implementation audit, 10 December 2026)

- New `docs/IMPLEMENTATION_AUDIT.md`: every backlog item and requirement verified against source, tests and the running build; every check re-run; scorecard; architectural readiness; next ten tasks.
- Statuses brought up to date: ACC-05 and ENG-02 done (green in GitHub CI); NFR-03 and FR-21 partial because content swapped between rows is hidden (REL-07 proposed); FR-01, FR-02 and FR-16 under-tested; ADR-0006's CI gate implemented. README benchmark range widened to what repeated runs show (8.2–10.3×).
- Proposed backlog items: REL-07, ACC-07, ENG-09, ARC-01.

### Added (ACC-05, ENG-02, ENG-03: CI gates and README)

- CI now fails if accuracy drops below the committed baseline: a new `accuracy` job builds the app, runs the labelled corpus twice and runs `npm run accuracy:gate`, keeping the results as an artifact. Thresholds: `benchmarks/accuracy/thresholds.json`, kept equal to the baseline they name by a unit test.
- Every quality gate is an npm script with pinned tools: `format:check`, `lint` (now fails on any warning), `typecheck`, `deadcode` (knip 6.55.0), `duplication` (jscpd 4.3.0, fails on any clone), `test:coverage`, `build`, `test:e2e`, `accuracy`, `accuracy:gate`. `npm run verify` runs everything the CI `checks` job runs, plus the build.
- CI also runs on pushes to `feature/**` and `phase-*/**` branches. Deployment still happens only from `main`.
- README: current figures (215 KB first load, 9.8–10.3× matching speed-up, 259 unit and 17 E2E tests), an Accuracy section, the exact contents of `verify` and of each CI job, and updated limitations.

### Changed (Phase 1 review, D1)

- `lib/image/pixels.ts`: one shared row loop and one offset-ranking helper replace duplicated code (no behaviour change; alignment search speed unchanged).

### Fixed (REL-06, fixes from the independent review of REL-02 + REL-03)

- Screenshots captured 1–3 px apart vertically no longer produce a page full of false Visual changes. The pixel diff aligns them first, and the pixel figure says so: "Pixels identical (aligned by 1 px)". JSON: `summary.pixelOffset` (After px; added field).
- A Before screenshot taller than After is no longer partly ignored in silence. The result is marked incomplete: "The Before screenshot is 150 px taller than After, so its bottom 150 px were not checked for visual changes." JSON: `completeness.uncomparedBefore` (added field).
- Screenshots of different heights were drawn at slightly different scales, which could create false Visual changes. Both are now drawn at one exact scale.
- "No differences found." now needs a complete result with no changed pixels at all; tiny changes no longer read as an all-clear next to "<0.1% of pixels changed".
- A text change no longer hides a nearby non-text change (an icon next to a changed price, the background of a card around it).
- At most 200 Visual changes are listed, the largest; the rest are counted: "N more visual changes were not listed." JSON: `completeness.visualNotListed` (added field).
- Searching the changes list now finds Visual changes by "visual", "unread" or "same text".
- A row relabelled Same because its pixels are identical no longer keeps the "Number changed" tag.
- Developer: `tsc` no longer type-checks the `out/` build folder, which made `npm run verify` fail after a source change until the next build.
- Accuracy harness: three new cases (34 in all); `control-colour-only` now expects a Visual change and is reported as a known miss until REL-04. New baseline `docs/baselines/accuracy-2026-12-10-rel06.json`. Review: `docs/reviews/2026-12-10-REL-02-03-review.md`.

### Added (REL-02 + REL-03, visual changes)

- Pixel changes that no text change explains are now listed as **Visual** changes you can step through, highlight and mark Expected or Bug, with a new "Visual" status chip. Two kinds:
  - "Unread change": pixels changed where OCR read no text. A button label OCR couldn't read ("Cancel" → "Discard") used to give "No text differences found"; it now gives "No text differences found. 1 visual change found."
  - "Same text, pixels differ": the text reads the same on both sides but looks different, for example a case or punctuation edit while those are ignored, or a colour change on a button or badge.
- Headline wording (changed): "N text differences and M visual changes found." when both exist; "No text differences found. M visual changes found." when only visual ones exist; "No differences found." only when the pixel layer has finished and found nothing unexplained. Text-only results still read "N differences found." Scripts that match the old wording should also accept "changes found".
- When the whole page moved (for example 40 px down), visual changes are not listed one by one, because without alignment they would be false alarms. The status line warns "Content moved by about 40 px, so visual changes outside text were not checked." and the result is marked incomplete.
- Text metrics are unchanged: Visual rows don't count towards "% matched", "Before elements found", or the Same, Changed, Removed and Added counts.
- Exports: JSON changes may have the new status `"visual"`, with a new `visual: { kind }` field (`null` on text rows), and `completeness` gains `layoutShift` (px or `null`). Existing statuses and fields are unchanged. CSV and Markdown list Visual rows with their kind; the HTML report describes them.
- Accuracy corpus: `edit-button`, `subtle-punctuation` and `subtle-case` now report their change as a Visual change (each said "No text differences found" before). Text recall and precision are identical to the FR-103 baseline. New baseline `docs/baselines/accuracy-2026-12-10-rel02-03.json`.

### Fixed (FR-103, strict numeric and punctuation validation)

- Numeric edits hidden by "Ignore punctuation" (on by default) are now reported as Changed and tagged "Number changed". Previously 14 of 23 realistic numeric edits read as Same, including a removed minus sign (-5 → 5), a swapped currency (£10 → $10), a dropped percent sign (50% → 50), a thousands separator turned into a decimal point (1,000 → 1.000), and changed reference separators (INV-2024-001 → INV/2024/001).
- What counts: digits, signs, currency symbols, decimal and thousands separators, %, #, and the punctuation inside codes, dates, times and phone numbers.
- What doesn't count, to tolerate OCR: spacing (`£ 10`), dash variants (`−5`), full-width digits, and sentence punctuation or quotes around a number.
- New "Strict numbers" setting, on by default. Turning it off restores the earlier behaviour; "Ignore numbers" still takes precedence.
- JSON export: each change gains `numberChanged` (added field only).
- Accuracy corpus: 5 strict-number cases added (31 in total). Found before: 0 of 5. After: 5 of 5. No change on the other 26 cases and no new false alarms. New baseline `docs/baselines/accuracy-2026-12-10-fr103.json`.

### Added (REL-01, surface degraded comparisons)

- Results now declare their completeness. If the pixel comparison fails, the status line warns "Pixel comparison failed, so visual changes were not checked." and the changes panel shows "Pixel check failed". Previously the failure was silently ignored.
- If OCR finds no text on a side, the status line warns and names that side, and still shows the differences count. Previously it read "No text found in one or both screenshots." as plain information and hid the count.
- Exports: JSON gains a `completeness` field (`complete`, `text.before` and `text.after` as `read` or `empty`, `pixels` as `ok`, `pending` or `failed`); all existing fields are unchanged. The HTML report and the Markdown show an "Incomplete comparison" note when it applies.
- A new amber "warning" tone for the status line, between information and error.

### Fixed

- The pixel figure in the changes panel and in exports could briefly belong to the previous inputs (for example just after drawing an ignore area). It now appears only when it matches the current inputs.

### Changed (documentation)

- Repository layout for documentation and tooling, after Phase 0:
  - project rules moved to `CLAUDE.md`
  - the accuracy harness moved to `benchmarks/accuracy/`, its screenshots to `fixtures/accuracy/`, and the matching benchmark to `benchmarks/matching.ts`
  - new `docs/REPOSITORY_ASSESSMENT.md`, `PERFORMANCE_BASELINE.md`, `SECURITY_PRIVACY.md`, this changelog, and `docs/phase-reports/`
- Corrected the end-to-end median for a 1280 × 800 pair to 2.6 s. The 2.8 s first reported was the median across all 26 cases, including the tall and HiDPI ones.

## 2026-12-10: Phase 0 baseline (`1ed150f`)

### Added

- Accuracy harness: 26 labelled screenshot pairs, a scoring module with unit tests, and a runner that drives the production build. Baseline: strict recall 63.9 %, strict precision 50.0 %, deterministic across runs.
- Governing documents: requirements, architecture, roadmap, backlog, test strategy, implementation status, requirements traceability, and ADRs 0001–0007.
- `npm run accuracy`.

No app behaviour changed.

## 2026-12-07: Screenshot Compare (`cb4dc19`, `2628f6a`, `9da1a75`)

### Changed

- Renamed the product to Screenshot Compare, and the package to `screenshot-compare`. The repository moved to `robinxavier17/screenshot-compare`, and the site to `/screenshot-compare/`.
- Code now uses the UI's words:
  - `before`/`after` instead of `old`/`new`, including in JSON export fields and the example file names
  - "pixel changes" instead of "heat"
- Export file names are now `screenshot-compare-report.*`.
- Exported reports format the pixel percentage the same way as the side panel.

### Added

- `npm run verify`: type check, lint, unit tests and build in one command.

## 2026-12-06: First public version (`e9e011e` … `069076b`)

### Added

- OCR text comparison of two screenshots: Same, Changed, Removed and Added, with a word-level diff on both images.
- Pixel-change layer; Side by side, Stacked, Swipe and Blend views; linked zoom and scroll.
- Pixel-verified OCR, ignore case, punctuation and numbers, a light-on-dark second pass, and ignore areas.
- Keyboard review (Expected or Bug), filters, and exports to HTML, CSV, JSON and Markdown.
- 12 OCR languages, with English bundled.
- Privacy section and a network privacy test (`8741fa5`).
- Screenshots fit the viewer on load, layout is chosen from their shape, and the example screenshots are realistic (`f0f0875`).

### Fixed

- A change inside text that OCR split differently on each side was shown as Same, for example a price change (`f0f0875`).

### Changed

- GitHub Actions updated to Node 24 versions (`20acc50`).
- Refactored into focused modules, deduplicated, and added store and view tests (`069076b`).
