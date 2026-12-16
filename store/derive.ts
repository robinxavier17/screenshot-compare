/**
 * Pure derivations from store state: no React, no store access, so each
 * is unit-tested directly. The hooks in selectors.ts wrap them with
 * subscriptions and memoisation.
 */
import { completenessOf, incompletenessNotes } from "@/lib/core/completeness";
import {
  VISUAL_KIND_LABEL,
  reviewKey,
  withVisualChanges,
  type ComparisonResult,
} from "@/lib/core/pipeline";
import {
  SIDES,
  SIDE_NAME,
  STATUS_LABEL,
  type Completeness,
  type PerSide,
  type PixelLayerState,
  type Region,
  type ReviewState,
  type Row,
  type Size,
  type Status,
} from "@/lib/core/types";
import type { LoadedImage } from "@/lib/image/load";
import type { PixelChangeLayer } from "@/lib/image/pixel-changes";
import type { CompareStore, Phase, ReviewFilter } from "./types";

export interface Summary {
  counts: Record<Status, number>;
  /** Percentage of Before elements found in After. */
  matched: number;
  found: number;
  total: number;
  /** Everything to review: text differences plus Visual changes. */
  differences: number;
  /** Changed, Removed and Added rows only. */
  textDifferences: number;
  reviewed: number;
  expected: number;
  bugs: number;
}

export interface StatusLine {
  text: string;
  /** "warning" marks a usable but incomplete result (ADR-0007). */
  tone: "info" | "warning" | "error";
  busy: boolean;
}

export interface RowFilters {
  statusFilter: Record<Status, boolean>;
  reviewFilter: ReviewFilter;
  search: string;
}

type Reviews = Record<string, ReviewState>;

/** "1 difference", "3 differences". */
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Counts per status, match rate and review progress. */
export function summarize(rows: readonly Row[], reviews: Reviews): Summary {
  const counts: Record<Status, number> = { changed: 0, removed: 0, added: 0, visual: 0, same: 0 };
  let expected = 0;
  let bugs = 0;
  for (const row of rows) {
    counts[row.status]++;
    if (row.status === "same") continue;
    const state = reviews[reviewKey(row)];
    if (state === "expected") expected++;
    if (state === "bug") bugs++;
  }
  // Merged rows can share a Before item, so count distinct ids. Visual rows
  // describe pixels, not text, so they stay out of the text match rate.
  const textRows = rows.filter((r) => r.status !== "visual");
  const total = new Set(textRows.filter((r) => r.before).map((r) => r.before!.id)).size;
  const found = new Set(textRows.filter((r) => r.before && r.after).map((r) => r.before!.id)).size;
  return {
    counts,
    total,
    found,
    matched: total ? Math.round((found / total) * 100) : 0,
    differences: rows.length - counts.same,
    textDifferences: rows.length - counts.same - counts.visual,
    reviewed: expected + bugs,
    expected,
    bugs,
  };
}

/** Rows that pass the status, review and search filters, in display order. */
export function filterRows(rows: readonly Row[], filters: RowFilters, reviews: Reviews): Row[] {
  const { statusFilter, reviewFilter, search } = filters;
  const query = search.toLocaleLowerCase().trim();
  return rows.filter((row) => {
    if (!statusFilter[row.status]) return false;
    const state = reviews[reviewKey(row)];
    if (reviewFilter === "unreviewed" && state) return false;
    if ((reviewFilter === "expected" || reviewFilter === "bug") && state !== reviewFilter)
      return false;
    return !query || searchText(row).includes(query);
  });
}

/** What search matches: the text on both sides, or a Visual row's label and kind (REL-06). */
const searchText = (row: Row) =>
  (row.visual
    ? `${STATUS_LABEL.visual} ${VISUAL_KIND_LABEL[row.visual]}`
    : `${row.before?.text ?? ""} ${row.after?.text ?? ""}`
  ).toLocaleLowerCase();

/**
 * Adds what the pixel layer found to a text result (REL-02, REL-03, REL-06):
 * Visual rows mapped onto each screenshot, the layout shift, and the layer
 * summary (share changed, alignment offset in After px, uncompared Before px).
 */
export function applyPixelLayer(
  result: ComparisonResult,
  layer: PixelChangeLayer,
  sizes: PerSide<Size>,
): ComparisonResult {
  const beforeScale = layer.width / sizes.before.width;
  const afterScale = layer.width / sizes.after.width;
  const merged = withVisualChanges(result, layer.grid, {
    width: layer.width,
    height: layer.height,
    beforeScale,
    afterScale,
    offset: layer.offset,
  });
  return {
    ...merged,
    pixelLayer: {
      ratio: layer.ratio,
      offset: layer.offset / afterScale,
      uncomparedBefore: layer.croppedBefore > 0 ? layer.croppedBefore / beforeScale : null,
    },
  };
}

/** The completeness record for a result and the pixel layer state (ADR-0007). */
export function resultCompleteness(
  result: ComparisonResult,
  pixels: PixelLayerState,
): Completeness {
  return completenessOf(
    result.emptySides,
    pixels,
    result.layoutShift,
    result.pixelLayer?.uncomparedBefore ?? null,
    result.visualNotListed,
    result.layout === "reflowed",
    !result.tooMany,
  );
}

/** Identifies the inputs of a pixel diff, or "" when a screenshot is missing. */
export const pixelChangesKey = ({
  images,
  regions,
}: {
  images: PerSide<LoadedImage | null>;
  regions: readonly Region[];
}) =>
  images.before && images.after
    ? `${images.before.id}:${images.after.id}:${JSON.stringify(regions)}`
    : "";

/**
 * State of the pixel layer for the current inputs. A layer or failure that
 * belongs to older inputs doesn't count: the current one is still pending.
 */
export function pixelLayerState(
  currentKey: string,
  pixelChanges: CompareStore["pixelChanges"],
  pixelFailure: CompareStore["pixelFailure"],
): PixelLayerState {
  if (pixelChanges?.key === currentKey) return "ok";
  if (pixelFailure?.key === currentKey) return "failed";
  return "pending";
}

/**
 * The toolbar status message for the current phase and result. When the
 * result is incomplete the gaps are appended and the tone is "warning", so
 * it never reads as a clean result. A pixel layer that is still running is
 * transient and not announced here (it is recorded in exports).
 */
export function statusLine(
  phase: Phase,
  message: string,
  progress: PerSide<number | null>,
  result: ComparisonResult | null,
  summary: Summary,
  completeness?: Completeness,
): StatusLine {
  const infoLine = (text: string, busy = false): StatusLine => ({ text, tone: "info", busy });
  switch (phase) {
    case "reading": {
      const parts = SIDES.filter((side) => progress[side] !== null).map(
        (side) => `${SIDE_NAME[side]} ${Math.round(progress[side]! * 100)}%`,
      );
      return infoLine(`Reading text… ${parts.join(" · ")}`, true);
    }
    case "loading":
      return infoLine(message, true);
    case "error":
      return { text: message, tone: "error", busy: false };
  }
  if (phase !== "ready" || !result)
    return infoLine(message || "Choose two screenshots, or try the example.");
  if (result.tooMany)
    return {
      text: "Too many text elements to compare (over one million pairs). Try Whole lines or a smaller screenshot.",
      tone: "error",
      busy: false,
    };
  // Without a completeness record the pixel layer is unknown: not announced,
  // and never "No differences". Empty sides still come from the result itself.
  const known = completeness ?? resultCompleteness(result, "pending");
  const visual = summary.counts.visual;
  const textDifferences = summary.textDifferences;
  let text: string;
  if (textDifferences && visual)
    text = `${plural(textDifferences, "text difference")} and ${plural(visual, "visual change")} found.`;
  else if (visual) text = `No text differences found. ${plural(visual, "visual change")} found.`;
  else if (textDifferences) text = `${plural(textDifferences, "difference")} found.`;
  // REL-06, AC 4: "No differences" needs a complete result whose pixels didn't change at all.
  else
    text =
      known.complete && result.pixelLayer?.ratio === 0
        ? "No differences found."
        : "No text differences found.";
  if (result.verified)
    text += ` ${plural(result.verified, "OCR misread")} ignored (pixels identical).`;
  if (result.ignored) text += ` ${plural(result.ignored, "text item")} in ignored regions.`;
  const notes = incompletenessNotes({
    ...known,
    pixels: known.pixels === "pending" ? "ok" : known.pixels,
  });
  if (!notes.length) return infoLine(text);
  return { text: [text, ...notes].join(" "), tone: "warning", busy: false };
}

/**
 * "Pixels identical", "<0.1% of pixels changed", "2.4% …" or "35% …", plus
 * "(aligned by N px)" when the diff was aligned (REL-06).
 */
export function formatPixelChange(ratio: number, offset = 0): string {
  const percent = ratio < 0.001 ? "<0.1" : (ratio * 100).toFixed(ratio < 0.1 ? 1 : 0);
  const text = ratio === 0 ? "Pixels identical" : `${percent}% of pixels changed`;
  const aligned = Math.round(Math.abs(offset));
  return aligned ? `${text} (aligned by ${aligned} px)` : text;
}
