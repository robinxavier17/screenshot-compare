# ADR-0009: Edits in place are matched by position

- Status: Accepted, 12 December 2026 (ACC-01, the first Phase 2 item, which the product owner started on 12 December 2026). The decision to turn it on by default rests on the accuracy measurements below.
- Context: [ACC-01](../BACKLOG.md#acc-01); builds on [ADR-0008](0008-reordered-content-matched-by-position.md)

## Context

Text matching pairs Before and After items only when their texts are at least 75 % similar (the default threshold). An edit that replaces most of a label, such as "Account settings" → "Profile settings" (56 % similar) or "5" → "7", leaves one Removed and one Added item at the same place. On the REL-07 baseline this caused 8 of the 13 strict misses and 16 of the 23 false alarms. Lowering the threshold was rejected: it would pair unrelated texts anywhere on the page.

## Decision

1. **Pair leftovers that occupy the same place.** After text matching and the REL-07 reorder step, a Removed and an Added item are paired as one Changed row when they are on the same line (vertical overlap of at least half the smaller height) and overlap horizontally.
2. **Correct for local shifts.** Each Before item is compared at the vertical shift of the matched pair just above it and the one just below it, so content pushed down by an inserted row is compared where it now is.
3. **One-to-one, best placement first.** Candidates are ranked by placement (vertical overlap share × horizontal overlap share), then by text similarity, so the most plausible pairing wins and the rest stay Removed or Added.
4. **Reuse "Matched by position".** Paired rows carry `repositioned: true`, the flag ADR-0008 introduced, so the UI shows the match type "Matched by position" and the Markdown export "(matched by position)". No new status or field.
5. **A strategy property, on by default.** `pairByPosition` is part of the match strategy: on for the fuzzy modes (UI elements, Whole lines, Single words), off for Exact whole lines, whose users ask for exact text matches only.

## Evidence

Accuracy harness, 35 cases, run twice, deterministic ([baseline](../baselines/accuracy-2026-12-12-acc01.json)):

| Measure              | REL-07 baseline | With ACC-01 |
| -------------------- | --------------- | ----------- |
| Strict recall        | 69.8 %          | 86.0 %      |
| Strict precision     | 56.6 %          | 86.0 %      |
| False alarms         | 23              | 6           |
| Control false alarms | 1               | 1           |
| Fully correct cases  | 25              | 28          |
| Failed visual checks | 0               | 0           |

The built-in example drew a field replaced by another in the same place ("Postal address" → "Phone number"); it is now one Changed row, matched by position, and the example gained a pure removal (the user's name in the header) so it still shows every status. Two E2E tests were updated to match. The lenient score was adjusted in the same change: it now also credits a Changed row that covers part of a labelled change, as it already did for a Removed + Added pair covering the same parts (case `render-mono`, "5" → "7" inside "5 of 10"). Strict figures do not depend on this rule.

## Consequences

- In-place edits read as one change with a word diff instead of two unrelated rows.
- A genuine removal and a genuine addition that happen to occupy exactly the same place are reported as one change. On a screenshot the two cannot be told apart, and "this place now shows different text" is what the reviewer needs to see.
- Positions are compared only when the layouts line up ([ADR-0010](0010-text-that-reflows-is-matched-as-a-word-flow.md)): on two different layouts, unrelated text can land on the same spot.
- Cost is quadratic in leftover items only: 28 ms for 600 × 600 leftovers, measured directly; the existing size guard (`MAX_PAIRS`) bounds larger inputs.
