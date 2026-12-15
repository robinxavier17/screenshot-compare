# Architecture

|           |                                                                                      |
| --------- | ------------------------------------------------------------------------------------ |
| Status    | As built at commit `9da1a75` (validated 10 December 2026), plus the target direction |
| Decisions | [Architecture Decision Records](adr/)                                                |

## 1. Overview

Screenshot Compare is a static web app (Next.js static export, React, TypeScript). All work happens in the browser: OCR in a Web Worker running Tesseract compiled to WebAssembly, pixel work in a second Web Worker, and comparison in plain TypeScript on the main thread. There is no server-side code. The host only serves files.

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>features/compare] <--> S[(Zustand store<br/>session · review · view · ui)]
    S --> O[OCR adapter<br/>lib/ocr · Tesseract workers ×2]
    S --> W[Image worker<br/>workers/image.worker.ts]
    S --> C[Comparison core<br/>lib/core · pure]
    UI --> E[Exporters<br/>lib/export · pure]
    UI --> VW[View maths<br/>lib/view · pure]
  end
  Host[(Static host<br/>GitHub Pages)] -- HTML, JS, WASM, eng model --> Browser
  CDN[(jsDelivr)] -. only if a non-English language is chosen .-> O
```

## 2. Layers and dependency rules

Validated by reading every import in `lib/` (Phase 0): the rules below hold today.

| Layer                 | Folder                                                         | May depend on                | Runtime                                                                | Notes                                                                                                     |
| --------------------- | -------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Comparison core       | `lib/core`                                                     | nothing outside itself       | Any (browser, Node, worker)                                            | Types, normalisation, Levenshtein, grouping and matching strategies, pipeline, regions. No DOM, no React. |
| Exporters             | `lib/export`                                                   | `lib/core`                   | Any                                                                    | HTML, CSV, JSON, Markdown builders. The crop function is injected.                                        |
| View maths            | `lib/view`                                                     | `lib/core`                   | Any                                                                    | Highlight geometry, link index, zoom and scroll maths.                                                    |
| Pixel routines        | `lib/image/pixels.ts`                                          | `lib/core/grid.ts` (pure)    | Any                                                                    | Pure typed-array code: diff, bright mask, region difference.                                              |
| Browser image adapter | `lib/image/{load,canvas,worker-client,pixel-changes,probe}.ts` | `lib/core`, `pixels.ts`      | Browser only                                                           | `createImageBitmap`, `OffscreenCanvas`, Web Worker.                                                       |
| OCR adapter           | `lib/ocr`                                                      | `lib/core`, `lib/image/load` | Browser only (`tesseract.ts`); `extract.ts` and `provider.ts` are pure | `OcrProvider` interface + Tesseract implementation.                                                       |
| State                 | `store/`                                                       | everything in `lib/`         | Browser                                                                | Zustand store in four slices; pure derivations in `derive.ts`.                                            |
| UI                    | `features/`, `components/`, `app/`                             | `store/`, `lib/`             | Browser                                                                | React components and hooks.                                                                               |

Rules for new code (from the project instructions):

1. Comparison logic stays in `lib/core` and stays independent of the UI and of the runtime.
2. Browser and Node.js adapters are separate modules behind the same interface (`OcrProvider` today; an image-source interface when a Node adapter is added, see [ADR-0005](adr/0005-node-adapters-behind-shared-interfaces.md)).
3. No module in `lib/core`, `lib/export`, `lib/view` or `lib/image/pixels.ts` may import from React, the store, the DOM or Node built-ins.

## 3. Comparison flow

1. **Load** (`lib/image/load.ts`): each file is checked (20 MB, 50 Mpx scaled, 16,384 px wide limits) and decoded to an `ImageBitmap`.
2. **OCR** (`lib/ocr/tesseract.ts`): one Tesseract worker per side, so both sides are read in parallel. Settings: page segmentation mode 11 (sparse text). Images narrower than 1,800 px are upscaled 2× first. Tall images are read in overlapping strips. A second pass reads light text on dark backgrounds from a mask made in the image worker. Results are cached by image id and language.
3. **Pixel layer** (`lib/image/pixel-changes.ts` → worker). A failure is recorded per input set (`pixelFailure`) and reported as an incomplete result (REL-01). Both screenshots are drawn at After's width by the same exact scale, at no more than 1,200 × 8,000 px (`layerGeometry`). The part of a taller Before below the layer is not compared and is reported (`croppedBefore`, REL-06). Vertical offsets of up to ±3 After px are tried; one that at least halves the changed pixels is used, verified by redrawing Before at that offset (`comparePixels`, REL-06). Every pixel whose largest channel difference exceeds 40 is tinted. The share of changed pixels is reported, and the changed pixels are counted per 8 px cell in a **change grid** (`lib/core/grid.ts`). This runs in the background, and the text comparison does not wait for it.
4. **Compare** (`lib/core/pipeline.ts`, `compareText`), a pure, synchronous pipeline:
   1. group OCR words into items (elements, lines or words strategy);
   2. drop items inside ignore areas;
   3. refuse more than 1,000,000 candidate pairs (`tooMany`);
   4. match greedily: score every pair with the match strategy (fuzzy: banded Levenshtein similarity ≥ threshold, default 75 %; exact), sort by score then distance, claim best pairs first; regroup same-line pieces that OCR split differently;
   5. strict numeric check (FR-103, `lib/core/numeric.ts`): a matched pair whose numbers differ (digits, sign, currency, separators, %) is flagged `numberChanged`, and a Same pair becomes Changed. Skipped when "Ignore numbers" is on or "Strict numbers" is off;
   6. pixel-verify Changed pairs: if the pixels behind both boxes are near-identical, re-label as Same (`pixelVerified`).

   After matching, `classifyLayout` (`lib/core/layout.ts`, [ADR-0010](adr/0010-text-that-reflows-is-matched-as-a-word-flow.md)) decides from exact matches whether the two layouts line up, and `recoverReflow` (`lib/core/flow.ts`, ACC-08) reads the leftover text as a flow of words, aligned by `alignSequences` (`lib/core/align.ts`), so text that wraps differently is Same and only differing words are reported. On aligned layouts only, `repositionReordered` (`lib/core/reposition.ts`, REL-07, [ADR-0008](adr/0008-reordered-content-matched-by-position.md)) finds pairs in the same column whose vertical order is reversed, and re-pairs each with what now sits at its old position ("Matched by position"). A reordered row with nothing at its old position is marked `reordered` and no longer explains the pixels under it. Then `pairByPosition` (`lib/core/position.ts`, ACC-01, [ADR-0009](adr/0009-edits-in-place-matched-by-position.md)) pairs leftover Removed and Added text in the same place as Changed. 7. Visual changes (REL-02, REL-03, REL-06; `lib/core/visual.ts`, added by `applyPixelLayer` in `store/derive.ts` once the pixel layer for the current inputs is ready): cells covered by a Changed, Removed or Added box, or a moved Same row (compared at the layer's alignment offset), are explained. Regions are grown from the remaining cells; each becomes a row with status `visual`, kind `unread` (no text there) or `same-text` (over text that reads the same). At most 200 are listed, the largest. If most Same rows moved by the same vertical offset beyond the alignment, no regions are listed and `layoutShift` is set instead. On different layouts no regions are listed and the completeness record sets `layoutsDiffer`.

5. **Derive** (`store/derive.ts`): summary, filters, status line and the pixel-layer state, all pure functions. `lib/core/completeness.ts` turns the result's empty sides, the pixel-layer state, any layout shift, an uncompared Before strip and unlisted Visual changes into a `Completeness` record ([ADR-0007](adr/0007-results-declare-completeness.md)). The status line, the changes panel and the exports all derive their warnings from it.
6. **Review and export**: review marks are keyed by text and rounded position (`reviewKey`), so they survive re-matching.

The pipeline re-runs instantly when settings or ignore areas change, because OCR results are cached and the pipeline is pure.

## 4. State

One Zustand store composed of four slices (`store/slices`):

| Slice   | Owns                                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------------- |
| session | images, OCR cache, phase (`idle → loading → reading → ready / error`), options, language, ignore areas, pixel layer |
| review  | review marks, selection, hover, filters                                                                             |
| view    | view mode, zoom, tools, linked zoom/scroll, focus, one-shot viewer commands                                         |
| ui      | theme, help, toasts                                                                                                 |

Stale async work is discarded by generation counters, per run and per side.

## 5. Privacy and security

Static hosting, no backend, OCR assets served by the app itself, and screenshots kept in memory only. The data inventory, network surface, threats, controls and open gaps (no Content-Security-Policy yet, CI token permissions) are in [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md).

## 6. Known architectural limitations (measured in Phase 0)

| Limitation                                                                                                                                                                                                 | Effect                                                                                              | Evidence                  | Backlog |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------- | ------- |
| Matching ignores position: a pair below the similarity threshold is never paired, even when it occupies the same spot.                                                                                     | In-place edits are reported as Removed + Added. 8 of the 13 strict misses.                          | Accuracy baseline         | ACC-01  |
| Text that OCR fails to read on both sides is still not read. Since REL-02 its pixel change is listed as an unread Visual change, but without the words.                                                    | "Cancel" → "Discard" shows as "Unread change", not as a text edit.                                  | Accuracy `edit-button`    | ACC-04  |
| Alignment covers only whole-page vertical offsets up to 3 px. Elements that moved with a local shift (rows below a removed row, a neighbour pushed by a wider button) are listed as unread Visual changes. | 14 knock-on Visual rows in 4 corpus cases (REL-06 baseline).                                        | Accuracy, REL-06 run      | REL-05  |
| Pixel diff uses a fixed per-channel tolerance of 40 at no more than 1,200 px width.                                                                                                                        | Real colour changes (`#111827` → `#1f2937`) show "Pixels identical". HiDPI detail is averaged away. | Accuracy baseline control | REL-04  |
| No alignment in the pixel diff.                                                                                                                                                                            | A 40 px shift with no text change marks 3.1 % of pixels changed.                                    | Accuracy baseline control | REL-05  |
| Comparison can only run in the browser.                                                                                                                                                                    | No CLI or CI use.                                                                                   | Architecture review       | VRT-01  |
