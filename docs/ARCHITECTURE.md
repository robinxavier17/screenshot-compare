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
| Pixel routines        | `lib/image/pixels.ts`                                          | nothing                      | Any                                                                    | Pure typed-array code: diff, bright mask, region difference.                                              |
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
3. **Pixel layer** (`lib/image/pixel-changes.ts` → worker): Before is scaled to After's width, both are drawn at no more than 1,200 × 8,000 px, and every pixel whose largest channel difference exceeds 40 is tinted. The share of changed pixels is reported. This runs in the background, and the text comparison does not wait for it.
4. **Compare** (`lib/core/pipeline.ts`, `compareText`), a pure, synchronous pipeline:
   1. group OCR words into items (elements, lines or words strategy);
   2. drop items inside ignore areas;
   3. refuse more than 1,000,000 candidate pairs (`tooMany`);
   4. match greedily: score every pair with the match strategy (fuzzy: banded Levenshtein similarity ≥ threshold, default 75 %; exact), sort by score then distance, claim best pairs first; regroup same-line pieces that OCR split differently;
   5. pixel-verify Changed pairs: if the pixels behind both boxes are near-identical, re-label as Same (`pixelVerified`).
5. **Derive** (`store/derive.ts`): summary, filters and status line, all pure functions.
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

## 5. Privacy design

- Static hosting, no backend, no analytics.
- Tesseract worker, WebAssembly core and English model are copied into the build by `scripts/copy-ocr-assets.mjs` and served from the app's own origin.
- Non-English models are fetched from jsDelivr only when chosen. Tesseract's default, which the app leaves in place for those languages, was confirmed in `node_modules/tesseract.js/src/worker-script/index.js`.
- Only the theme is written to `localStorage`. Tesseract caches the language model in IndexedDB. Screenshots are never stored.
- `tests/e2e/privacy.spec.ts` fails on any request with a body, any non-GET request or any request to another site.
- Gap: there is no Content-Security-Policy, so the guarantee depends on the code staying correct ([SEC-01](BACKLOG.md#sec-01)).

## 6. Known architectural limitations (measured in Phase 0)

| Limitation                                                                                                             | Effect                                                                                              | Evidence                                  | Backlog        |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------- |
| Matching ignores position: a pair below the similarity threshold is never paired, even when it occupies the same spot. | In-place edits are reported as Removed + Added. 8 of the 13 strict misses.                          | Accuracy baseline                         | ACC-01         |
| OCR coverage is not measured. Text that OCR fails to read on both sides is invisible.                                  | A changed button label ("Cancel" → "Discard") gave "No text differences found".                     | Accuracy baseline, probe of the Same rows | REL-02, ACC-04 |
| The status line ignores the pixel layer.                                                                               | "No text differences found" is shown while pixels changed.                                          | Accuracy baseline                         | REL-01, REL-03 |
| Pixel-layer failures are swallowed (`.catch(() => undefined)` in `store/slices/session.ts`).                           | The pixel layer silently disappears.                                                                | Code review                               | REL-01         |
| Pixel diff uses a fixed per-channel tolerance of 40 at no more than 1,200 px width.                                    | Real colour changes (`#111827` → `#1f2937`) show "Pixels identical". HiDPI detail is averaged away. | Accuracy baseline control                 | REL-04         |
| No alignment in the pixel diff.                                                                                        | A 40 px shift with no text change marks 3.1 % of pixels changed.                                    | Accuracy baseline control                 | REL-05         |
| Comparison can only run in the browser.                                                                                | No CLI or CI use.                                                                                   | Architecture review                       | VRT-01         |
