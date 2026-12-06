"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { compareText, reviewKey, rowKey, type ComparisonResult } from "@/lib/core/pipeline";
import { SIDE_NAME, type Row, type Status } from "@/lib/core/types";
import { regionDelta } from "@/lib/image/client";
import { linkedIds } from "@/lib/overlay";
import { ocrKey, useCompareStore } from "./compare";

/** Runs the comparison pipeline whenever its inputs change. OCR is never re-run here. */
export function useResult(): ComparisonResult | null {
  const { images, ocr, language, options, regions } = useCompareStore(
    useShallow((s) => ({
      images: s.images,
      ocr: s.ocr,
      language: s.language,
      options: s.options,
      regions: s.regions,
    })),
  );
  return useMemo(() => {
    const { old: before, new: after } = images;
    if (!before || !after) return null;
    const oldLines = ocr[ocrKey(before, language)];
    const newLines = ocr[ocrKey(after, language)];
    if (!oldLines || !newLines) return null;
    return compareText({
      lines: { old: oldLines, new: newLines },
      sizes: { old: before, new: after },
      options,
      ignoreRegions: regions,
      pixelDelta: (a, b) => regionDelta(before, after, a, b),
    });
  }, [images, ocr, language, options, regions]);
}

export interface Summary {
  counts: Record<Status, number>;
  matched: number;
  found: number;
  total: number;
  differences: number;
  reviewed: number;
  expected: number;
  bugs: number;
}

export function useSummary(result: ComparisonResult | null): Summary {
  const reviews = useCompareStore((s) => s.reviews);
  return useMemo(() => {
    const counts: Record<Status, number> = { changed: 0, removed: 0, added: 0, same: 0 };
    let expected = 0;
    let bugs = 0;
    const rows = result?.rows ?? [];
    for (const row of rows) {
      counts[row.status]++;
      if (row.status === "same") continue;
      const state = reviews[reviewKey(row)];
      if (state === "expected") expected++;
      if (state === "bug") bugs++;
    }
    const total = new Set(rows.filter((r) => r.old).map((r) => r.old!.id)).size;
    const found = new Set(rows.filter((r) => r.old && r.new).map((r) => r.old!.id)).size;
    const differences = rows.length - counts.same;
    return {
      counts,
      total,
      found,
      matched: total ? Math.round((found / total) * 100) : 0,
      differences,
      reviewed: expected + bugs,
      expected,
      bugs,
    };
  }, [result, reviews]);
}

/** Rows that pass the status, review and search filters, in display order. */
export function useVisibleRows(result: ComparisonResult | null): Row[] {
  const { statusFilter, reviewFilter, search, reviews } = useCompareStore(
    useShallow((s) => ({
      statusFilter: s.statusFilter,
      reviewFilter: s.reviewFilter,
      search: s.search,
      reviews: s.reviews,
    })),
  );
  return useMemo(() => {
    const query = search.toLocaleLowerCase().trim();
    return (result?.rows ?? []).filter((row) => {
      if (!statusFilter[row.status]) return false;
      const state = reviews[reviewKey(row)];
      if (reviewFilter === "unreviewed" && state) return false;
      if ((reviewFilter === "expected" || reviewFilter === "bug") && state !== reviewFilter)
        return false;
      return (
        !query ||
        `${row.old?.text ?? ""} ${row.new?.text ?? ""}`.toLocaleLowerCase().includes(query)
      );
    });
  }, [result, statusFilter, reviewFilter, search, reviews]);
}

export function useSelection(result: ComparisonResult | null) {
  const selectedKey = useCompareStore((s) => s.selectedKey);
  const hoveredKey = useCompareStore((s) => s.hoveredKey);
  return useMemo(() => {
    const rows = result?.rows ?? [];
    const selected = rows.find((row) => rowKey(row) === selectedKey) ?? null;
    const hovered = rows.find((row) => rowKey(row) === hoveredKey) ?? null;
    return {
      selected,
      selectedIds: linkedIds(selected, rows),
      hoveredIds: linkedIds(hovered, rows),
    };
  }, [result, selectedKey, hoveredKey]);
}

export function useStatusLine(result: ComparisonResult | null, summary: Summary) {
  const { phase, message, progress } = useCompareStore(
    useShallow((s) => ({ phase: s.phase, message: s.message, progress: s.progress })),
  );
  if (phase === "reading") {
    const parts = (["old", "new"] as const)
      .filter((side) => progress[side] !== null)
      .map((side) => `${SIDE_NAME[side]} ${Math.round(progress[side]! * 100)}%`);
    return { text: `Reading text… ${parts.join(" · ")}`, tone: "info" as const, busy: true };
  }
  if (phase === "loading") return { text: message, tone: "info" as const, busy: true };
  if (phase === "error") return { text: message, tone: "error" as const, busy: false };
  if (phase === "ready" && result) {
    if (result.tooMany)
      return {
        text: "Too many text elements to compare (over one million pairs). Try Whole lines or a smaller screenshot.",
        tone: "error" as const,
        busy: false,
      };
    if (result.empty)
      return {
        text: "No text found in one or both screenshots.",
        tone: "info" as const,
        busy: false,
      };
    let text = summary.differences
      ? `${summary.differences} difference${summary.differences === 1 ? "" : "s"} found.`
      : "No text differences found.";
    if (result.verified)
      text += ` ${result.verified} OCR misread${result.verified === 1 ? "" : "s"} ignored (pixels identical).`;
    if (result.ignored)
      text += ` ${result.ignored} text item${result.ignored === 1 ? "" : "s"} in ignored regions.`;
    return { text, tone: "info" as const, busy: false };
  }
  return {
    text: message || "Choose two screenshots, or try the example.",
    tone: "info" as const,
    busy: false,
  };
}
