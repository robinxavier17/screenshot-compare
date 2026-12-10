# ADR-0004: One Zustand store in slices, with pure derivations

- Status: Accepted (recorded retrospectively in Phase 0)
- Date: 10 December 2026

## Context

The UI has async work (loading, OCR, pixel diff) that can be overtaken by newer input, plus many views of the same result (list, highlights, summary, exports).

## Decision

One Zustand store composed of four slices (session, review, view, ui). Async work checks generation counters before writing. Summaries, filters and the status line are pure functions in `store/derive.ts`, wrapped by memoised hooks in `store/selectors.ts`.

## Consequences

- Stale OCR runs are discarded (unit-tested in `tests/unit/session.test.ts`).
- Derived data is unit-tested without React.
- The React hooks in `selectors.ts` are covered only by E2E tests (62 % line coverage for `store/`).
