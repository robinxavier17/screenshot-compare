/**
 * Pure derivations from store state: no React, no store access, so each
 * is unit-tested directly. The hooks in selectors.ts wrap them with
 * subscriptions and memoisation.
 */
import { reviewKey, type ComparisonResult } from "@/lib/core/pipeline";
import {
  SIDES,
  SIDE_NAME,
  type PerSide,
  type ReviewState,
  type Row,
  type Status,
} from "@/lib/core/types";
import type { Phase, ReviewFilter } from "./types";

export interface Summary {
  counts: Record<Status, number>;
  /** Percentage of Before elements found in After. */
  matched: number;
  found: number;
  total: number;
  differences: number;
  reviewed: number;
  expected: number;
  bugs: number;
}

export interface StatusLine {
  text: string;
  tone: "info" | "error";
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
  const counts: Record<Status, number> = { changed: 0, removed: 0, added: 0, same: 0 };
  let expected = 0;
  let bugs = 0;
  for (const row of rows) {
    counts[row.status]++;
    if (row.status === "same") continue;
    const state = reviews[reviewKey(row)];
    if (state === "expected") expected++;
    if (state === "bug") bugs++;
  }
  // Merged rows can share a Before item, so count distinct ids.
  const total = new Set(rows.filter((r) => r.before).map((r) => r.before!.id)).size;
  const found = new Set(rows.filter((r) => r.before && r.after).map((r) => r.before!.id)).size;
  return {
    counts,
    total,
    found,
    matched: total ? Math.round((found / total) * 100) : 0,
    differences: rows.length - counts.same,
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
    return (
      !query ||
      `${row.before?.text ?? ""} ${row.after?.text ?? ""}`.toLocaleLowerCase().includes(query)
    );
  });
}

/** The toolbar status message for the current phase and result. */
export function statusLine(
  phase: Phase,
  message: string,
  progress: PerSide<number | null>,
  result: ComparisonResult | null,
  summary: Summary,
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
  if (result.empty) return infoLine("No text found in one or both screenshots.");
  let text = summary.differences
    ? `${plural(summary.differences, "difference")} found.`
    : "No text differences found.";
  if (result.verified)
    text += ` ${plural(result.verified, "OCR misread")} ignored (pixels identical).`;
  if (result.ignored) text += ` ${plural(result.ignored, "text item")} in ignored regions.`;
  return infoLine(text);
}

/** "Pixels identical", "<0.1% of pixels changed", "2.4% …" or "35% …". */
export function formatPixelChange(ratio: number): string {
  if (ratio === 0) return "Pixels identical";
  const percent = ratio < 0.001 ? "<0.1" : (ratio * 100).toFixed(ratio < 0.1 ? 1 : 0);
  return `${percent}% of pixels changed`;
}
