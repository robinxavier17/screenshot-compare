# ADR-0007: Every result declares its completeness

- Status: Proposed. Partly implemented by REL-01 on 10 December 2026 (`text` per side and `pixels`). `unreadChangedAreas` follows in REL-02. Awaiting product-owner acceptance.
- Date: 10 December 2026

## Context

The project instructions say incomplete comparisons must never be silently treated as successful. Phase 0 found three ways they are today:

1. A pixel-layer failure is swallowed (`store/slices/session.ts`, `.catch(() => undefined)`).
2. Text that OCR cannot read on either side never appears, so a changed button label produced "No text differences found".
3. The headline reports text differences only. Pixel changes outside text are shown as a percentage but don't count as differences.

## Decision (proposed)

Comparison results carry a `completeness` record:

- `ocr`: per side, ok or failed
- `pixels`: ok, failed or skipped
- `unreadChangedAreas`: changed pixel regions that no OCR text covers

The status line, the exports (JSON `completeness` field, HTML banner) and the future CLI exit code are all derived from it. The headline becomes "No differences" only when text, pixels and coverage all agree.

## Consequences

- Fewer false "all clear" results; reviewers see where to look.
- Some comparisons that look clean today will show warnings. That is intended, and documented in the changelog.
- The JSON export gains a field. Existing fields keep their meaning (backward compatible).
