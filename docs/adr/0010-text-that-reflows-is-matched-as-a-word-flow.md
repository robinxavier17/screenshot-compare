# ADR-0010: Text that wraps differently is matched as a flow of words

- Status: Accepted, 15 December 2026 (ACC-08, requested by the product owner on 15 December 2026 after a real comparison of a narrow card against a full-width page found only 7 of 208 rows matching)
- Context: [ACC-08](../BACKLOG.md#acc-08); builds on [ADR-0008](0008-reordered-content-matched-by-position.md) and [ADR-0009](0009-edits-in-place-matched-by-position.md)

## Context

Matching compares UI elements or lines. When the same content is laid out at a different width (a narrow card against a full-width page, mobile against desktop, a resized window), every paragraph wraps at different words. No line on one side equals a line on the other, so text present on both sides was reported as Removed, Added or Changed. The pixel layer compared two unrelated layouts and listed dozens of meaningless Visual changes. Position-based steps (REL-07 reorders, ACC-01 pairing) compared positions that no longer correspond.

## Decision

1. **Detect the layout.** Exact text matches are anchors. When at least 60 % of them (at least 3) sit at the same horizontal position and size on both sides, after scaling to Before px, the layouts are _aligned_; otherwise _reflowed_; with fewer than 3, _unknown_. Vertical shifts are allowed (rows inserted above move content down). `lib/core/layout.ts`.
2. **Read leftovers as a word flow.** After matching, the text left as Removed or Added (on a reflowed layout, also fuzzy Changed pairs) is read word by word in OCR reading order and aligned like a document diff: common prefix and suffix, patience anchoring on words unique to both sides, then dynamic programming for small gaps (`lib/core/align.ts`).
3. **Only meaningful runs count.** A shared run needs at least 3 words or 15 letters, judged sentence by sentence, so the end of one paragraph cannot take the opening words of another ("…rules below." + "You can"). A whole short sentence ("Fees apply.") next to a kept sentence counts too. Runs are extended over equal neighbouring words that alignment paired with the wrong occurrence, never across a sentence end.
4. **Moved sections.** After alignment, runs of at least 4 identical words among the unmatched words are matched too, so a paragraph placed elsewhere is Same.
5. **Rows stay line-sized.** Shared runs become Same rows split at every line break on either side, so each highlight covers one line. The words between runs become one Changed row when each side spans at most two lines, otherwise Removed and Added rows per line. Rows carry `flow: true` and the match type "Matched in text flow".
6. **Untouched otherwise.** Items that share no accepted run keep their rows. On aligned layouts the leftovers are genuine differences, so same-layout results do not change: all 35 existing benchmark cases give identical results.
7. **Position steps need aligned layouts.** REL-07 reorders and ACC-01 position pairing run only when the layout is not reflowed.
8. **Honest about pixels.** On a reflowed layout no Visual rows are listed, and the completeness record gains `layoutsDiffer: true` with the note "The screenshots have different layouts, so text was compared as a flow of words and visual changes outside text were not checked." (ADR-0007: an incomplete result is never presented as complete.)
9. **A strategy property.** `readFlow` is on for the fuzzy modes and off for Exact whole lines.

## Evidence

Accuracy harness, run twice, deterministic ([baseline](../baselines/accuracy-2026-12-15-acc08.json)). Three cases were added, rendered from invented text as a narrow card against a wide page: a no-change control, an edit plus an added sentence, and swapped paragraphs plus a removed sentence. All three are fully correct. The 35 existing cases are unchanged. Strict recall and precision are 87.0 % over 38 cases.

Performance, measured directly: a 3,000-word page reflowed from a narrow to a wide layout, with 3 % of words edited, is compared in 34 ms, every edit found, nothing else reported.

## Consequences

- Content compared across layouts (responsive pages, a component against the page it sits in) reports what changed in the text, not how it wrapped.
- A changed row inside reflowed text shows the differing words only ("14" → "20"); the surrounding Same rows give the context.
- Reading order comes from OCR. Multi-column pages are read column by column when OCR separates the blocks; text from a side column that OCR interleaves with a paragraph breaks runs there, and those words are reported, not hidden.
- Ranges larger than 250,000 word pairs with no word unique to both sides are not aligned word by word; moved-run detection still applies. Real text almost always has unique words.
