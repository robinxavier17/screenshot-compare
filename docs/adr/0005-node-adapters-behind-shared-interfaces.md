# ADR-0005: Node.js adapters behind the same interfaces as the browser

- Status: Proposed (for Phase 3)
- Date: 10 December 2026

## Context

The objective is a visual regression testing platform: comparisons must run in CI without a browser UI and without sending screenshots anywhere. Today, image decoding, OCR and the pixel layer exist only as browser adapters.

## Decision (proposed)

- Keep `lib/core`, `lib/export`, `lib/view` and `lib/image/pixels.ts` runtime-neutral (enforced by an ESLint import rule, ENG-06).
- Introduce an `ImageSource` interface (decode to RGBA plus size) next to `OcrProvider`.
- Add `lib/node/` with Node implementations: image decoding (one small, well-maintained dependency, chosen in a separate ADR), and Tesseract.js's Node worker using the same bundled English model and the same settings.
- A thin orchestration module, used by both the store and the CLI, runs: load → OCR → pixel layer → `compareText`.

## Consequences

- One comparison engine, two runtimes. Results can be checked for parity using the accuracy corpus.
- Requires an image-decoding dependency for Node (to be justified against "no unnecessary dependencies").
- The browser app's behaviour must not change. The accuracy harness is the regression check.
