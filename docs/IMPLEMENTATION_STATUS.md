# Implementation status

Read this first at the start of every session (project instructions, "Session continuity").

|                   |                                                                                 |
| ----------------- | ------------------------------------------------------------------------------- |
| Active phase      | **Phase 0, Baseline: complete, awaiting review**                                |
| Active feature    | None. Phase 1 starts after approval.                                            |
| Last updated      | 10 December 2026                                                                |
| App code baseline | `9da1a75` on `main` (unchanged by Phase 0)                                      |
| Phase 0 branch    | `phase-0/baseline` (proposed; not yet committed, see [Next steps](#next-steps)) |

## Phase 0: what was done

1. Analysed the whole repository: 90 tracked source files: about 5,400 lines of app code, plus about 1,800 lines of tests and scripts. Layer boundaries were checked by reading every `lib/` import.
2. Ran every existing quality check (results below).
3. Validated each claim in the README against the code or a new measurement. See [PHASE_0_ASSESSMENT.md](PHASE_0_ASSESSMENT.md#claim-validation).
4. Built an accuracy harness (`tests/accuracy`, [ADR-0006](adr/0006-labelled-accuracy-corpus.md)) with 26 labelled cases and measured the baseline twice.
5. Measured performance: end-to-end per pair, matching benchmark, bundle and asset sizes.
6. Wrote the governing documents: requirements, architecture, roadmap, backlog, test strategy, this status file, traceability, and seven ADRs. Saved the project instructions as [PROJECT_INSTRUCTIONS.md](PROJECT_INSTRUCTIONS.md), a tracked file: `AGENTS.md` is git-ignored in this repo, so it holds only a pointer.

No product feature was added or changed. The only code added is measurement tooling (`tests/accuracy/*`, `tests/unit/accuracy-score.test.ts`), an `accuracy` npm script, a knip entry for it, and one `.gitignore` line for the harness's output folder.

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

| Measure                                                | Value                                                                                                                   |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| End to end, 1280 × 800 pair (load both files → result) | median **2.8 s** (range 2.3–3.4 s; first, cold run 3.4 s)                                                               |
| End to end, 2560 × 1600 (HiDPI)                        | 3.4 s and 2.9 s in the two runs                                                                                         |
| End to end, 1280 × 3200 (tall)                         | 7.9 s and 7.4 s in the two runs                                                                                         |
| Matching benchmark (`npm run bench`)                   | 300 × 300 items: 28 ms (9.5× faster than textbook); 800 × 800: 193 ms (10.5×)                                           |
| First-load JavaScript                                  | 215 KB gzipped (CSS 8 KB)                                                                                               |
| Loaded at first comparison                             | OCR wrapper 7 KB gz; Tesseract worker 111 KB; one WebAssembly core (about 3.9 MB, of 3 variants); English model 2.95 MB |

## Blockers and known limitations

- No blockers.
- The corpus is synthetic, English only, and rendered by Chromium; real-world accuracy may differ (ACC-06).
- Timings come from a 2-vCPU container, not a typical laptop. They are comparable run to run, not absolute.
- Cross-browser behaviour, accessibility (automated) and memory use were not measured.
- Not re-verified in Phase 0: the README statement that the privacy test "has been checked to fail when an upload is injected" (a past mutation check). The test itself passes.

## Next steps

1. **Product owner review** of this assessment, the backlog priorities and the three proposed ADRs (0005, 0006 CI gate, 0007).
2. **Decision needed**: default handling of case and punctuation (ACC-02).
3. Commit Phase 0 on a branch `phase-0/baseline` (commands in the Phase 0 summary). Nothing has been pushed.
4. After approval: **Phase 1**, starting with **REL-01** (surface degraded comparisons), then REL-02 and REL-03 together, then ACC-05 and ENG-02.

## History

| Date        | Phase | Summary                                                                         |
| ----------- | ----- | ------------------------------------------------------------------------------- |
| 10 Dec 2026 | 0     | Baseline assessment, accuracy harness, governing documents. No product changes. |
