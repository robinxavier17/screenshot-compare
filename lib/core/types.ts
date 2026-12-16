export type Side = "before" | "after";
/**
 * "visual": pixels changed where the text comparison found no difference,
 * either where no text was read or under text that reads the same (REL-02, REL-03).
 */
export type Status = "same" | "changed" | "removed" | "added" | "visual";

/** Why a Visual change was listed. */
export type VisualKind = "unread" | "same-text";

/** A connected area of changed pixels, in pixel-layer coordinates (end-exclusive). */
export interface PixelRegion {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Changed pixels inside the area. */
  pixels: number;
}
export type ViewMode = "side" | "stacked" | "swipe" | "blend";

/** Swipe and Blend show Before laid over After in a single viewer. */
export const isOverlayView = (view: ViewMode) => view === "swipe" || view === "blend";

/**
 * Wide screenshots read better stacked (Before above After); tall ones,
 * such as phone screens, side by side.
 */
export function preferredLayout(images: { width: number; height: number }[]): "side" | "stacked" {
  const aspect = images.reduce((sum, i) => sum + i.width / i.height, 0) / images.length;
  return aspect > 1.2 ? "stacked" : "side";
}
export type ReviewState = "expected" | "bug";

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Size {
  width: number;
  height: number;
}

/** One OCR word, in source-image pixels. */
export interface Word extends Box {
  text: string;
  confidence: number;
}

/** A line of words as returned by OCR. */
export type OcrLine = Word[];

/** A comparable piece of text: a UI element, a line or a word. */
export interface TextItem extends Box {
  id: string;
  text: string;
  words: Word[];
  confidence: number;
}

export interface Row {
  before: TextItem | null;
  after: TextItem | null;
  status: Status;
  score: number | null;
  regrouped?: boolean;
  pixelVerified?: boolean;
  /** A number in the pair differs: digits, sign, currency, separators or % (FR-103). */
  numberChanged?: boolean;
  /** Set on Visual rows only: why the pixel change was listed. */
  visual?: VisualKind;
  /** Paired by position because the content was reordered (REL-07, ADR-0008). */
  repositioned?: boolean;
  /**
   * Reordered, but nothing now sits at its old position: kept as a text match,
   * and it no longer explains the pixels under it (REL-07).
   */
  reordered?: boolean;
  /** Rebuilt from the word flow because the text wraps differently on each side (ACC-08, ADR-0010). */
  flow?: boolean;
}

/**
 * A rectangle to leave out of the comparison (clocks, ads, avatars).
 * Stored as fractions of the image, so it applies to both screenshots.
 */
export interface Region {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PerSide<T> = Record<Side, T>;

export const SIDES: readonly Side[] = ["before", "after"];
export const STATUSES: readonly Status[] = ["changed", "removed", "added", "visual", "same"];

export const SIDE_NAME: Record<Side, string> = { before: "Before", after: "After" };

/** Whether OCR found any text on a side. */
type TextReadState = "read" | "empty";
/** The pixel layer for the current inputs: finished, still running, or failed. */
export type PixelLayerState = "ok" | "pending" | "failed";

/**
 * What a comparison result covers (ADR-0007). A result is complete only
 * when both sides yielded text and the pixel layer finished, so nothing is
 * presented as a clean result when part of the check did not run.
 */
export interface Completeness {
  complete: boolean;
  text: PerSide<TextReadState>;
  pixels: PixelLayerState;
  /**
   * Vertical offset (After px) when the whole page moved, so visual changes
   * outside text could not be checked (REL-02 + REL-03); null otherwise.
   */
  layoutShift: number | null;
  /**
   * Before px at the bottom of a taller Before that the pixel layer could not
   * compare (REL-06); null when Before was compared in full.
   */
  uncomparedBefore: number | null;
  /** Visual changes found but not listed because there were too many (REL-06). */
  visualNotListed: number;
  /**
   * The screenshots have different layouts (ACC-08, ADR-0010): text was
   * compared as a flow of words and visual changes were not checked.
   */
  layoutsDiffer: boolean;
  /**
   * False when the comparison was skipped because it was too large to run
   * (over one million candidate pairs): no text difference was looked for (V2-01).
   */
  textCompared: boolean;
}

export const STATUS_LABEL: Record<Status, string> = {
  same: "Same",
  changed: "Changed",
  removed: "Removed",
  added: "Added",
  visual: "Visual",
};

export const STATUS_ORDER: Record<Status, number> = {
  removed: 0,
  changed: 1,
  added: 2,
  visual: 3,
  same: 4,
};

export const REVIEW_LABEL: Record<ReviewState, string> = {
  expected: "Expected",
  bug: "Bug",
};
