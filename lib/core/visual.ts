/**
 * Visual changes (REL-02, REL-03). Pure and runtime-neutral.
 *
 * The pixel layer reports where pixels changed. Most of those areas are
 * already explained by a text change. Whatever is left is a change the
 * text comparison cannot see: either no text was read there (unread), or
 * the text reads the same on both sides while its pixels differ (a case or
 * punctuation edit that is ignored, a colour or styling change). Those
 * areas become reviewable rows with the status "visual".
 */
import type { Box, PixelRegion, Row, TextItem, VisualKind } from "./types";

/** How the pixel layer maps onto each screenshot: layer px per image px. */
export interface LayerGeometry {
  width: number;
  height: number;
  beforeScale: number;
  afterScale: number;
}

export interface VisualResult {
  rows: Row[];
  /** Vertical page offset in After px when listing was skipped; null otherwise. */
  layoutShift: number | null;
}

/** Margin (layer px) around text boxes: antialiasing spills slightly past OCR boxes. */
const BOX_MARGIN = 4;
/** A Same row counts as moved when its position differs by more than this (layer px). */
const MOVE_TOLERANCE = 2;
/** Page-shift detection: enough Same rows, mostly moved by the same vertical offset. */
const SHIFT_MIN_ROWS = 3;
const SHIFT_MIN_SHARE = 0.6;
const SHIFT_MIN_OFFSET = 3;

type LayerBox = { x0: number; y0: number; x1: number; y1: number };

const toLayer = (box: Box, scale: number): LayerBox => ({
  x0: box.x0 * scale,
  y0: box.y0 * scale,
  x1: box.x1 * scale,
  y1: box.y1 * scale,
});

const overlaps = (a: LayerBox, b: LayerBox, margin: number) =>
  a.x0 < b.x1 + margin && b.x0 < a.x1 + margin && a.y0 < b.y1 + margin && b.y0 < a.y1 + margin;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * The vertical offset (layer px) shared by most Same rows, when the whole
 * page moved; null when there is no such consistent shift.
 */
function pageShift(sameRows: readonly Row[], geometry: LayerGeometry): number | null {
  const offsets = sameRows.map(
    (row) => row.after!.y0 * geometry.afterScale - row.before!.y0 * geometry.beforeScale,
  );
  if (offsets.length < SHIFT_MIN_ROWS) return null;
  const typical = median(offsets);
  if (Math.abs(typical) < SHIFT_MIN_OFFSET) return null;
  const agreeing = offsets.filter((offset) => Math.abs(offset - typical) <= MOVE_TOLERANCE);
  return agreeing.length / offsets.length >= SHIFT_MIN_SHARE ? typical : null;
}

/** A text-less item covering `region` on one screenshot, for highlights, crops and exports. */
function regionItem(region: PixelRegion, scale: number, id: string): TextItem {
  return {
    id,
    text: "",
    confidence: 100,
    x0: region.x0 / scale,
    y0: region.y0 / scale,
    x1: region.x1 / scale,
    y1: region.y1 / scale,
    words: [],
  };
}

/**
 * Turns changed-pixel regions into Visual rows, leaving out every region a
 * text change already explains: changed, removed and added text, and Same
 * text that moved. When the whole page moved, no rows are listed and the
 * shift is returned instead, because without alignment every border and
 * line would look changed (REL-05 adds alignment).
 */
export function classifyRegions(
  regions: readonly PixelRegion[],
  rows: readonly Row[],
  geometry: LayerGeometry,
): VisualResult {
  const sameRows = rows.filter((row) => row.status === "same" && row.before && row.after);
  const shift = pageShift(sameRows, geometry);
  if (shift !== null) return { rows: [], layoutShift: shift / geometry.afterScale };

  const explaining: LayerBox[] = [];
  const unchangedText: LayerBox[] = [];
  for (const row of rows) {
    if (row.status === "visual") continue;
    const before = row.before && toLayer(row.before, geometry.beforeScale);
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
    if (before) explaining.push(before);
    if (after) explaining.push(after);
  }

  const visual: Row[] = [];
  for (const region of regions) {
    if (explaining.some((box) => overlaps(region, box, BOX_MARGIN))) continue;
    const kind: VisualKind = unchangedText.some((box) => overlaps(region, box, BOX_MARGIN))
      ? "same-text"
      : "unread";
    // Ids come from the position, so review marks survive re-matching.
    const at = `${Math.round(region.x0)}-${Math.round(region.y0)}`;
    visual.push({
      before: regionItem(region, geometry.beforeScale, `visual-before-${at}`),
      after: regionItem(region, geometry.afterScale, `visual-after-${at}`),
      status: "visual",
      score: null,
      visual: kind,
    });
  }
  return { rows: visual, layoutShift: null };
}
