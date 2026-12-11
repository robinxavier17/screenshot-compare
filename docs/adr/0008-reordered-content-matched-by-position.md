# ADR-0008: Reordered content is matched by position

- Status: Accepted by the product owner on 11 December 2026 (REL-07 approved as the last Phase 1 item; design recorded here)
- Context: [implementation audit](../IMPLEMENTATION_AUDIT.md), finding A1

## Context

Matching pairs Before and After items by text: the best-scoring, then nearest, pair wins. When two values swap places (two prices in a pricing table, two names in a list), each value still finds its identical twin, so both pairs are Same. The pixel layer sees the change, but a moved Same row explains the pixels under it. The result was "No text differences found." with nothing listed: a changed page that looked clean.

## Decision

1. **Detect reorders by order inversion.** Two matched pairs in the same column whose vertical order is reversed between Before and After are reordered. Shifts, insertions and removals preserve order, so they are never reported as reorders.
2. **Re-pair reordered items by position.** For a reviewer, what matters is what each position now shows: row 1's price went from £10.00 to £20.00. Each reordered Before item is paired with the reordered After item now at its old position. The pair is Same or Changed by its text, with the match type "Matched by position".
3. **No new status.** Re-paired rows are ordinary Changed (or Same) rows, so filters, keyboard review, exports and the accuracy harness work unchanged. A new "Moved" status was considered and rejected for now: it would need its own review semantics and export field, and would still not say what each position shows.
4. **Reordered rows don't explain pixels.** A reordered Same row that found no counterpart keeps its text match but no longer explains the pixels under it, so the change is listed as a Visual change.

## Consequences

- Swapped values are reported as two Changed rows at the right places, with strict-number flags.
- A reordered list is reported per position, which can read as "A → B" and "B → A" rather than "A moved down". This is accurate for content review; a "Moved" view can come later (VIS-01) without changing this model.
- Identical items swapping places stay invisible, which is correct: the page looks the same.
- Mislocated removals among identical rows (audit A3) are not addressed here; that is ACC-01 (position-aware matching).
