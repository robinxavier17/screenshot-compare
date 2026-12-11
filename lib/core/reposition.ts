/**
 * Reordered content (REL-07, ADR-0008). Pure and runtime-neutral.
 *
 * Matching pairs items by text, so when two values swap places each still
 * finds its identical twin and both pairs read Same. Reorders are detected by
 * order inversion: two pairs in the same column whose vertical order is
 * reversed between Before and After. Shifts, insertions and removals keep
 * order, so they never trigger this. Reordered items are then re-paired with
 * whatever now sits at their old position, which reports what each position
 * shows ("£10.00 → £20.00" at row 1).
 */
import { normalize, similarity, type NormalizeOptions } from "./text";
import type { Box, PerSide, Row, Size, TextItem } from "./types";

/** Smallest vertical move (Before px) that counts, so OCR jitter never does. */
const MIN_TOLERANCE = 4;

const centreY = (box: Box) => (box.y0 + box.y1) / 2;

/** An After box in Before px (both screenshots share a layout width). */
const toBefore = (box: Box, scale: number): Box => ({
  x0: box.x0 * scale,
  y0: box.y0 * scale,
  x1: box.x1 * scale,
  y1: box.y1 * scale,
});

const overlapX = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1;

/** Half the smaller height, at least MIN_TOLERANCE: what counts as a different line. */
const tolerance = (a: Box, b: Box) =>
  Math.max(MIN_TOLERANCE, Math.min(a.y1 - a.y0, b.y1 - b.y0) / 2);

/**
 * Re-pairs reordered items by position and marks the ones that found nothing
 * at their old position. Returns the rows unchanged when nothing is reordered.
 */
export function repositionReordered(
  rows: Row[],
  sizes: PerSide<Size>,
  options: NormalizeOptions,
): Row[] {
  const scale = sizes.before.width / sizes.after.width;
  const pairs = rows.filter(
    (row): row is Row & { before: TextItem; after: TextItem } =>
      (row.status === "same" || row.status === "changed") && !!row.before && !!row.after,
  );
  const after = new Map<Row, Box>(pairs.map((row) => [row, toBefore(row.after, scale)]));

  // 1. Order inversion within a column.
  const reordered = new Set<Row>();
  for (let i = 0; i < pairs.length; i++)
    for (let j = i + 1; j < pairs.length; j++) {
      const p = pairs[i];
      const q = pairs[j];
      const pa = after.get(p)!;
      const qa = after.get(q)!;
      if (!overlapX(p.before, q.before) && !overlapX(pa, qa)) continue;
      const before = centreY(p.before) - centreY(q.before);
      const now = centreY(pa) - centreY(qa);
      const tol = tolerance(p.before, q.before);
      if ((before < -tol && now > tol) || (before > tol && now < -tol)) {
        reordered.add(p);
        reordered.add(q);
      }
    }
  if (!reordered.size) return rows;

  // 2. Re-pair each reordered Before item with what now sits at its old position:
  //    another reordered pair's After item, or an Added item.
  const added = rows.filter((row) => row.status === "added" && row.after);
  const candidates: { item: TextItem; box: Box }[] = [
    ...[...reordered].map((row) => ({ item: row.after!, box: after.get(row)! })),
    ...added.map((row) => ({ item: row.after!, box: toBefore(row.after!, scale) })),
  ];
  const taken = new Set<TextItem>();
  const repaired = new Map<Row, TextItem>();
  for (const row of [...reordered].sort((a, b) => centreY(a.before!) - centreY(b.before!))) {
    const old = row.before!;
    const tol = tolerance(old, old);
    let best: { item: TextItem; gap: number } | null = null;
    for (const candidate of candidates) {
      if (taken.has(candidate.item) || !overlapX(old, candidate.box)) continue;
      const gap = Math.abs(centreY(candidate.box) - centreY(old));
      if (gap > tol + (old.y1 - old.y0) / 2) continue;
      if (!best || gap < best.gap) best = { item: candidate.item, gap };
    }
    if (best) {
      taken.add(best.item);
      repaired.set(row, best.item);
    }
  }

  // 3. Rebuild: re-paired rows, reordered rows left as they were (marked), and
  //    any After item now unclaimed becomes Added.
  const used = new Set<TextItem>(taken);
  const out: Row[] = [];
  for (const row of rows) {
    if (row.status === "added" && row.after && taken.has(row.after)) continue;
    if (!reordered.has(row)) {
      out.push(row);
      continue;
    }
    const partner = repaired.get(row);
    if (partner) {
      const a = normalize(row.before!.text, options);
      const b = normalize(partner.text, options);
      const same = a === b;
      out.push({
        before: row.before,
        after: partner,
        status: same ? "same" : "changed",
        score: same ? 1 : similarity(a, b),
        regrouped: false,
        repositioned: partner !== row.after,
      });
    } else if (!taken.has(row.after!)) {
      used.add(row.after!);
      out.push({ ...row, reordered: true });
    } else {
      out.push({ before: row.before, after: null, status: "removed", score: null });
    }
  }
  for (const row of reordered)
    if (!used.has(row.after!))
      out.push({ before: null, after: row.after, status: "added", score: null });
  return out;
}
