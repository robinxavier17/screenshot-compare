import { insideAnyRegion } from "./regions";
import { COMPARE_MODES, toItem, type CompareModeId, type MatchStrategy } from "./strategies";
import { numbersDiffer } from "./numeric";
import { normalize, similarity, type NormalizeOptions } from "./text";
import type { ChangeGrid } from "./grid";
import { recoverReflow } from "./flow";
import { classifyLayout, type Layout } from "./layout";
import { pairByPosition } from "./position";
import { repositionReordered } from "./reposition";
import { classifyChanges, type LayerGeometry } from "./visual";
import {
  SIDES,
  STATUS_ORDER,
  type Box,
  type OcrLine,
  type PerSide,
  type Region,
  type Row,
  type Side,
  type Size,
  type TextItem,
  type VisualKind,
} from "./types";

/** Comparing more pairs than this would freeze the page. */
const MAX_PAIRS = 1_000_000;
/** At or below this share of differing pixels, two text boxes look identical. */
const IDENTICAL_PIXELS = 0.004;
/**
 * A pair can only reach the similarity threshold if the shorter text is at
 * least (threshold − this) of the longer one's length.
 */
const LENGTH_RATIO_SLACK = 0.25;

export interface CompareOptions extends NormalizeOptions {
  mode: CompareModeId;
  /** Similarity threshold, 50–100. */
  threshold: number;
  ignoreNumbers: boolean;
  /**
   * Report any change to a number's digits, sign, currency, separators or
   * percent sign, even when punctuation or case is ignored (FR-103).
   * Has no effect while `ignoreNumbers` is on.
   */
  strictNumbers: boolean;
}

export const DEFAULT_OPTIONS: CompareOptions = {
  mode: "elements",
  threshold: 75,
  ignoreCase: true,
  ignorePunctuation: true,
  ignoreNumbers: false,
  strictNumbers: true,
};

/**
 * Strict numeric validation (FR-103): flags matched pairs whose numbers
 * differ, and turns Same pairs into Changed. Pairing is not affected;
 * pixel verification runs afterwards, so an OCR misread over identical
 * pixels is still suppressed.
 */
function checkNumbers(rows: Row[], ignoreCase: boolean): Row[] {
  let reclassified = false;
  const out = rows.map((row) => {
    if (!row.before || !row.after) return row;
    if (!numbersDiffer(row.before.text, row.after.text, ignoreCase)) return row;
    if (row.status !== "same") return { ...row, numberChanged: true };
    reclassified = true;
    const keepPunctuation = { ignoreCase, ignorePunctuation: false };
    const score = similarity(
      normalize(row.before.text, keepPunctuation),
      normalize(row.after.text, keepPunctuation),
    );
    return {
      ...row,
      status: "changed" as const,
      score: Math.min(score, 0.99),
      numberChanged: true,
    };
  });
  return reclassified ? sortRows(out) : out;
}

/** Share of differing pixels behind two boxes, or null when unreadable. */
export type PixelDelta = (before: TextItem, after: TextItem) => number | null;

export interface ComparisonInput {
  lines: PerSide<OcrLine[]>;
  sizes: PerSide<Size>;
  options: CompareOptions;
  ignoreRegions?: readonly Region[];
  pixelDelta?: PixelDelta;
}

export interface ComparisonResult {
  rows: Row[];
  /** Changed pairs reclassified as Same because their pixels match. */
  verified: number;
  /** Items left out because they sit in an ignore region. */
  ignored: number;
  tooMany: boolean;
  /** One side has no text at all. */
  empty: boolean;
  /** The sides on which OCR found no text at all (before ignore areas apply). */
  emptySides: Side[];
  /** Set when Visual changes were not listed because the whole page moved (see lib/core/visual.ts). */
  layoutShift: number | null;
  /** Visual changes found but not listed because there were too many (REL-06). */
  visualNotListed: number;
  /**
   * What the pixel layer for these inputs found, once it is ready (REL-06):
   * the share of pixels changed, the alignment offset (After px) and the
   * Before px it could not compare. Null until then.
   */
  pixelLayer: { ratio: number; offset: number; uncomparedBefore: number | null } | null;
  /** Whether the two layouts line up (ACC-08, ADR-0010). */
  layout: Layout;
}

/** Distance between box centres, relative to each image's size. */
function distance(a: Box, b: Box, beforeSize: Size, afterSize: Size): number {
  return Math.hypot(
    (a.x0 + a.x1) / 2 / beforeSize.width - (b.x0 + b.x1) / 2 / afterSize.width,
    (a.y0 + a.y1) / 2 / beforeSize.height - (b.y0 + b.y1) / 2 / afterSize.height,
  );
}

/**
 * True when `piece` is on the same text line as `item` (vertical overlap of
 * at least half the smaller height) and lies within item's horizontal span,
 * allowing one line-height of slack. Positions are compared relative to
 * each image's size.
 */
function sameLine(item: Box, itemSize: Size, piece: Box, pieceSize: Size): boolean {
  const ay0 = item.y0 / itemSize.height;
  const ay1 = item.y1 / itemSize.height;
  const by0 = piece.y0 / pieceSize.height;
  const by1 = piece.y1 / pieceSize.height;
  const overlap = Math.min(ay1, by1) - Math.max(ay0, by0);
  if (overlap < 0.5 * Math.min(ay1 - ay0, by1 - by0)) return false;
  const slack = (item.y1 - item.y0) / itemSize.width;
  return (
    piece.x0 / pieceSize.width >= item.x0 / itemSize.width - slack &&
    piece.x1 / pieceSize.width <= item.x1 / itemSize.width + slack
  );
}

/**
 * Adds Visual rows (REL-02, REL-03) for pixel regions the text rows do not
 * explain, or records the page shift that made listing them unreliable.
 * Pure: returns a new result and leaves the input untouched.
 */
export function withVisualChanges(
  result: ComparisonResult,
  grid: ChangeGrid,
  geometry: LayerGeometry,
): ComparisonResult {
  const text = result.rows.filter((row) => row.status !== "visual");
  // Pixels of two different layouts say nothing about changes (ACC-08).
  if (result.layout === "reflowed")
    return { ...result, rows: text, layoutShift: null, visualNotListed: 0 };
  const { rows, layoutShift, notListed } = classifyChanges(grid, text, geometry);
  return {
    ...result,
    rows: sortRows([...text, ...rows]),
    layoutShift,
    visualNotListed: notListed,
  };
}

function sortRows(rows: Row[]): Row[] {
  return rows.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.before ?? a.after)!.y0 - (b.before ?? b.after)!.y0,
  );
}

/**
 * Pairs Before and After items. Qualifying candidates are taken greedily,
 * best score first, then nearest position. Unpaired text found whole inside
 * a neighbour is "regrouped" (OCR split or joined it differently) instead
 * of being reported as changed.
 */
export function matchItems(
  beforeItems: TextItem[],
  afterItems: TextItem[],
  sizes: PerSide<Size>,
  options: NormalizeOptions & { threshold: number },
  strategy: MatchStrategy,
): Row[] {
  const rows: Row[] = [];
  const beforeUsed = new Set<number>();
  const afterUsed = new Set<number>();
  const beforeTexts = beforeItems.map((item) => normalize(item.text, options));
  const afterTexts = afterItems.map((item) => normalize(item.text, options));
  const threshold = strategy.usesThreshold ? options.threshold : 1;
  const candidates: { i: number; j: number; score: number; distance: number }[] = [];

  for (let i = 0; i < beforeItems.length; i++)
    for (let j = 0; j < afterItems.length; j++) {
      const beforeText = beforeTexts[i];
      const afterText = afterTexts[j];
      const longest = Math.max(beforeText.length, afterText.length);
      const shortest = Math.min(beforeText.length, afterText.length);
      // Lengths this different cannot reach the threshold: skip the edit distance.
      if (!longest || shortest / longest < threshold - LENGTH_RATIO_SLACK) continue;
      const score = strategy.score(beforeText, afterText, threshold);
      if (score !== null)
        candidates.push({
          i,
          j,
          score,
          distance: distance(beforeItems[i], afterItems[j], sizes.before, sizes.after),
        });
    }
  candidates.sort((a, b) => b.score - a.score || a.distance - b.distance || a.i - b.i || a.j - b.j);
  // Greedy: best-scoring, then nearest pairs claim their items first.
  for (const candidate of candidates) {
    if (beforeUsed.has(candidate.i) || afterUsed.has(candidate.j)) continue;
    beforeUsed.add(candidate.i);
    afterUsed.add(candidate.j);
    rows.push({
      before: beforeItems[candidate.i],
      after: afterItems[candidate.j],
      status: candidate.score === 1 ? "same" : "changed",
      score: candidate.score,
      regrouped: false,
    });
  }

  if (strategy.regroup) {
    // OCR sometimes splits one piece of text into several items on one side
    // only ("£9.99 per month" vs "£12.99" + "per month"). Merge the unmatched
    // pieces that sit on the same line, within the span of an unmatched item
    // on the other side, and compare the merged text properly. A difference
    // inside the merged text is still reported as Changed, never hidden.
    const regroup = (fromBefore: boolean) => {
      const items = fromBefore ? beforeItems : afterItems;
      const other = fromBefore ? afterItems : beforeItems;
      const texts = fromBefore ? beforeTexts : afterTexts;
      const used = fromBefore ? beforeUsed : afterUsed;
      const otherUsed = fromBefore ? afterUsed : beforeUsed;
      const size = fromBefore ? sizes.before : sizes.after;
      const otherSize = fromBefore ? sizes.after : sizes.before;
      for (let i = 0; i < items.length; i++) {
        if (used.has(i)) continue;
        const pieces = other
          .map((item, j) => ({ item, j }))
          .filter(({ item, j }) => !otherUsed.has(j) && sameLine(items[i], size, item, otherSize))
          .sort((a, b) => a.item.x0 - b.item.x0);
        if (pieces.length < 2) continue;
        const merged = toItem(
          pieces.flatMap(({ item }) => item.words),
          pieces.map(({ item }) => item.id).join("+"),
        );
        const score = strategy.score(texts[i], normalize(merged.text, options), threshold);
        if (score === null) continue;
        used.add(i);
        for (const { j } of pieces) otherUsed.add(j);
        rows.push({
          before: fromBefore ? items[i] : merged,
          after: fromBefore ? merged : items[i],
          status: score === 1 ? "same" : "changed",
          score,
          regrouped: true,
        });
      }
    };
    regroup(true);
    regroup(false);
  }
  beforeItems.forEach((item, i) => {
    if (!beforeUsed.has(i))
      rows.push({ before: item, after: null, status: "removed", score: null });
  });
  afterItems.forEach((item, i) => {
    if (!afterUsed.has(i)) rows.push({ before: null, after: item, status: "added", score: null });
  });
  return sortRows(rows);
}

/**
 * OCR sometimes reads identical pixels differently ("0" vs "O"). A changed
 * pair whose pixels match is reported as Same (pixel-identical). Rows whose
 * pixels cannot be read are left unchanged.
 */
export function verifyRows(rows: Row[], delta: PixelDelta): { rows: Row[]; verified: number } {
  let verified = 0;
  const out = rows.map((row) => {
    if (row.status !== "changed" || !row.before || !row.after) return row;
    const value = delta(row.before, row.after);
    if (value === null || value > IDENTICAL_PIXELS) return row;
    verified++;
    // Identical pixels mean OCR misread the text, numbers included (REL-06, L1).
    return { ...row, status: "same" as const, pixelVerified: true, numberChanged: undefined };
  });
  return { rows: verified ? sortRows(out) : out, verified };
}

/**
 * The comparison pipeline: group → drop ignored regions → guard size →
 * match → reflow recovery → (aligned layouts only) reorders → pair by
 * position → strict numbers → pixel-verify. Pure and synchronous, so it is cheap to re-run
 * whenever a setting changes, and simple to test.
 */
export function compareText(input: ComparisonInput): ComparisonResult {
  const { lines, sizes, options, ignoreRegions = [], pixelDelta } = input;
  const mode = COMPARE_MODES[options.mode];
  let ignored = 0;
  const keep = (side: "before" | "after") => (item: TextItem) => {
    const inside = insideAnyRegion(item, sizes[side], ignoreRegions);
    if (inside) ignored++;
    return !inside;
  };
  const before = mode.grouping.group(lines.before, "before").filter(keep("before"));
  const after = mode.grouping.group(lines.after, "after").filter(keep("after"));
  const emptySides = SIDES.filter((side) => !lines[side].length);
  const empty = emptySides.length > 0;
  if (before.length * after.length > MAX_PAIRS)
    return {
      rows: [],
      verified: 0,
      ignored,
      tooMany: true,
      empty,
      emptySides,
      layoutShift: null,
      visualNotListed: 0,
      pixelLayer: null,
      layout: "unknown",
    };
  const matched = matchItems(
    before,
    after,
    sizes,
    { ...options, threshold: options.threshold / 100 },
    mode.matching,
  );
  // Positions can only be compared when the layouts line up (ADR-0010).
  const layout = classifyLayout(matched, sizes);
  // Text that wraps differently is matched as a flow of words (ACC-08, ADR-0010).
  const flowed = mode.matching.readFlow
    ? recoverReflow(matched, { before, after }, options, layout)
    : matched;
  let placed = flowed;
  if (layout !== "reflowed") {
    // Content reordered between rows is reported by position (REL-07, ADR-0008).
    placed = repositionReordered(placed, sizes, options);
    // Edits in place that text matching missed are paired by position (ACC-01, ADR-0009).
    if (mode.matching.pairByPosition) placed = pairByPosition(placed, sizes, options);
  }
  const rows = placed === matched ? matched : sortRows(placed);
  const checked =
    options.strictNumbers && !options.ignoreNumbers ? checkNumbers(rows, options.ignoreCase) : rows;
  const verified = pixelDelta ? verifyRows(checked, pixelDelta) : { rows: checked, verified: 0 };
  return {
    ...verified,
    ignored,
    tooMany: false,
    empty,
    emptySides,
    layoutShift: null,
    visualNotListed: 0,
    pixelLayer: null,
    layout,
  };
}

export function rowKey(row: Row | null): string {
  return row ? `${row.before?.id ?? "-"}:${row.after?.id ?? "-"}` : "";
}

/**
 * A key for review decisions that survives regrouping and re-matching:
 * based on the text and rounded position, not on generated ids.
 */
export function reviewKey(row: Row): string {
  const part = (item: TextItem | null) =>
    item ? `${item.text}@${Math.round(item.x0 / 8)},${Math.round(item.y0 / 8)}` : "";
  return `${row.status}|${part(row.before)}|${part(row.after)}`;
}

/** How a Visual change is described wherever a row's match type is shown. */
export const VISUAL_KIND_LABEL: Record<VisualKind, string> = {
  unread: "Unread change",
  "same-text": "Same text, pixels differ",
};

/** What a Visual change means, in the reviewer's words (cards and HTML export). */
export const VISUAL_DESCRIPTION: Record<VisualKind, string> = {
  unread: "Pixels changed where no text was read.",
  "same-text": "The text reads the same, but its pixels differ.",
};

export function matchType(row: Row): string {
  if (row.visual) return VISUAL_KIND_LABEL[row.visual];
  if (!row.before || !row.after) return "Unmatched";
  if (row.pixelVerified) return "Pixel-identical";
  if (row.flow) return "Matched in text flow";
  if (row.repositioned) return "Matched by position";
  return row.regrouped ? "Regrouped" : row.score === 1 ? "Exact" : "Fuzzy";
}
