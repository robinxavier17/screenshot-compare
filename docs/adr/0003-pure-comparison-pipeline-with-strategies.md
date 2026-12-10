# ADR-0003: A pure comparison pipeline with swappable strategies

- Status: Accepted (recorded retrospectively in Phase 0)
- Date: 10 December 2026

## Context

Settings (threshold, ignore options, compare mode, ignore areas) change often during review. Re-reading text on every change would take seconds. Comparison logic must also be testable without a browser, and reusable outside it.

## Decision

`compareText` in `lib/core/pipeline.ts` is a pure, synchronous function: group → drop ignored → guard size → match → pixel-verify. Grouping (`elements`, `lines`, `words`) and matching (`fuzzy`, `exact`) are strategies in registries in `lib/core/strategies.ts`. Pixel verification is injected as a function, so the core never touches the DOM.

## Consequences

- Settings re-run in milliseconds, and the core has 99 % statement coverage with fast unit tests.
- `lib/core` imports nothing outside itself (validated in Phase 0), so a Node adapter can reuse it unchanged.
- The current fuzzy matcher scores text only and ignores position, which causes the main accuracy gap measured in Phase 0. A position-aware strategy (ACC-01) can be added as a new registry entry without touching callers.
