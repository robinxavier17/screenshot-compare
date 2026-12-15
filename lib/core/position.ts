/**
 * Position-aware matching (ACC-01, ADR-0009). Pure and runtime-neutral.
 *
 * Text matching pairs only texts that are similar enough, so an edit that
 * replaces most of a label ("Account settings" → "Profile settings") is left
 * as one Removed and one Added item. This step pairs such leftovers when they
 * occupy the same place on the page: the same line and overlapping columns.
 * A Removed and an Added item in the same place are, by definition, a change
 * to what that place shows.
 *
 * Content moves when rows are inserted or removed above it, so each Before
 * item is compared at the shift of the matched pairs just above and just
 * below it. Pairs are taken one-to-one, largest overlap first, then most
 * similar text.
 */
import { normalize, similarity, type NormalizeOptions } from "./text";
import { centreY, matchedRows, toBefore } from "./place";
import type { Box, PerSide, Row, Size, TextItem } from "./types";

const overlap = (a0: number, a1: number, b0: number, b1: number) =>
  Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * How well `after` (Before px, already shifted) sits on `before`: 0 when it
 * is on another line or in another column, otherwise the vertical overlap
 * share times the horizontal overlap share, each of the smaller extent.
 */
function placement(before: Box, after: Box): number {
  const height = Math.min(before.y1 - before.y0, after.y1 - after.y0);
  const vertical = overlap(before.y0, before.y1, after.y0, after.y1);
  if (height <= 0 || vertical < 0.5 * height) return 0;
  const width = Math.min(before.x1 - before.x0, after.x1 - after.x0);
  const horizontal = overlap(before.x0, before.x1, after.x0, after.x1);
  if (width <= 0 || horizontal <= 0) return 0;
  return (vertical / height) * (horizontal / width);
}

/** Vertical shifts (Before px) of the matched pairs just above and below `y`. */
function nearbyShifts(y: number, anchors: { y: number; shift: number }[]): number[] {
  let above: { y: number; shift: number } | undefined;
  let below: { y: number; shift: number } | undefined;
  for (const anchor of anchors) {
    if (anchor.y <= y && (!above || anchor.y > above.y)) above = anchor;
    if (anchor.y >= y && (!below || anchor.y < below.y)) below = anchor;
  }
  const shifts = [above?.shift, below?.shift].filter((s): s is number => s !== undefined);
  return shifts.length ? [...new Set(shifts)] : [0];
}

/**
 * Pairs Removed and Added items that occupy the same place as Changed rows,
 * marked `repositioned` ("Matched by position"). Returns the rows unchanged
 * when nothing pairs.
 */
export function pairByPosition(
  rows: Row[],
  sizes: PerSide<Size>,
  options: NormalizeOptions,
): Row[] {
  const removed = rows.filter((row): row is Row & { before: TextItem } => row.status === "removed");
  const added = rows.filter((row): row is Row & { after: TextItem } => row.status === "added");
  if (!removed.length || !added.length) return rows;

  const scale = sizes.before.width / sizes.after.width;
  const anchors = matchedRows(rows).map((row) => ({
    y: centreY(row.before),
    shift: centreY(toBefore(row.after, scale)) - centreY(row.before),
  }));

  const candidates: { r: number; a: number; fit: number; similar: number }[] = [];
  removed.forEach((rem, r) => {
    const shifts = nearbyShifts(centreY(rem.before), anchors);
    added.forEach((add, a) => {
      const box = toBefore(add.after, scale);
      const fit = Math.max(
        ...shifts.map((shift) =>
          placement(rem.before, { ...box, y0: box.y0 - shift, y1: box.y1 - shift }),
        ),
      );
      if (fit > 0)
        candidates.push({
          r,
          a,
          fit,
          similar: similarity(
            normalize(rem.before.text, options),
            normalize(add.after.text, options),
          ),
        });
    });
  });
  if (!candidates.length) return rows;
  candidates.sort((x, y) => y.fit - x.fit || y.similar - x.similar || x.r - y.r || x.a - y.a);

  const pairedRemoved = new Set<number>();
  const pairedAdded = new Set<number>();
  const pairs: Row[] = [];
  for (const { r, a, similar } of candidates) {
    if (pairedRemoved.has(r) || pairedAdded.has(a)) continue;
    pairedRemoved.add(r);
    pairedAdded.add(a);
    pairs.push({
      before: removed[r].before,
      after: added[a].after,
      status: "changed",
      score: similar,
      regrouped: false,
      repositioned: true,
    });
  }
  const used = new Set<Row>([
    ...[...pairedRemoved].map((r) => removed[r]),
    ...[...pairedAdded].map((a) => added[a]),
  ]);
  return [...rows.filter((row) => !used.has(row)), ...pairs];
}
