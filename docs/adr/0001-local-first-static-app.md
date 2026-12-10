# ADR-0001: Local-first, a static app that processes everything in the browser

- Status: Accepted (recorded retrospectively in Phase 0)
- Date: 10 December 2026

## Context

Screenshots of unreleased products, internal tools and customer data are sensitive. Many visual-testing services upload them. The product's main promise is that it doesn't.

## Decision

Ship the app as a static export (`output: "export"` in `next.config.ts`) with no server code. Decode, OCR, diff and compare in the browser. Serve every asset needed for English from the app's own origin.

## Consequences

- No hosting cost beyond static files. Deployable to GitHub Pages or any static host.
- Privacy is verifiable: `tests/e2e/privacy.spec.ts` asserts no uploads or cross-site requests.
- Processing speed depends on the user's device (median 2.8 s per 1280 × 800 pair on a 2-vCPU container).
- Heavy assets: one WebAssembly core (about 3.9 MB) and the English model (2.95 MB) load on the first comparison. The browser caches them afterwards.
- Future CI and CLI use needs the same logic outside the browser; see ADR-0005.
