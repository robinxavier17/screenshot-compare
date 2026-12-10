# Phase 0 assessment

|                   |                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date              | 10 December 2026                                                                                                                                                                                              |
| Scope             | Analyse the repository, run the existing quality checks, establish accuracy and performance baselines, validate earlier claims against the code, and create the governing documents. No new product features. |
| App code assessed | `9da1a75` (`main`), unchanged                                                                                                                                                                                 |
| Measured data     | [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#baseline-results), [`baselines/accuracy-2026-12-10.json`](baselines/accuracy-2026-12-10.json)                                                             |

## Summary

**Engineering quality is high.** Every static check passes with no findings. The comparison core is pure, 100 % line-covered and independent of the UI and the runtime. All 95 unit tests (100 with Phase 0's) and 11 real-OCR E2E tests pass. There are no vulnerabilities, and privacy is tested.

**Comparison accuracy is the weak point, and until now it was unmeasured.** On a new labelled corpus of 26 cases, the app reports the right change with the right label 63.9 % of the time (strict recall), and half of what it reports is exactly right (strict precision 50 %). Most of the gap is labelling: the change is shown, but as a removal plus an addition. Counting those, recall is 86.1 %.

**Some results look cleaner than the evidence.** A changed button label produced "No text differences found". The headline ignores pixel changes, and a pixel-layer failure disappears silently. This conflicts with the project rule "never silently treat incomplete comparisons as successful", so fixing it comes first in the plan.

**The platform objective is not started.** Visual regression testing in CI needs the engine to run in Node.js. The architecture is ready for that (pure core, an adapter interface for OCR), but no Node adapter, CLI or baseline store exists.

## Strengths (verified)

- **Clean layering.** `lib/core` imports nothing outside itself. `lib/export` and `lib/view` depend only on the core. Browser-specific code is confined to `lib/image` (except `pixels.ts`), `lib/ocr/tesseract.ts`, `store/`, `features/` and `workers/`.
- **Determinism.** Two full harness runs gave identical output for all 26 cases.
- **Performance.** A 2.8 s median per 1280 × 800 pair on a 2-vCPU container. Matching is 9.5–10.5× faster than the textbook algorithm and gives identical results. First load is 215 KB of gzipped JavaScript, with OCR loaded on demand.
- **Robust cases.** Numbers, added and removed rows (including rows that push others down), 11 px text, HiDPI, light-on-dark banners and layout shifts with edits all scored 100 %.
- **Privacy.** No backend, OCR assets served by the app itself, and a network test that passes.

## Weaknesses (verified, prioritised)

| #   | Weakness                                                        | Impact                                                                                             | Evidence                                                                                    | Backlog                           |
| --- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | Degraded or partial results look clean                          | A reviewer can sign off a page with an unread change                                               | `edit-button` case; `.catch(() => undefined)` in the session slice; headline ignores pixels | REL-01, REL-02, REL-03            |
| 2   | Position-blind matching                                         | 8 of 13 strict misses: edits shown as Removed + Added                                              | Similarity 0.21–0.56 for the missed pairs; the matcher requires ≥ 0.75                      | ACC-01                            |
| 3   | OCR misses some UI text                                         | Text in a bordered button unread on both sides; light grey 13 px text misread (6 false alarms)     | Probe of OCR output; `render-low-contrast` case                                             | ACC-04 (REL-02 limits the damage) |
| 4   | Pixel layer insensitive to subtle colour and blind to alignment | Real ink change reads "Pixels identical"; a pure 40 px shift reads 3.1 % changed                   | `control-colour-only`, `control-shift-down`                                                 | REL-04, REL-05                    |
| 5   | Defaults hide case and punctuation edits                        | 2 strict misses; a copy reviewer would want them                                                   | `DEFAULT_OPTIONS`                                                                           | ACC-02 (decision)                 |
| 6   | No browser-enforced privacy                                     | Privacy depends on code staying correct                                                            | No CSP in `app/` or the build                                                               | SEC-01                            |
| 7   | Uneven unit coverage                                            | OCR 42 %, image 50 %, store hooks 61 % (lines)                                                     | Coverage report                                                                             | ENG-01                            |
| 8   | CI and `verify` don't match                                     | Formatting and unused code are not checked in CI. `verify` skips E2E, which the README doesn't say | `ci.yml`, `package.json`                                                                    | ENG-02, ENG-03                    |
| 9   | Untested input paths                                            | Drag and drop, paste, size limits and linked scroll have no automated test                         | Search of `tests/`                                                                          | Added to ENG-01 scope             |
| 10  | Browser-only engine                                             | No CLI, CI or baseline workflow                                                                    | Architecture review                                                                         | VRT-01 to VRT-05                  |

## Claim validation

Every factual claim in the README (and those made in earlier sessions) was checked against the code or re-measured on 10 December 2026.

| Claim                                                                                                                | Result                                                    | Evidence                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Screenshots never leave the device                                                                                   | ✅ Verified                                               | Privacy E2E passed; only `fetch` in the app code is for the bundled example images (`session.ts`) |
| The OCR engine ships with the app                                                                                    | ✅ Verified for English                                   | `copy-ocr-assets.mjs`; `langPath` set only for bundled languages                                  |
| Other languages download once from jsDelivr                                                                          | ✅ Verified                                               | Tesseract's default `langPath` (worker-script source); the app leaves it unset for non-English    |
| The OCR model is cached by the browser; the theme is saved; screenshots are never stored                             | ✅ Verified                                               | Only `localStorage` use is the theme; Tesseract's default cache is not overridden                 |
| Word-level diff on both screenshots                                                                                  | ✅ Verified                                               | `wordDiff` unit tests; E2E example test                                                           |
| The pixel layer "tints every changed pixel, including … colours"                                                     | ⚠️ Overstated                                             | Per-channel tolerance 40 at ≤ 1,200 px wide; a real colour change read "Pixels identical"         |
| Layout chosen from the screenshots' shape                                                                            | ✅ Verified                                               | Unit "prefers stacked for wide screenshots…"                                                      |
| Pixel-verified OCR suppresses misreads                                                                               | ✅ Verified                                               | Unit tests on `verifyRows`                                                                        |
| Ignore case, punctuation, numbers                                                                                    | ✅ Verified                                               | `normalize` tests                                                                                 |
| Light-on-dark second pass                                                                                            | ✅ Verified                                               | `brightMask` tests; `render-light-on-dark` case passes                                            |
| Regrouping split text never hides a change                                                                           | ✅ Verified                                               | Unit regression test (price change)                                                               |
| Ignore areas apply to both screenshots and the pixel diff                                                            | ✅ Verified                                               | Unit and E2E tests                                                                                |
| 12 OCR languages                                                                                                     | ✅ Verified                                               | 12 entries in `OCR_LANGUAGES`                                                                     |
| Keyboard shortcuts N, P, E, B, V, R, ?                                                                               | ✅ Verified in code                                       | `useShortcuts.ts`; N, E, B and ? exercised in E2E                                                 |
| Linked zoom and scroll, Ctrl/Cmd + wheel, Space + drag                                                               | ✅ In code; ⚠️ scroll and pan untested                    | `useViewportZoom.ts`, `usePointerTools.ts`, `linked-scroll.ts`                                    |
| Self-contained HTML report with crops; CSV formula guarding                                                          | ✅ Verified                                               | Exporter unit tests; E2E export test                                                              |
| Architecture patterns (pipeline, strategy, adapter, registry, state machine, slices, command, selectors, union-find) | ✅ Verified                                               | Files and code read in Phase 0                                                                    |
| One Tesseract worker per side                                                                                        | ✅ Verified                                               | `TesseractProvider` keeps a worker per side                                                       |
| Matching "8.8–9.3× faster"                                                                                           | ✅ Holds (measured 9.5–10.5×, identical results)          | `npm run bench`                                                                                   |
| Demo pair "2.9 s"                                                                                                    | ➖ Not re-measured for the demo pair; corpus median 2.8 s | Harness                                                                                           |
| "About 209 KB of gzipped JavaScript"                                                                                 | ⚠️ Drifted: 215 KB                                        | Build measurement                                                                                 |
| 95 unit tests, 11 E2E tests                                                                                          | ✅ Verified                                               | Test runs                                                                                         |
| CI runs lint, typecheck, unit and E2E; deploys to Pages                                                              | ✅ Verified                                               | `ci.yml`, `deploy.yml`                                                                            |
| `npm run verify` runs "everything CI checks"                                                                         | ❌ Inaccurate: verify doesn't run E2E                     | `package.json`                                                                                    |
| The privacy test "has been checked to fail when an upload is injected"                                               | ➖ Not re-verified in Phase 0 (past mutation check)       | —                                                                                                 |
| Requires Node 20.9+, `.nvmrc` pins 22                                                                                | ✅ Verified                                               | `package.json` engines, `.nvmrc`                                                                  |
| Low-confidence rows are flagged                                                                                      | ✅ Verified                                               | `LOW_CONFIDENCE = 70` in `ChangeCard.tsx`                                                         |
| Before is scaled to After's width                                                                                    | ✅ Verified                                               | `pixel-changes.ts`                                                                                |
| Repo history shows only Robin Xavier                                                                                 | ✅ Verified                                               | `git log --all`: every author and committer is Robin Xavier; no co-author trailers                |

## Prioritised plan

The full plan with acceptance criteria is in [BACKLOG.md](BACKLOG.md), and the phases are in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md).

| Order | Item                                            | Why now                                          | Expected effect                                                    |
| ----- | ----------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| 1     | REL-01 Surface degraded comparisons             | Project rule; small and contained                | No silent pixel-layer loss; empty side is a warning                |
| 2     | REL-02 + REL-03 Unread and pixel-only changes   | Closes the "No text differences" false all-clear | `edit-button` flagged; headline counts pixel changes               |
| 3     | ACC-05 + ENG-02 Accuracy gate and CI parity     | Protects every later change                      | CI fails on any accuracy regression                                |
| 4     | ACC-01 Position-aware matching                  | Largest accuracy gain, contained in `lib/core`   | Up to 8 of 13 strict misses fixed (strict recall up to about 86 %) |
| 5     | ACC-02 Default options (decision)               | Cheap once decided                               | Up to 2 more                                                       |
| 6     | ACC-04, REL-04, REL-05 OCR and pixel robustness | Harder; measured by the harness                  | Low-contrast and colour cases                                      |
| 7     | SEC-01, ENG-01, ACC-06, ACC-03                  | Hardening and evidence                           | CSP; ≥ 80 % adapter coverage; bigger corpus                        |
| 8     | VRT-01 → VRT-05 Platform                        | Needs trustworthy, accurate results first        | CLI, baselines, batch, GitHub Action                               |

## Decisions requested from the product owner

1. Approve the phase order (honesty, then accuracy, then platform).
2. ACC-02: how case and punctuation edits are reported by default. Recommendation: report them as "Minor", which keeps today's lenient matching while making the edit visible.
3. ADR-0007 (results declare completeness) and ADR-0005 (Node adapters): accept, or request changes.
4. Whether real product screenshots can be added to the corpus (ACC-06), and from where.
