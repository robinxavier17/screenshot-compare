# ADR-0002: Self-hosted Tesseract.js behind an `OcrProvider` interface

- Status: Accepted (recorded retrospectively in Phase 0)
- Date: 10 December 2026

## Context

OCR must run locally, offline for English, and in a worker so the page stays responsive. Engines may change later (a better model, a Node binding for CI).

## Decision

Use Tesseract.js 7 (WebAssembly LSTM engine) in one worker per side. Copy the worker, cores and English model into `public/ocr` at build time (`scripts/copy-ocr-assets.mjs`). Hide the engine behind `OcrProvider` (`lib/ocr/provider.ts`), so the store depends on the interface, not on Tesseract.

## Consequences

- English works offline. Other languages download once from jsDelivr, which is disclosed in the UI and the README.
- OCR quality bounds accuracy. Phase 0 measured two OCR-caused failures: text in a bordered secondary button was not read at all, and light grey 13 px text was misread. See [the baseline](../IMPLEMENTATION_STATUS.md#baseline-results).
- Tesseract picks a WebAssembly core variant per browser (plain, SIMD or relaxed SIMD). Whether results are identical across variants is not yet measured (ENG-04).
