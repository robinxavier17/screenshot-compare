/**
 * Do the two screenshots share a layout? (ACC-08, ADR-0010.) Pure.
 *
 * Exact text matches are anchors. When most anchors sit at the same
 * horizontal position and size on both sides (after scaling to Before px),
 * the layouts line up: a vertical shift is allowed, since rows inserted
 * above move content down. When most anchors disagree, the text was laid
 * out differently (a narrow card against a full-width page, mobile against
 * desktop) and positions cannot be compared.
 *
 * Steps that reason about positions (REL-07 reorders, ACC-01 pairing) only
 * run on aligned layouts; reflow recovery reads all text as a flow.
 */
import { matchedRows, toBefore } from "./place";
import type { PerSide, Row, Size } from "./types";

export type Layout = "aligned" | "reflowed" | "unknown";

/** Fewer exact matches than this say nothing about the layout. */
const MIN_ANCHORS = 3;
/** Share of anchors that must agree for the layouts to count as aligned. */
const MIN_AGREEING = 0.6;

export function classifyLayout(rows: Row[], sizes: PerSide<Size>): Layout {
  const scale = sizes.before.width / sizes.after.width;
  const anchors = matchedRows(rows).filter((row) => row.status === "same" && !row.regrouped);
  if (anchors.length < MIN_ANCHORS) return "unknown";
  const tolerance = Math.max(16, 0.02 * sizes.before.width);
  const agreeing = anchors.filter((row) => {
    const after = toBefore(row.after, scale);
    const before = row.before;
    const width = before.x1 - before.x0;
    const afterWidth = after.x1 - after.x0;
    const ratio = afterWidth / (width || 1);
    // Same size: within the tolerance (short words jitter) or within ±15 %.
    const sameSize = Math.abs(afterWidth - width) <= tolerance || (ratio > 0.85 && ratio < 1.18);
    return Math.abs(after.x0 - before.x0) <= tolerance && sameSize;
  }).length;
  return agreeing / anchors.length >= MIN_AGREEING ? "aligned" : "reflowed";
}
