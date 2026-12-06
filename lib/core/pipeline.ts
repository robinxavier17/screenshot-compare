import { insideAnyRegion } from "./regions";
import { COMPARE_MODES, type GroupMode, type MatchStrategy } from "./strategies";
import { normalize, type NormalizeOptions } from "./text";
import {
  STATUS_ORDER,
  type Box,
  type OcrLine,
  type PerSide,
  type Region,
  type Row,
  type Size,
  type TextItem,
} from "./types";

/** Comparing more pairs than this would freeze the page. */
export const MAX_PAIRS = 1_000_000;
/** At or below this share of differing pixels, two text boxes look identical. */
export const IDENTICAL_PIXELS = 0.004;

export interface CompareOptions extends NormalizeOptions {
  mode: GroupMode;
  /** Similarity threshold, 50–100. */
  threshold: number;
  ignoreNumbers: boolean;
}

export const DEFAULT_OPTIONS: CompareOptions = {
  mode: "elements",
  threshold: 75,
  ignoreCase: true,
  ignorePunctuation: true,
  ignoreNumbers: false,
};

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
}

/** Distance between box centres, relative to each image's size. */
export function distance(a: Box, b: Box, oldSize: Size, newSize: Size): number {
  return Math.hypot(
    (a.x0 + a.x1) / 2 / oldSize.width - (b.x0 + b.x1) / 2 / newSize.width,
    (a.y0 + a.y1) / 2 / oldSize.height - (b.y0 + b.y1) / 2 / newSize.height,
  );
}

export function sortRows(rows: Row[]): Row[] {
  return rows.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.old ?? a.new)!.y0 - (b.old ?? b.new)!.y0,
  );
}

/**
 * Pairs Before and After items. Qualifying candidates are taken greedily,
 * best score first, then nearest position. Unpaired text found whole inside
 * a neighbour is "regrouped" (OCR split or joined it differently) instead
 * of being reported as changed.
 */
export function matchItems(
  oldItems: TextItem[],
  newItems: TextItem[],
  sizes: PerSide<Size>,
  options: NormalizeOptions & { threshold: number },
  strategy: MatchStrategy,
): Row[] {
  const rows: Row[] = [];
  const oldUsed = new Set<number>();
  const newUsed = new Set<number>();
  const oldNorm = oldItems.map((x) => normalize(x.text, options));
  const newNorm = newItems.map((x) => normalize(x.text, options));
  const threshold = strategy.usesThreshold ? options.threshold : 1;
  const candidates: { i: number; j: number; score: number; d: number }[] = [];

  for (let i = 0; i < oldItems.length; i++)
    for (let j = 0; j < newItems.length; j++) {
      const a = oldNorm[i];
      const b = newNorm[j];
      const max = Math.max(a.length, b.length);
      if (!max || Math.min(a.length, b.length) / max < threshold - 0.25) continue;
      const score = strategy.score(a, b, threshold);
      if (score !== null)
        candidates.push({
          i,
          j,
          score,
          d: distance(oldItems[i], newItems[j], sizes.old, sizes.new),
        });
    }
  candidates.sort((a, b) => b.score - a.score || a.d - b.d || a.i - b.i || a.j - b.j);
  for (const c of candidates) {
    if (oldUsed.has(c.i) || newUsed.has(c.j)) continue;
    oldUsed.add(c.i);
    newUsed.add(c.j);
    rows.push({
      old: oldItems[c.i],
      new: newItems[c.j],
      status: c.score === 1 ? "same" : "changed",
      score: c.score,
      regrouped: false,
    });
  }

  if (strategy.regroup) {
    const regroup = (fromOld: boolean) => {
      const items = fromOld ? oldItems : newItems;
      const other = fromOld ? newItems : oldItems;
      const norms = fromOld ? oldNorm : newNorm;
      const otherNorms = fromOld ? newNorm : oldNorm;
      const used = fromOld ? oldUsed : newUsed;
      const otherUsed = fromOld ? newUsed : oldUsed;
      for (let i = 0; i < items.length; i++) {
        if (used.has(i) || norms[i].length < 3) continue;
        let best = -1;
        let bestDistance = Infinity;
        for (let j = 0; j < other.length; j++) {
          if (!` ${otherNorms[j]} `.includes(` ${norms[i]} `)) continue;
          const d = fromOld
            ? distance(items[i], other[j], sizes.old, sizes.new)
            : distance(other[j], items[i], sizes.old, sizes.new);
          if (d < bestDistance) {
            best = j;
            bestDistance = d;
          }
        }
        if (best < 0) continue;
        used.add(i);
        otherUsed.add(best);
        rows.push({
          old: fromOld ? items[i] : other[best],
          new: fromOld ? other[best] : items[i],
          status: "same",
          score: 1,
          regrouped: true,
        });
      }
    };
    regroup(true);
    regroup(false);
  }
  oldItems.forEach((item, i) => {
    if (!oldUsed.has(i)) rows.push({ old: item, new: null, status: "removed", score: null });
  });
  newItems.forEach((item, i) => {
    if (!newUsed.has(i)) rows.push({ old: null, new: item, status: "added", score: null });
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
    if (row.status !== "changed" || !row.old || !row.new) return row;
    const value = delta(row.old, row.new);
    if (value === null || value > IDENTICAL_PIXELS) return row;
    verified++;
    return { ...row, status: "same" as const, pixelVerified: true };
  });
  return { rows: verified ? sortRows(out) : out, verified };
}

/**
 * The comparison pipeline: group → drop ignored regions → guard size →
 * match → pixel-verify. Pure and synchronous, so it is cheap to re-run
 * whenever a setting changes, and simple to test.
 */
export function compareText(input: ComparisonInput): ComparisonResult {
  const { lines, sizes, options, ignoreRegions = [], pixelDelta } = input;
  const mode = COMPARE_MODES[options.mode];
  let ignored = 0;
  const keep = (side: "old" | "new") => (item: TextItem) => {
    const inside = insideAnyRegion(item, sizes[side], ignoreRegions);
    if (inside) ignored++;
    return !inside;
  };
  const before = mode.grouping.group(lines.old, "old").filter(keep("old"));
  const after = mode.grouping.group(lines.new, "new").filter(keep("new"));
  const empty = !lines.old.length || !lines.new.length;
  if (before.length * after.length > MAX_PAIRS)
    return { rows: [], verified: 0, ignored, tooMany: true, empty };
  const rows = matchItems(
    before,
    after,
    sizes,
    { ...options, threshold: options.threshold / 100 },
    mode.matching,
  );
  const verified = pixelDelta ? verifyRows(rows, pixelDelta) : { rows, verified: 0 };
  return { ...verified, ignored, tooMany: false, empty };
}

export function rowKey(row: Row | null): string {
  return row ? `${row.old?.id ?? "-"}:${row.new?.id ?? "-"}` : "";
}

/**
 * A key for review decisions that survives regrouping and re-matching:
 * based on the text and rounded position, not on generated ids.
 */
export function reviewKey(row: Row): string {
  const part = (item: TextItem | null) =>
    item ? `${item.text}@${Math.round(item.x0 / 8)},${Math.round(item.y0 / 8)}` : "";
  return `${row.status}|${part(row.old)}|${part(row.new)}`;
}

export function matchType(row: Row): string {
  if (!row.old || !row.new) return "Unmatched";
  if (row.pixelVerified) return "Pixel-identical";
  return row.regrouped ? "Regrouped" : row.score === 1 ? "Exact" : "Fuzzy";
}
