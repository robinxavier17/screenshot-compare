/**
 * Visual changes (REL-02, REL-03, REL-06). Pure and runtime-neutral.
 *
 * The pixel layer reports which cells of the screen changed. Text rows claim
 * the cells they explain first; whatever is left is a change the text
 * comparison cannot see: either no text was read there (unread), or the text
 * reads the same on both sides while its pixels differ (a case or
 * punctuation edit that is ignored, a colour or styling change). Those areas
 * become reviewable rows with the status "visual".
 *
 * Claiming cells before growing regions matters: if regions were grown
 * first, an unrelated change touching a changed text box (an icon next to a
 * price, the background of a card around it) would be merged into the text
 * change and hidden (REL-06, M3).
 */
import { gridRegions, markBox, type ChangeGrid, type GridBox } from "./grid";
import type { Box, PixelRegion, Row, TextItem, VisualKind } from "./types";

/** How the pixel layer maps onto each screenshot: layer px per image px. */
export interface LayerGeometry {
  width: number;
  height: number;
  beforeScale: number;
  afterScale: number;
  /**
   * Vertical offset (After − Before, layer px) the pixel diff was aligned by
   * (REL-06). Before boxes are moved by it before they are compared.
   */
  offset?: number;
}

export interface VisualResult {
  rows: Row[];
  /** Vertical page offset in After px when listing was skipped; null otherwise. */
  layoutShift: number | null;
  /** Visual changes found but not listed, beyond MAX_VISUAL_ROWS (REL-06). */
  notListed: number;
}

/** At most this many Visual changes are listed; the largest are kept (REL-06, L2). */
export const MAX_VISUAL_ROWS = 200;
/** Margin (layer px) around text boxes: antialiasing spills slightly past OCR boxes. */
const BOX_MARGIN = 4;
/** A Same row counts as moved when its position differs by more than this (layer px). */
const MOVE_TOLERANCE = 2;
/** Page-shift detection: enough Same rows, mostly moved by the same vertical offset. */
const SHIFT_MIN_ROWS = 3;
const SHIFT_MIN_SHARE = 0.6;
const SHIFT_MIN_OFFSET = 3;

const toLayer = (box: Box, scale: number, dy = 0): GridBox => ({
  x0: box.x0 * scale,
  y0: box.y0 * scale + dy,
  x1: box.x1 * scale,
  y1: box.y1 * scale + dy,
});

const overlaps = (a: GridBox, b: GridBox, margin: number) =>
  a.x0 < b.x1 + margin && b.x0 < a.x1 + margin && a.y0 < b.y1 + margin && b.y0 < a.y1 + margin;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * The vertical offset (layer px) shared by most Same rows beyond the layer's
 * alignment offset, when the whole page moved; null when there is no such
 * consistent shift. The value returned includes the alignment offset, so it
 * is the whole move.
 */
function pageShift(sameRows: readonly Row[], geometry: LayerGeometry): number | null {
  const aligned = geometry.offset ?? 0;
  const offsets = sameRows.map(
    (row) =>
      row.after!.y0 * geometry.afterScale - (row.before!.y0 * geometry.beforeScale + aligned),
  );
  if (offsets.length < SHIFT_MIN_ROWS) return null;
  const typical = median(offsets);
  if (Math.abs(typical) < SHIFT_MIN_OFFSET) return null;
  const agreeing = offsets.filter((offset) => Math.abs(offset - typical) <= MOVE_TOLERANCE);
  return agreeing.length / offsets.length >= SHIFT_MIN_SHARE ? typical + aligned : null;
}

/** A text-less item covering `region` on one screenshot, for highlights, crops and exports. */
function regionItem(region: PixelRegion, scale: number, dy: number, id: string): TextItem {
  return {
    id,
    text: "",
    confidence: 100,
    x0: region.x0 / scale,
    y0: (region.y0 - dy) / scale,
    x1: region.x1 / scale,
    y1: (region.y1 - dy) / scale,
    words: [],
  };
}

/**
 * Turns the change grid into Visual rows, leaving out every cell a text
 * change already explains: changed, removed and added text, and Same text
 * that moved. When the whole page moved, no rows are listed and the shift is
 * returned instead, because without alignment every border and line would
 * look changed (REL-05 adds alignment beyond a few px). At most
 * MAX_VISUAL_ROWS rows are listed; the rest are counted.
 */
export function classifyChanges(
  grid: ChangeGrid,
  rows: readonly Row[],
  geometry: LayerGeometry,
): VisualResult {
  const aligned = geometry.offset ?? 0;
  const sameRows = rows.filter((row) => row.status === "same" && row.before && row.after);
  const shift = pageShift(sameRows, geometry);
  if (shift !== null) return { rows: [], layoutShift: shift / geometry.afterScale, notListed: 0 };

  const explained = new Uint8Array(grid.counts.length);
  const unchangedText: GridBox[] = [];
  for (const row of rows) {
    if (row.status === "visual") continue;
    const before = row.before && toLayer(row.before, geometry.beforeScale, aligned);
    const after = row.after && toLayer(row.after, geometry.afterScale);
    const moved =
      before &&
      after &&
      (Math.abs(before.x0 - after.x0) > MOVE_TOLERANCE ||
        Math.abs(before.y0 - after.y0) > MOVE_TOLERANCE);
    if (row.status === "same" && !moved) {
      if (after) unchangedText.push(after);
      continue;
    }
    // A reordered row moved against its block: its pixels are a change, not an explanation (REL-07).
    if (row.reordered) continue;
    if (before) markBox(grid, explained, before, BOX_MARGIN);
    if (after) markBox(grid, explained, after, BOX_MARGIN);
  }

  let regions = gridRegions(grid, explained);
  let notListed = 0;
  if (regions.length > MAX_VISUAL_ROWS) {
    notListed = regions.length - MAX_VISUAL_ROWS;
    const keep = new Set(
      [...regions].sort((a, b) => b.pixels - a.pixels).slice(0, MAX_VISUAL_ROWS),
    );
    regions = regions.filter((region) => keep.has(region));
  }

  const visual: Row[] = regions.map((region) => {
    const kind: VisualKind = unchangedText.some((box) => overlaps(region, box, BOX_MARGIN))
      ? "same-text"
      : "unread";
    // Ids come from the position, so review marks survive re-matching.
    const at = `${Math.round(region.x0)}-${Math.round(region.y0)}`;
    return {
      before: regionItem(region, geometry.beforeScale, aligned, `visual-before-${at}`),
      after: regionItem(region, geometry.afterScale, 0, `visual-after-${at}`),
      status: "visual",
      score: null,
      visual: kind,
    };
  });
  return { rows: visual, layoutShift: null, notListed };
}
