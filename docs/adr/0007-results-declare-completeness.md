# ADR-0007: Every result declares its completeness

- Status: Accepted by the product owner on 10 December 2026, including the Visual-row design in the implementation notes. Implemented by REL-01 (`text` per side and `pixels`) and REL-02 + REL-03 (unread areas and `layoutShift`). Extended by ACC-08 (`layoutsDiffer`, [ADR-0010](0010-text-that-reflows-is-matched-as-a-word-flow.md)) and V2-01 (`textCompared`: false when a comparison was skipped as too large, 15 December 2026).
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

## Implementation notes (10 December 2026)

- REL-01 implemented `text` (per side, `read` or `empty`) and `pixels` (`ok`, `pending` or `failed`). An OCR failure still ends in the error state rather than a partial result.
- REL-02 + REL-03 implemented the unread areas differently from the proposal above: instead of a `unreadChangedAreas` list inside `completeness`, each unexplained pixel region becomes a reviewable change with the status `visual` (kind `unread` or `same-text`), so it can be navigated, marked Expected or Bug, and exported like any other change. `completeness` gained `layoutShift` (px or null): when the whole page moved, regions are not listed (they would be false alarms until REL-05 aligns the diff) and the result is incomplete.
- The headline reads "No differences found." only when there are no text differences and no visual changes, the pixel layer finished for the current inputs, and no shift was detected.
- REL-06 (after an independent review) added `uncomparedBefore` (the strip of a taller Before the pixel layer can't cover) and `visualNotListed` (Visual changes beyond the 200 listed), and tightened "No differences found." to a complete result with no changed pixels at all.
- The CLI exit code is still to come (VRT-02).

## Consequences

- Fewer false "all clear" results; reviewers see where to look.
- Some comparisons that look clean today will show warnings. That is intended, and documented in the changelog.
- The JSON export gains a field. Existing fields keep their meaning (backward compatible).
