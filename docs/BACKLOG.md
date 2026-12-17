# Backlog

Every item has an ID to reference in branches, commits and status updates, a priority, the evidence that motivates it, and acceptance criteria. Acceptance criteria are refined before work starts (project rule: "define acceptance criteria before implementation").

Priority: **P0** must happen before new features (correctness or honesty of results) · **P1** core value · **P2** platform growth · **P3** polish.

Status: Not started · In progress · Done (with evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)).

| ID                | Title                                                                   | Priority | Phase | Requirement          | Status                                       |
| ----------------- | ----------------------------------------------------------------------- | -------- | ----- | -------------------- | -------------------------------------------- |
| [V2-01](#v2-01)   | Comparisons too large to run are never exported as complete             | P0       | V2-1  | NFR-03               | Done (15 Dec 2026)                           |
| [V2-04](#v2-04)   | Combining marks and Unicode equivalence handled in text comparison      | P0       | V2-1  | FR-11, FR-30         | Done (16 Dec 2026)                           |
| [REL-01](#rel-01) | Surface degraded comparisons (pixel or OCR failure, empty side)         | P0       | 1     | NFR-03               | Done (10 Dec 2026)                           |
| [FR-103](#fr-103) | Strict numeric and punctuation validation                               | P0       | 1     | FR-103, FR-13        | Done (10 Dec 2026)                           |
| [REL-02](#rel-02) | Flag changed areas that OCR could not read                              | P0       | 1     | FR-17, NFR-03        | Done (10 Dec 2026)                           |
| [REL-03](#rel-03) | Count pixel-only changes in the headline and list them                  | P0       | 1     | FR-21                | Done (10 Dec 2026; reorders fixed by REL-07) |
| [REL-06](#rel-06) | Fixes from the independent review of REL-02 + REL-03                    | P0       | 1     | NFR-03, FR-17, FR-21 | Done (10 Dec 2026)                           |
| [REL-07](#rel-07) | Report content reordered between rows (audit A1)                        | P0       | 1     | FR-11, FR-21, NFR-03 | Done (11 Dec 2026)                           |
| [ACC-05](#acc-05) | Accuracy harness in CI with a no-regression gate                        | P0       | 1     | NFR-05               | Done (10 Dec 2026)                           |
| [ENG-02](#eng-02) | CI parity: format, unused-code and accuracy checks; `verify` matches CI | P0       | 1     | NFR-10               | Done (10 Dec 2026)                           |
| [ACC-01](#acc-01) | Position-aware matching: in-place edits reported as Changed             | P1       | 2     | FR-11, FR-12         | Done (15 Dec 2026)                           |
| [ACC-08](#acc-08) | Text that wraps differently matched as a flow of words                  | P1       | 2     | FR-11, FR-12         | Done (15 Dec 2026)                           |
| [ACC-02](#acc-02) | Review the default text options (case and punctuation)                  | P1       | 2     | FR-13                | Not started                                  |
| [TXT-01](#txt-01) | Report text size changes; option to ignore them                         | P2       | 2     | FR-13                | Proposed (11 Dec 2026)                       |
| [INP-01](#inp-01) | Load an image from a URL in the web app                                 | P2       | 2     | —                    | Proposed (11 Dec 2026)                       |
| [ACC-03](#acc-03) | Record the active options in exports                                    | P1       | 2     | FR-13                | Not started                                  |
| [ACC-04](#acc-04) | OCR robustness: bordered controls and low-contrast text                 | P1       | 2     | FR-10                | Not started                                  |
| [REL-04](#rel-04) | Pixel tolerance and resolution that catch real colour changes           | P1       | 2     | FR-22                | Not started                                  |
| [REL-05](#rel-05) | Alignment-tolerant pixel diff for shifted content                       | P1       | 2     | FR-23                | Not started                                  |
| [ACC-06](#acc-06) | Grow the corpus: real screenshots, languages, mobile, dark mode         | P1       | 2     | NFR-05               | Not started                                  |
| [SEC-01](#sec-01) | Content-Security-Policy that enforces local-first                       | P1       | 2     | NFR-02               | Not started                                  |
| [SEC-02](#sec-02) | Least-privilege CI token and pinned actions                             | P1       | 2     | NFR-02               | Not started                                  |
| [ENG-01](#eng-01) | Raise coverage of the OCR and image adapters and store hooks            | P1       | 2     | NFR-10               | Not started                                  |
| [ACC-07](#acc-07) | Compression and rendering-noise controls (audit A2)                     | P1       | 2     | NFR-05               | Accepted (11 Dec 2026)                       |
| [ENG-09](#eng-09) | Versioned result schema and contract tests (audit A4)                   | P1       | 2     | FR-32, FR-40         | Accepted (11 Dec 2026)                       |
| [ARC-01](#arc-01) | Headless comparison function (first part of VRT-01)                     | P1       | 2     | FR-40, FR-42         | Accepted (11 Dec 2026)                       |
| [ENG-06](#eng-06) | Lint rule enforcing layer boundaries                                    | P1       | 3     | Architecture §2      | Not started                                  |
| [VRT-01](#vrt-01) | Node.js adapters and a shared orchestration module                      | P2       | 3     | FR-40                | Not started                                  |
| [VRT-02](#vrt-02) | CLI: compare pairs, JSON and JUnit output, exit codes                   | P2       | 3     | FR-40                | Not started                                  |
| [INP-02](#inp-02) | Capture a web page from a URL (CLI, Playwright, local)                  | P2       | 3     | FR-40                | Proposed (11 Dec 2026)                       |
| [VRT-06](#vrt-06) | Save and reopen a review session (local file)                           | P2       | 3     | FR-33                | Not started                                  |
| [VRT-03](#vrt-03) | Baselines: approve and compare against stored screenshots               | P2       | 4     | FR-41                | Not started                                  |
| [VRT-04](#vrt-04) | Batch comparison with a summary                                         | P2       | 4     | FR-42                | Not started                                  |
| [VRT-05](#vrt-05) | GitHub Action                                                           | P2       | 4     | FR-43                | Not started                                  |
| [ENG-04](#eng-04) | Cross-browser E2E and determinism (Firefox, WebKit)                     | P2       | 5     | NFR-04, NFR-09       | Not started                                  |
| [ENG-07](#eng-07) | Automated accessibility checks (axe) in E2E                             | P2       | 5     | NFR-08               | Not started                                  |
| [ENG-08](#eng-08) | Performance on tall pages and large batches                             | P3       | 5     | NFR-06               | Not started                                  |
| [ENG-05](#eng-05) | Dependency updates                                                      | P3       | any   | —                    | Not started                                  |
| [UX-01](#ux-01)   | Readable highlight for matching text                                    | P2       | any   | FR-11                | Done (11 Dec 2026)                           |
| [UX-02](#ux-02)   | Fill-only highlights in distinct colours for every status               | P2       | any   | FR-11                | Done (11 Dec 2026)                           |
| [VIS-01](#vis-01) | Region categories for Visual changes (icon, colour, layout, image)      | P2       | 6     | FR-21                | Proposed (11 Dec 2026)                       |
| [RUL-01](#rul-01) | Business rules checked against results                                  | P2       | 6     | —                    | Proposed (11 Dec 2026)                       |
| [SDK-01](#sdk-01) | Reusable SDK with a documented public API                               | P2       | 7     | FR-40                | Proposed (11 Dec 2026)                       |
| [PWT-01](#pwt-01) | Playwright integration (matcher or fixture)                             | P2       | 7     | FR-40                | Proposed (11 Dec 2026)                       |
| [MCP-01](#mcp-01) | Local MCP server                                                        | P3       | 8     | —                    | Proposed (11 Dec 2026)                       |
| [ENG-03](#eng-03) | README accuracy fixes                                                   | P3       | 1     | —                    | Done (range corrected by the audit)          |

---

## Engineering Excellence Programme V2.0

Items come from the verified findings in [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) (programme approved by the product owner on 15 December 2026). They keep the audit's IDs and are added here as they are started. Phase column: "V2-1" is programme Phase 1.

### V2-01

**Comparisons too large to run are never exported as complete.** Status: Done, 15 December 2026.

Evidence (audit §3, reproduced): with more than 1,000,000 candidate pairs the comparison is skipped (`tooMany`); the status line says so, but the completeness record says `complete: true`, the JSON export has no changes and the HTML report says "No differences found."

Acceptance criteria, written before implementation:

1. **Recorded.** A comparison skipped as too large has `complete: false` and a new completeness field `textCompared: false`; every other result has `textCompared: true`. Existing fields are unchanged.
2. **Explained.** The incompleteness notes say: "The text was not compared: there were too many text elements (over one million pairs). Try Whole lines or a smaller screenshot."
3. **Exports tell the truth.** JSON carries `textCompared: false`; the HTML report and Markdown show the incomplete-comparison banner with that note, and the HTML report says "The text was not compared." instead of "No differences found." CSV is unchanged: it carries no completeness for any gap (a known limitation, ENG-09).
4. **App unchanged.** The status line still shows the existing "Too many text elements to compare" message.
5. **Tested.** Unit tests for the record and the note; an integration test from the comparison through `resultCompleteness` to the JSON, HTML and Markdown exports, using more than 1,000 items per side.

### V2-04

**Combining marks and Unicode equivalence.** Status: Done, 16 December 2026.

Evidence (audit §3, reproduced): with "Ignore punctuation" on (the default), normalisation replaces combining marks with spaces: `"नमस्ते दुनिया"` → `"नमस त द न य"`, `"മലയാളം"` → `"മലയ ള"`, and decomposed `"cafe\u0301"` → `"cafe"` while composed `"café"` stays. Two words that differ only in a vowel sign compare as Same. Found while starting the item: the OCR noise filter (`lib/ocr/extract.ts`) also ignores marks when it counts a word's letters, so `"में"` ("in", one letter and two marks) scores 0.33 against the 0.5 minimum and is dropped before comparison. Hindi and Malayalam are offered OCR languages.

Acceptance criteria, written before implementation:

1. **Marks are part of words.** With "Ignore punctuation" on, combining marks (Unicode category M) are kept: words that differ only in a vowel sign or other mark are different.
2. **Equivalent spellings are equal.** Text is put into Unicode canonical form (NFC) before comparison, whatever the options, so composed and decomposed forms of the same letters are the same text. Compatibility folding (ligatures, full-width forms) is not part of this item.
3. **The same result on every machine.** "Ignore letter case" uses Unicode's locale-independent lower-casing, so results no longer depend on the browser's locale (for example Turkish dotted and dotless i). The numeric check (FR-103) does the same.
4. **OCR keeps marked words.** The noise filter counts letters, marks and digits together, so words such as `"में"`, `"कि"` and `"ക്ക്"` are kept; symbol-only noise is still dropped.
5. **No regression.** Every case of the accuracy benchmark gives the same result (it is English only; a non-English case needs a bundled model, which the benchmark does not have: tracked under ACC-06).
6. **Tested.** Unit tests for normalisation (Devanagari, Malayalam, decomposed Latin, Turkish i), for a comparison where only a vowel sign changes, and for the OCR filter.

## Phase 1: Trustworthy results

### REL-01

**Status: Done, 10 December 2026.** All six acceptance criteria met; evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#rel-01-surface-degraded-comparisons).

**Surface degraded comparisons.** Evidence: in `store/slices/session.ts` a pixel-layer failure is caught and dropped (`.catch(() => undefined)`), and an empty side reports "No text found" with an info tone, which also hides the differences count. Implements the first part of [ADR-0007](adr/0007-results-declare-completeness.md) (text read per side, pixel layer state). Unread changed areas follow in REL-02.

Acceptance criteria (refined 10 December 2026, before implementation):

1. **Completeness record.** A pure function derives `{ complete, text: { before, after }, pixels }` from the result and the pixel-layer state. `text` is `"read"` or `"empty"` per side. `pixels` is `"ok"`, `"pending"` or `"failed"`. `complete` is true only when both sides were read and the pixel layer is ok. The type lives in `lib/core` so the exporters (runtime-neutral) can use it.
2. **Pixel-layer failure is recorded, not swallowed.** The session keeps the failure and its message for the inputs that failed. A failure for older inputs is ignored. Success clears it. New inputs (swap, new files, ignore areas) retry.
3. **Visible warning.** A new status tone, `warning`, distinct from info and error, is used when the result is incomplete:
   - Pixel failure: the status line adds "Pixel comparison failed, so visual changes were not checked." The pixel pill in the changes panel reads "Pixel check failed".
   - Empty side: "No text was read from the Before screenshot (or After, or either), so the text comparison is incomplete." The differences count is still shown.
   - While the pixel layer is still running, nothing extra is shown (transient). It is still recorded as `pending` in exports.
4. **OCR failure still ends in the error state** (unchanged).
5. **Exports.**
   - The JSON export gains a `completeness` field. All existing fields are unchanged (backward compatible).
   - The HTML report and the Markdown show a warning line when the result is incomplete, and nothing extra when it is complete.
   - CSV is unchanged.
6. **No change when nothing is degraded.** The accuracy harness gives identical per-case results to the baseline. The existing unit and E2E tests pass unchanged, with one deliberate exception: the unit test that asserts the old empty-side wording ("No text found…") is updated to the new warning from AC 3.

Tests, written before the implementation:

- Unit (`derive`): the completeness record for every combination; the status line for an empty Before, an empty After, both empty, pixel failure, pixel pending, and complete.
- Unit (session slice): a pixel failure is recorded with its message; a stale failure is ignored; success clears it; new ignore areas retry.
- Unit (exporters): the JSON `completeness` field; the HTML and Markdown warning when incomplete; no warning when complete.
- E2E: force the pixel layer to fail (a browser stub that makes copying an `ImageBitmap` fail, used only by the pixel layer). Expect the warning in the status line and the pill, and `pixels: "failed"` in the JSON export.

### FR-103

**Status: Done, 10 December 2026.** All nine acceptance criteria met; evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#fr-103-strict-numeric-and-punctuation-validation).

**Strict numeric and punctuation validation.** Requested by the product owner on 10 December 2026.

**Evidence (measured before the change).** 23 realistic numeric edits were run through `compareText` with default options. **14 were reported as Same**:

- currency swapped (£10.00 → $10.00)
- minus sign removed (-5 → 5, -£20.00 → £20.00)
- accounting negative unwrapped ((20.00) → 20.00)
- plus sign removed (+5% → 5%)
- percent sign dropped (50% → 50)
- thousands separator turned into a decimal (1,000 → 1.000), and a locale format flipped (€1.234,56 → €1,234.56)
- decimal comma (0,5 → 0.5)
- reference separators changed (INV-2024-001 → INV/2024/001), and an order hash dropped (#10045 → 10045)
- time and date formats changed (10:30 → 10.30, 01/02/2026 → 01-02-2026)
- phone + dropped

Cause: `normalize` with "Ignore punctuation" (on by default) turns every character that isn't a letter or digit into a space, and "Same" means the normalised texts are equal (`lib/core/pipeline.ts`).

**Interpretation, confirmed by the product owner on 10 December 2026.** "Punctuation" here means punctuation that belongs to a number or reference: signs, currency symbols, separators, %, #, and the separators inside codes. Prose punctuation ("Save changes!" → "Save changes") stays governed by the existing "Ignore punctuation" option, whose default is the open decision ACC-02.

**Design.**

- A pure module, `lib/core/numeric.ts`, extracts a text's _numeric signature_: the sequence of its significant tokens. A whitespace-separated word is significant if it contains a digit, a currency symbol (`\p{Sc}`) or a percent or per-mille sign. Words are joined without spaces, so OCR spacing ("£ 10" against "£10") doesn't count.
- After matching, a Same pair whose numeric signatures differ becomes Changed, flagged `numberChanged: true`. A Changed pair whose signatures differ is flagged too.
- Matching and pairing are unchanged. Pixel verification still applies, so if the pixels are identical, a numeric misread by OCR is still suppressed.

**Acceptance criteria** (defined before implementation):

1. With default options, every edit in the evidence list above is reported as Changed (not Same), with `numberChanged: true`.
2. The check compares representation, not value: `1.50` → `1.5` is reported. Value-equality tolerance is out of scope.
3. Case inside a numeric token follows "Ignore letter case". Everything else in the token (digits, signs, currency, separators, %, #) is compared exactly.
4. Not reported (to avoid OCR false alarms):
   - spacing alone (`£ 10` → `£10`, `1 000` → `1000`)
   - dash variants alone (`−5`, U+2212, against `-5`)
   - full-width or compatibility forms (`１０` → `10`); tokens are NFKC-normalised
   - sentence punctuation or quotes around a number (`costs £10.` → `costs £10`, `5,` → `5`, `"10"` → `10`). Trailing `. , ; : ! ?` and surrounding quotes are stripped; brackets are kept, because `(20.00)` is a negative amount.
5. Prose punctuation without digits is unaffected: "Save changes!" → "Save changes" stays Same while "Ignore punctuation" is on.
6. "Ignore numbers" wins: when it's on, the strict check doesn't run, and the existing behaviour (2019 → 2026 is Same) is unchanged.
7. A new option, `strictNumbers`, is on by default and shown in Settings as "Strict numbers". It's disabled while "Ignore numbers" is on. Turning it off restores the earlier behaviour exactly.
8. The JSON export adds `numberChanged` per change (backward compatible: an added field only). The change card shows "Number changed".
9. No regression: the existing unit tests and E2E pass unchanged. The accuracy harness does as well as or better than the committed baseline, with 0 new false alarms on the controls.

**Edge cases**, each covered by a unit or integration test:

| Area                           | Reported                                                                                                 | Not reported                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Sign                           | `-5`→`5`, `-£20.00`→`£20.00`, `(20.00)`→`20.00`, `+5%`→`5%`                                              | `−5`→`-5` (dash variant)                                                |
| Sentence punctuation           | —                                                                                                        | `costs £10.`→`costs £10`, `Items: 5,`→`Items: 5`, `"10"`→`10`           |
| Currency                       | `£10`→`$10`, `10€`→`€10` (position), `10.00 GBP`→`10.00 USD`                                             | `£ 10`→`£10` (spacing)                                                  |
| Decimals                       | `9.99`→`9.98`, `1.50`→`1.5`, `0,5`→`0.5`                                                                 | `１０.５`→`10.5` (full width)                                           |
| Thousands                      | `1,000`→`1.000`, `€1.234,56`→`€1,234.56`                                                                 | `1 000`→`1000` (spacing)                                                |
| Percent                        | `50%`→`50`, `12.5%`→`12.6%`, `0.5%`→`5%`, `50 %`→`50`                                                    | `50 %`→`50%` (spacing)                                                  |
| References                     | `INV-2024-001`→`INV/2024/001`, `#10045`→`10045`, `SKU-12-345`→`SKU-12345`, `INV-2024-001`→`INV-2024-002` | `inv-2024-001`→`INV-2024-001` when ignoring case                        |
| Dates, times, versions, phones | `10:30`→`10.30`, `01/02/2026`→`01-02-2026`, `v2.1.0`→`v2.10`, `+44 20`→`44 20`                           | —                                                                       |
| Options                        | —                                                                                                        | any numeric edit with "Ignore numbers" on, or with "Strict numbers" off |
| No numbers                     | —                                                                                                        | `Save changes!`→`Save changes` (prose punctuation, option on)           |

Known limitation (documented): two numbers that differ only by the space between them (`1 2` → `12`) aren't reported, because spacing is ignored to tolerate OCR.

### REL-02

**Status: Done, 10 December 2026**, together with REL-03. All nine acceptance criteria met; evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#rel-02--rel-03-visual-changes).

**Flag changed areas that OCR could not read.** Evidence: OCR never read the "Cancel" button on either side, so "Cancel" → "Discard" produced "No text differences found" while the pixel layer showed a change.

Delivered together with REL-03; the shared acceptance criteria are below.

### REL-03

**Status: Done, 10 December 2026**, together with REL-02.

**Count pixel-only changes.** Evidence: the button, punctuation and case edits (`edit-button`, `subtle-punctuation`, `subtle-case`) report "No text differences found" while the pixel layer reports changes.

#### REL-02 + REL-03: acceptance criteria (refined 10 December 2026, before implementation)

Design: the pixel layer is split into **changed regions**: connected areas of changed pixels, with nearby glyphs merged. A region that a text change already explains is not listed again. Every other region becomes a reviewable change with the new status **Visual**, in two kinds:

- **unread** (REL-02): no OCR text on either side overlaps it ("Unread change: pixels changed where no text was read").
- **same text** (REL-03): it overlaps text that reads the same on both sides, for example a case or punctuation edit while those are ignored, or a styling change ("Pixel change: the text reads the same, but its pixels differ").

1. **Region detection** (pure, `lib/image/pixels.ts`): connected regions of changed pixels on a cell grid, merging glyphs closer than one cell, ignoring specks smaller than a minimum pixel count, and respecting ignore areas. It runs where the pixel layer runs (worker or fallback). _Corrected by REL-06: cells that touch, including diagonally, merge, so marks up to about 15 px apart form one region; regions are now grown in `lib/core/grid.ts` after text rows claim their cells._
2. **Classification** (pure, `lib/core/visual.ts`). A region is _explained_, and not listed, when it overlaps (with a small margin) the box of:
   - a Changed, Removed or Added row on either side, or
   - a Same row whose position moved.

   Otherwise it becomes a Visual row of kind `unread` or `same-text`, with boxes on both screenshots.

3. **Shifted pages.** When most Same rows moved by the same vertical offset (at least 3 rows, at least 60 % within ±2 px of the median, median at least 3 px), regions aren't listed, because without alignment (REL-05) they'd be false alarms. The result is marked incomplete instead: "Content moved by about N px, so visual changes outside text were not checked." This is recorded in `completeness.layoutShift` (ADR-0007).
4. **Review like text changes.** Visual rows appear in the list, the highlights, the status chips ("Visual") and keyboard navigation. They can be marked Expected or Bug, with marks keyed by position.
5. **Headline** (REL-03):
   - "N text differences and M visual changes found." when both exist
   - "No text differences found. M visual changes found." when only visual ones exist
   - "No differences found." only when there are no text differences, no visual changes, and the pixel layer finished for the current inputs and found nothing (otherwise the earlier wording and the completeness warnings apply)
6. **Text metrics unchanged.** Visual rows don't count towards "% matched", "Before elements found", or the existing Same, Changed, Removed and Added counts.
7. **Exports.**
   - JSON: Visual rows go in `changes` with `status: "visual"` and `visual: { kind }`. Existing statuses and fields are unchanged. `completeness` gains `layoutShift` (px or null).
   - CSV, Markdown and HTML list them with the label Visual and the kind.
8. **Corpus.**
   - `edit-button` reports an unread Visual change.
   - `subtle-punctuation` and `subtle-case` report a same-text Visual change.
   - The three no-change controls report **no** Visual rows. `control-shift-down` reports the layout-shift note instead.
   - Text recall and precision (scored without Visual rows) stay as they are or improve.
9. **No regression.** The existing unit and E2E tests pass unchanged, except assertions on the headline that AC 5 deliberately changes (each one listed in the status record). Performance stays within run-to-run noise.

Edge cases, each covered by a test:

- a single changed glyph
- two changes far apart (two regions) against close glyphs (one region)
- a change touching a changed text box (explained)
- a moved Same row (explained)
- a whole-page vertical shift (skipped, with a note)
- a horizontal-only offset of a single row (explained by the move)
- ignore areas (no region)
- an empty pixel layer (no rows)
- a pixel layer that is pending or failed (no Visual rows; REL-01 notes apply)
- Before and After of different widths (mapped through the layer's scale)
- reviews surviving a re-match (keyed by position)

### REL-06

**Status: Done, 10 December 2026.** All eleven acceptance criteria met; evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#rel-06-fixes-from-the-independent-review).

**Fixes from the independent review of REL-02 + REL-03** ([review](reviews/2026-12-10-REL-02-03-review.md), 10 December 2026). Requested by the product owner: fix plan first, then implementation. Delivered on `feature/REL-02-03-visual-changes` before it is merged, because the findings are defects in that feature.

Design:

- The pixel layer stops returning finished regions. It returns a **change grid**: changed-pixel counts and tight bounds per 8 px cell (`lib/core/grid.ts`, pure, shared by the image worker and the core). Regions are grown **after** the text rows have claimed their cells, so a text change can only explain the cells it covers (M3).
- The pixel layer draws both screenshots with the same exact scale (no separate rounding, M1), tries vertical offsets of up to ±3 layer px between Before and After, and diffs at the offset that clearly fits best (H1). The offset is reported.
- The part of a taller Before that the layer cannot cover (it is drawn over After) is reported as not compared (H2).

Acceptance criteria:

1. **Small offsets (H1).** A page moved by 1, 2 or 3 px with no other change lists no Visual changes and no text differences. Offset search: the counts of changed pixels for offsets −3…+3 are compared on a subsample (every row, every 4th column: a vertical offset shows on horizontal edges, so no row may be skipped); a non-zero offset is used only when it at most halves the count at offset 0, ties going to the smaller offset. The text rows are compared to the layer at that offset (a Same row that moved by exactly the offset is not "moved"; the shift check uses the remaining offset). The pixel figure says "aligned by N px" and the JSON export records `summary.pixelOffset` (After px; 0 when not aligned). Corpus: new controls `control-nudge-1` and `control-nudge-2` report no text differences and no Visual rows.
2. **Taller Before (H2).** When Before, scaled to After's width, is more than 1 layer px taller than After, the result is incomplete: `completeness.uncomparedBefore` gives the height in Before px, and the note reads "The Before screenshot is N px taller than After, so its bottom N px were not checked for visual changes." "No differences found." is never shown then. Text in that strip is still compared by OCR. Corpus: new case `height-before-taller` (Before 950 px tall with a block in the extra strip, After 800 px) reports the note.
3. **Exact scale (M1).** Before is drawn at its exact scaled height (not rounded). The `height-before-taller` case (scaled height 890.625 px) lists no Visual changes in the compared area.
4. **No false all-clear (M2).** "No differences found." requires: no text differences, no Visual changes, a complete result, and a pixel share of exactly 0. Otherwise the headline says "No text differences found." A 1×1 or 2×2 px change therefore never reads "No differences found."
5. **Text explains only its own cells (M3).** A cell is explained when it overlaps (4 px margin) a Changed, Removed or Added box, or a moved Same row. Unexplained changed cells are grown into regions (touching cells, including diagonally, so marks up to about 15 px apart merge). Unit cases: an icon 6 px from a changed price is listed; a card background change around a changed price is listed; changes entirely inside a changed text box are not. The criteria in REL-02 + REL-03 AC 1 are corrected to the real merge distance.
6. **Honest controls (M4).** The harness requires zero Visual rows only from `control-identical`, `control-shift-down` and the new nudge controls. `control-colour-only` expects a same-text Visual change and is reported as a **known miss** (REL-04) instead of a pass while it isn't found. Cases may also state an expected status note (`expectStatus`).
7. **Pixel-identical rows (L1).** When pixel verification relabels a pair as Same, `numberChanged` is cleared.
8. **Bounded list (L2).** At most 200 Visual rows are listed: the largest by changed pixels, in display order. The rest are counted in `completeness.visualNotListed` with the note "N more visual changes were not listed.", and the result is incomplete.
9. **Search (L3).** Search also matches a Visual row's label and kind ("visual", "unread", "same text").
10. **Test gaps.** The logic now in `store/selectors.ts` (`useResult`) moves into a pure, unit-tested function in `store/derive.ts`; the hook only wires it. E2E asserts the example's same-text Visual changes and the taller-Before warning.
11. **No regression.** Existing tests pass, except deliberate changes recorded in the status file. Text metrics in the accuracy corpus are unchanged on the existing 31 cases; Visual results on existing cases change only where these criteria say. Performance stays within noise; the offset search costs at most 60 ms on a 1,200 × 8,000 layer in the worker.

Tests, written before the code: `grid.test.ts` (cells, regions, merge distance); `visual.test.ts` (M3 cases, offset handling, cap); `pixels.test.ts` (offset search, exact-height drawing helper, cropped strip); `pipeline.test.ts` (L1); `derive.test.ts` (headline rules, search, the pure layer merge, notes); `completeness.test.ts` (new fields); `export.test.ts` (`pixelOffset`, new completeness fields); corpus cases above; E2E as in AC 10.

### ACC-05

**Status: Done, 10 December 2026.** The gate passed locally and in GitHub CI (on the feature branch, the pull requests and `main`). Evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#acc-05-eng-02-eng-03-ci-gates-and-readme).

**Accuracy gate in CI.** Evidence: until Phase 0 no accuracy measurement existed ([ADR-0006](adr/0006-labelled-accuracy-corpus.md)).

Acceptance criteria:

- A CI job builds, runs `npm run accuracy`, and fails if strict recall, strict precision or control false alarms are worse than the committed baseline in `docs/baselines/`.
- The job uploads `latest.json` as an artifact.
- Thresholds live in one file and change only together with an updated baseline.

Acceptance criteria, refined 10 December 2026 before implementation (approved after the [Phase 1 review](phase-reports/PHASE_1.md)), delivered together with ENG-02 and ENG-03 on `feature/ACC-05-ENG-02-03-ci-gates`:

1. **One thresholds file**, `benchmarks/accuracy/thresholds.json`: the baseline it was taken from, minimum strict recall and strict precision, maximum control false alarms, minimum number of cases (so the corpus can't shrink silently), zero failed Visual checks (known misses allowed), and determinism across repeated runs.
2. **Gate**: `npm run accuracy:gate` reads `benchmarks/accuracy/results/latest.json`, prints each metric with its threshold, and exits 1 on any breach or when the results file is missing. The decision is a pure function, unit-tested: passes at the baseline values; fails for each metric made worse on its own; fails on a failed Visual check but not on a known miss; fails on non-deterministic runs and on fewer cases.
3. **Thresholds change only with a baseline**: a unit test checks that every threshold equals the matching figure in the referenced `docs/baselines/` file.
4. **CI job** `accuracy`: install, Chromium, build, `npm run accuracy -- --repeat 2`, `npm run accuracy:gate`, and upload `latest.json` as an artifact whether the gate passes or not.
5. **Evidence**: the gate passes on today's run locally and on the first CI run. A GitHub runner may read some text differently from the measuring container; if the first CI run differs, the difference is investigated and reported before any threshold changes. Thresholds are never lowered silently.

### ENG-02

**Status: Done, 10 December 2026.** Every gate ran green in GitHub CI.

**CI parity.** Evidence: CI runs lint, typecheck, unit and E2E tests, but not `prettier --check` or knip. `npm run verify` runs types, lint, unit tests and build, but not E2E. The README says `verify` covers "everything CI checks", which isn't accurate.

Acceptance criteria:

- CI adds `prettier --check` and knip.
- The README describes exactly what `verify` and CI each run.

Acceptance criteria, refined 10 December 2026 before implementation:

1. **One command per gate**, as npm scripts with pinned tool versions: `format:check` (Prettier), `lint` (ESLint, 0 warnings allowed), `typecheck`, `deadcode` (knip 6.55.0), `duplication` (jscpd 4.3.0 with the documented settings, failing on any clone: the root cause of finding D2), `test:coverage`, `build`, `test:e2e`, `accuracy` and `accuracy:gate`.
2. **`npm run verify` = the CI `checks` job plus the build**: format, lint, types, unused code, duplication, unit tests with coverage, build. E2E and accuracy need a browser and stay separate scripts and CI jobs.
3. **CI** runs: `checks` (the same scripts as `verify`, without the build), `e2e`, and `accuracy` (ACC-05). It runs on pull requests and on pushes to `main`, `feature/**` and `phase-*/**`, so pushed work branches are checked. Deployment stays limited to `main`.
4. The README and TEST_STRATEGY.md describe exactly what `verify` and each CI job run, using these script names.

### ENG-03

**Status: Done, 10 December 2026.**

**README accuracy fixes** found in Phase 0 validation:

- first-load JavaScript is 215 KB gzipped (README: "about 209 KB")
- the `verify` description (see ENG-02)
- the benchmark range: 9.5–10.5× on the Phase 0 machine (README: 8.8–9.3×, still true as a lower bound; state the machine)
- an Accuracy section linking to the baseline

Acceptance criteria, refined 10 December 2026 (the Phase 1 review found more stale statements):

1. Every figure in the README is measured on 10 December 2026 and names its machine: first-load JavaScript (214.9 KB gzipped), matching benchmark (9.8–10.3×, 2-vCPU container), end-to-end time.
2. The test counts are current (249 unit and integration tests, 17 E2E tests), and the E2E list names the Phase 1 tests (Visual changes, shifted pages, taller Before).
3. The CI sentence matches the workflow after ENG-02.
4. A new Accuracy section gives today's corpus figures and links the baseline, the harness and the gate.
5. "Limitations" no longer says there is no alignment: small vertical offsets are aligned (REL-06); larger and horizontal moves are not (REL-05).

### REL-07

**Status: Done, 11 December 2026.** All eight acceptance criteria met; evidence in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#rel-07-reordered-content).

**Report content reordered between rows.** Proposed by the [implementation audit](IMPLEMENTATION_AUDIT.md) (finding A1, high), 10 December 2026. Evidence: two prices swapped between table rows (Basic £10 ↔ Pro £20) give "No text differences found." with no listed change. Matching pairs identical text wherever it sits, and a moved Same row explains its own pixel change (`lib/core/visual.ts`).

Approved by the product owner on 11 December 2026 as the last Phase 1 item. Design: [ADR-0008](adr/0008-reordered-content-matched-by-position.md).

Acceptance criteria, refined 11 December 2026 before implementation:

1. **Reorders are detected by order inversion.** Two matched pairs in the same column (their Before boxes, or their After boxes, overlap horizontally) whose vertical order is reversed between Before and After, by more than the move tolerance, are both **reordered**. A page shift, an insertion or a removal never inverts order, so it never triggers this.
2. **Reordered items are re-paired by position.** Each reordered Before item is paired with the reordered After item that now sits where it was (same column, overlapping its old line). The pair is Same if the text is equal, otherwise Changed, and its match type is "Matched by position". Strict numbers and pixel verification then apply as usual. A reordered item with no counterpart at its old position keeps its text match, but is marked reordered.
3. **A reordered Same row no longer explains pixel changes.** Only rows that moved with their block explain the pixels under them, so the pixel change of an unpaired reorder is listed as a Visual change.
4. **Swapped prices.** A table of three rows (Basic £10.00, Pro £20.00, Team £30.00) with the first two prices swapped reports exactly two changes: "£10.00 → £20.00" at row 1 and "£20.00 → £10.00" at row 2, both with "Number changed". The headline is "2 differences found."
5. **Single-column reorders.** A list A, B, C reordered to B, A, C reports "A → B" and "B → A" at their positions.
6. **Block moves are untouched.** A removed row (rows below move up), an added row, a 40 px page shift and identical rows keep today's results exactly: unit tests plus every corpus case unchanged.
7. **Corpus:** a new case `struct-swapped-values` (prices swapped in a pricing table) is found strictly. The accuracy gate passes with no existing case worse, and the baseline is updated.
8. **Exports** show the match type "Matched by position" for re-paired rows: JSON `match`, the CSV Match column and the HTML card; Markdown, which has no Match column, adds "(matched by position)" to the status cell, as it does for "(regrouped)".

## Phase 2: Comparison accuracy

### ACC-01

**Position-aware matching.** Status: Done, 15 December 2026 ([ADR-0009](adr/0009-edits-in-place-matched-by-position.md)). Strict recall 69.8 % → 86.0 %, precision 56.6 % → 86.0 % (35 cases); all 8 targeted misses recovered.

Evidence, re-measured on the REL-07 baseline (`accuracy-2026-12-11-rel07.json`, 35 cases, strict recall 69.8 %, 30 of 43): 8 of the 13 strict misses are edits reported as Removed + Added, because the matcher pairs only texts at least 75 % similar ("Account settings" → "Profile settings" is 56 % similar). The other 5 are not position problems: 2 are hidden by the default ignore options (ACC-02), 2 are a bordered button OCR does not read (ACC-04), 1 is low-contrast OCR noise (ACC-04).

Acceptance criteria (refreshed 12 December 2026, before implementation):

1. **Pairing by position.** After text matching and the REL-07 reorder step, a Removed item and an Added item are paired as one Changed row, with the word diff, when they sit in the same place: same line (vertical overlap of at least half the smaller height, after correcting for the vertical shift of the nearest matched pair) and overlapping horizontally.
2. **One-to-one, best overlap first.** Each item is paired at most once; when several candidates qualify, the largest overlap wins.
3. **Real removals and additions stay apart.** A removed item and an added item that do not overlap in position (side by side on one line, or on different lines) stay Removed and Added.
4. **Shifted pages.** Content pushed down by an inserted row is compared at its shifted position, so an edit below an insertion is still paired, and the inserted row stays Added.
5. **Visible as a position match.** Paired rows show "Matched by position" as their match type and "(matched by position)" in the Markdown export, as REL-07 rows do.
6. **In the strategy registry.** Position pairing is a property of the match strategy: on for the fuzzy modes (UI elements, Whole lines, Single words), off for Exact whole lines, whose users ask for exact text matches only.
7. **Measured.** Accuracy harness, run twice: deterministic; strict recall rises above 69.8 % (up to 88.4 % if all 8 are recovered); control false alarms do not rise above 1; no failed visual checks. Thresholds and baseline updated.
8. **Recorded.** Unit tests for criteria 1–6; E2E passes; the decision to turn it on by default is recorded in ADR-0009.
9. **Aligned layouts only** (added 15 December 2026 with ACC-08). Pairing by position runs only when the two layouts line up; on a reflowed layout unrelated text can land on the same spot.

### ACC-08

**Text that wraps differently.** Status: Done, 15 December 2026 ([ADR-0010](adr/0010-text-that-reflows-is-matched-as-a-word-flow.md)). Requested by the product owner on 15 December 2026: comparing a narrow card against a full-width page matched only 7 of 208 rows, because every paragraph wraps at different words and matching compares lines.

Acceptance criteria, written before implementation:

1. **Word-flow matching.** Text that matching leaves unpaired is read word by word in reading order and aligned like a document diff; shared runs become Same, so text present on both sides is never reported as a difference because of where it wraps.
2. **Only the edits are reported.** Words that differ inside reflowed text are Changed (when both sides have some), Removed or Added; everything around them is Same.
3. **Moved sections** of at least 4 words in the same order are Same.
4. **No coincidences.** A shared run needs 3 words or 15 letters, judged per sentence; a whole short sentence next to a matched one counts. A run never takes the opening words of another paragraph.
5. **Line-sized rows.** Every Same row covers one line on each side, so highlights stay word-sized; rows show "Matched in text flow".
6. **Layout detection.** Exact matches decide whether the layouts line up; position steps (REL-07, ACC-01) run only on aligned layouts.
7. **Honest result.** On different layouts, no Visual rows are listed, the result is marked incomplete (`layoutsDiffer`), and the status line says how the text was compared.
8. **No regression.** Same-layout results unchanged: the 35 existing benchmark cases give identical results.
9. **Measured and tested.** Three new benchmark cases (control, edits, moved paragraphs), fully correct; unit tests for alignment, flow, layout and completeness; an E2E test loading a reflowed pair; long pages compared in well under a second.

### ACC-02

**Default text options.** Evidence: `DEFAULT_OPTIONS` ignores case and punctuation, so "Save changes" → "Save Changes" and a removed comma are not reported (2 strict misses).

Acceptance criteria:

- Decision recorded in an ADR. Options:
  - (a) strict defaults
  - (b) keep the current defaults but report case and punctuation edits as a "Minor" severity
  - (c) presets ("Copy review: strict" / "Functional: lenient")
- Recommendation: (b). **Decided by the product owner on 10 December 2026: (b).** The ADR is written when ACC-02 starts (Phase 2).
- Corpus expectations updated to the decided behaviour.

### ACC-03

**Options in exports.** The JSON export records names, summary and changes, but not threshold, ignore options, mode, language or ignore areas. A result can't be reproduced from the export.

Acceptance criteria: the JSON and HTML exports include the options. The JSON stays backward compatible (an added field only).

### ACC-04

**OCR robustness.** Evidence: text inside a bordered white button was not read on either side, and 13 px light grey text produced 6 false alarms.

Acceptance criteria:

- Investigate preprocessing (contrast normalisation, border-line removal, a re-read of small regions at a higher scale) and record the findings.
- Adopt only changes that improve the harness without slowing the median by more than 20 %.
- Cases `edit-button` and `render-low-contrast` pass, or the residual risk is documented with REL-02 covering it.

### REL-04

**Pixel sensitivity.** Evidence: per-channel tolerance 40 at no more than 1,200 px width. A real ink change (`#111827` → `#1f2937`) reported "Pixels identical".

Acceptance criteria:

- Tolerance is configurable with a sensible default, chosen using perceptual colour difference (ΔE) or a lower channel threshold plus a minimum region size, validated on corpus controls (antialiasing must not raise false alarms).
- The layer resolution is no longer capped at 1,200 px when the device can afford it.

### REL-05

**Alignment-tolerant pixel diff.** Evidence: a 40 px vertical shift with no text change marks 3.1 % of pixels changed.

Acceptance criteria: estimate a global (and later per-band) vertical offset from matched text positions, and diff after aligning. The `control-shift-down` case reports under 0.1 %.

Added evidence from REL-02 + REL-03 (10 December 2026): without per-band alignment, elements that move with a local shift are listed as unread Visual changes. 12 such knock-on rows appear in 4 corpus cases (`struct-removed-row` 4, `struct-added-row` 3, `render-button-on-dark` 3, `subtle-case` 2): button borders and an unread "Cancel" label pushed by a removed row, an added row or a wider neighbouring button. The product owner accepted these knock-on rows on 10 December 2026 as a known limitation until this item lands. With per-band alignment, these cases should report no knock-on Visual rows, and the whole-page shift note from REL-03 should no longer be needed for `control-shift-down`.

### ACC-06

**Grow the corpus**: real product screenshots (anonymised, with permission), mobile sizes, dark-mode UIs, two non-English languages, tables, long tall pages. Each new weakness becomes a case before it's fixed.

### SEC-01

**Content-Security-Policy.** The static export can carry a `<meta http-equiv="Content-Security-Policy">` with `connect-src 'self' https://cdn.jsdelivr.net` (needed for non-English models), `worker-src 'self' blob:` and `script-src 'self' 'wasm-unsafe-eval'` (plus a hash for the inline theme script).

Acceptance criteria: the privacy E2E test passes, plus a new test that shows a cross-origin `fetch` from the page is blocked.

### SEC-02

**CI hardening.** Evidence: `ci.yml` declares no `permissions:`, so it gets the repository's default token permissions. All workflows pin actions by major tag (`@v5`), not commit SHA. Details: [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md#3-threats-and-controls).

Acceptance criteria:

- `ci.yml` sets `permissions: contents: read`.
- Actions are pinned to full commit SHAs, with a version comment, and Dependabot keeps them updated.
- CI and deploy still pass.

### ENG-01

**Coverage.** Unit coverage today: `lib/ocr` 41 %, `lib/image` 52 %, `store` (hooks) 62 %. These modules are exercised by E2E, but regressions there are slow to diagnose.

Acceptance criteria: test the OCR adapter's strip logic and second pass with a fake worker, the image adapter with fake canvases, and the selector hooks with React Testing Library (or by extracting more pure logic). Each folder reaches at least 80 % lines.

### ACC-07

**Compression and rendering-noise controls.** Proposed by the audit (A2): an unchanged page recompressed as JPEG (quality 75) gives 1 text and 2 Visual false alarms.

Acceptance criteria (proposed): new controls for JPEG at quality 75 and 90 and for a font-hinting difference; false alarms measured, then reduced to 0 on these controls (with REL-04), with no loss of recall.

### ENG-09

**Versioned result schema and contract tests.** Proposed by the audit (A4): the JSON export has no format version and no contract test, which every CI consumer will depend on.

Acceptance criteria (proposed): JSON gains `formatVersion` and the active options (with ACC-03); a JSON Schema file in the repository; a contract test validates exporter output against it; any shape change bumps the version, with a changelog entry.

### ARC-01

**Headless comparison function.** Proposed by the audit (§6): the end-to-end comparison is split across the session slice and React hooks, which blocks a CLI, SDK, batch comparison and an MCP server.

Acceptance criteria (proposed): `compareScreenshots(inputs, adapters, options)` in `lib/core` returns the result and its completeness without React or Zustand; the store uses it; all E2E tests and the accuracy gate pass unchanged; a unit test runs it with fake adapters.

### TXT-01

**Report text size changes.** Requested by the product owner, 11 December 2026. Evidence: a line enlarged from 28 to 34 px with the same words gives "No text differences found. 2 visual changes found.", so the size change only appears as an unexplained visual change. Intent: a Same row whose text height changes beyond a tolerance is reported as "Text size changed", and Settings → Ignore gains "Text size" to suppress it. Acceptance criteria are written when the item is planned; it sits next to ACC-02 because both decide which text differences are reported by default.

### INP-01

**Image from a URL.** Requested by the product owner, 11 December 2026. Intent: either side can be loaded by pasting an image URL; the browser fetches it, so nothing passes through a server. Caveat: only servers that allow cross-origin requests (CORS) can be fetched, and the error message must say so plainly. Acceptance criteria are written when planned.

## Phase 3: Platform foundations

### ENG-06

**Layer-boundary lint.** ESLint `no-restricted-imports` per folder so `lib/core`, `lib/export`, `lib/view` and `lib/image/pixels.ts` can't import React, the store, the DOM or Node built-ins. CI fails on violations.

### VRT-01

**Node adapters** per [ADR-0005](adr/0005-node-adapters-behind-shared-interfaces.md).

Acceptance criteria:

- the same `compareText` output for the corpus in Node and in the browser, given identical OCR input
- OCR parity measured and documented
- no change to the browser app

### VRT-02

**CLI**: `screenshot-compare before.png after.png --format json|junit --fail-on changed,removed,added` (exact interface defined first). Runs fully offline for English. Exit codes: 0 no unexpected changes, 1 changes, 2 incomplete comparison (per ADR-0007).

### INP-02

**Web page from a URL.** Requested by the product owner, 11 December 2026. Intent: the CLI (VRT-02) takes page URLs, captures them with Playwright on the user's machine at a fixed viewport, and compares the captures. Capturing stays local, so no screenshot leaves the machine. Depends on VRT-01 and VRT-02. Acceptance criteria are written when planned.

### VRT-06

**Review sessions**: save options, ignore areas and review marks (not the screenshots, unless the user chooses to) to a local JSON file, and reload them.

## Phase 4: Visual regression workflow

### VRT-03

**Baselines** on disk (CLI) and in the browser (file-based import and export, no server): approve a screenshot as the baseline, compare against it, and update it with review.

### VRT-04

**Batch comparison**: match files by name across two folders, compare all of them, and summarise with the worst status first.

### VRT-05

**GitHub Action** wrapping the CLI, posting a summary to the job and attaching the HTML report as an artifact. Screenshots never leave the runner.

## Phase 5: Hardening

### ENG-04

Playwright projects for Firefox and WebKit. Run the accuracy harness in each and record result differences (WebAssembly core variants may differ).

### ENG-07

`@axe-core/playwright` checks on the start screen, review screen and dialogs, with zero serious violations.

### ENG-08

Profile the tall page (7.9 s for 1280 × 3200 against 2.6 s for 1280 × 800) and a 50-pair batch. Budget: a tall page under 2× the time of its area-equivalent.

## Any time

### ENG-05

**Dependency updates.** As of 10 December 2026:

- patch updates: `next` 16.5.1, `eslint-config-next` 16.5.1, `@tanstack/react-virtual` 3.14.33, the fonts 5.3.1
- minor updates: `tailwindcss` and `@tailwindcss/turbopack` 4.3.5
- major updates: `typescript` 7, `@types/node` 26. Each major update is a separate, tested change.
- `npm audit`: 0 vulnerabilities.

### UX-01

**Status: Done, 11 December 2026.** Requested by the product owner: matching text was drawn with a grey rounded box and an underline that ran through the letters, which made it hard to read and looked distorted.

Acceptance criteria, written before implementation:

1. **Exact matches are light green.** Same text that is identical on both sides is highlighted with a light green fill only: no underline and no outline.
2. **The letters are never covered.** The fill extends 2 px beyond the OCR box, so the ascenders and descenders stay clear. No line or ring is drawn on matching text.
3. **Equivalent matches stay grey.** Same text that is equal only because of the ignore options (case, punctuation) or identical pixels keeps the neutral grey fill, without an underline, so "exact" and "treated as equal" can still be told apart.
4. **Selection and hover stay visible without a ring.** A selected match has a deeper fill in its colour, a hovered one a slightly deeper fill (revised 11 December 2026 at the product owner's request: rings made text harder to read).
5. **Differences are unchanged.** Changed, Removed, Added and Visual highlights keep their colours and underline. (Superseded the same day by [UX-02](#ux-02), which removes the underline everywhere.)
6. **Tested.** Unit tests cover the exact / equivalent / no-match classification (`lib/view/overlay.ts`); screenshots of the example comparison checked in light and dark mode, and with a match selected.

### UX-02

**Status: Done, 11 December 2026.** Requested by the product owner after UX-01: remove the underline and ring from every comparison highlight and show each status by colour alone.

Acceptance criteria, written before implementation:

1. **Fill only, for every status.** Changed, Removed, Added, Same and Visual highlights are a plain colour fill: no underline, no outline, no ring, in any state.
2. **Distinct colours.** Removed red, Added yellow, Same (exact) green, Same (equivalent) grey. Changed moves from amber to blue so it can't be confused with Added's yellow; Visual stays pink. The status chips, the list and the HTML export use the same colours.
3. **Readable.** The fill extends 2 px beyond the OCR box so letters are never covered; status text colours meet WCAG AA (at least 4.5:1) in light and dark mode.
4. **Selection and hover without a ring.** Hover deepens the fill a little and selection deepens it more.
5. **Tested.** Unit tests for the fill rule (`lib/view/highlight.ts`): no underline or ring in any state; rest, hover and selection strengths. Screenshots of both viewers checked.

## Phases 6–8: proposed by the product owner, 11 December 2026

Added after the [implementation audit](IMPLEMENTATION_AUDIT.md#6-architectural-readiness). Acceptance criteria are written when each phase is planned; the notes below record the intent and the prerequisites the audit identified.

### VIS-01

**Region categories for Visual changes.** Label each Visual change with what kind of change it is (an icon, a colour, a layout move, an image), as a typed field next to the existing kind. Prerequisites: REL-04 (colour tolerance), REL-05 (alignment). Labels must be deterministic and measured on the corpus; anything AI-assisted stays secondary and labelled (product principle 3).

### RUL-01

**Business rules.** Rules checked after matching, with rule IDs in results: for example "prices must not change", "this region may change", "these words are expected to change". Prerequisites: ENG-09 (versioned schema), ARC-01. Needs an ADR for the rule model.

### SDK-01

**Reusable SDK.** A documented public API over the headless comparison function, with Node adapters. Prerequisites: ARC-01, ENG-09, VRT-01, ENG-06.

### PWT-01

**Playwright integration.** A matcher or fixture that compares a page against a baseline screenshot with the same engine. Prerequisites: SDK-01, VRT-03 (baselines).

### MCP-01

**Local MCP server.** Lets an AI assistant run comparisons on the user's machine. Prerequisites: SDK-01, and first an ADR on privacy: results returned to an AI client leave the comparison engine, so the project rule "do not transmit screenshots externally without approval" needs an explicit decision on what may be returned (results only, never images, by default).
