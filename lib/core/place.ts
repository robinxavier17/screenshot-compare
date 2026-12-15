/** Geometry shared by the position steps (REL-07, ACC-01). Pure and runtime-neutral. */
import type { Box, Row, TextItem } from "./types";

export const centreY = (box: Box) => (box.y0 + box.y1) / 2;

/** An After box in Before px (both screenshots share a layout width). */
export const toBefore = (box: Box, scale: number): Box => ({
  x0: box.x0 * scale,
  y0: box.y0 * scale,
  x1: box.x1 * scale,
  y1: box.y1 * scale,
});

export type MatchedRow = Row & { before: TextItem; after: TextItem };

/** Rows that paired a Before item with an After item. */
export const matchedRows = (rows: Row[]): MatchedRow[] =>
  rows.filter(
    (row): row is MatchedRow =>
      (row.status === "same" || row.status === "changed") && !!row.before && !!row.after,
  );
