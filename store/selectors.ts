"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { completenessOf } from "@/lib/core/completeness";
import { compareText, rowKey, withVisualChanges, type ComparisonResult } from "@/lib/core/pipeline";
import type { Completeness, Row } from "@/lib/core/types";
import { regionDelta } from "@/lib/image/probe";
import { buildLinkIndex, linkedIds } from "@/lib/view/overlay";
import { ocrKey, useCompareStore } from "./compare";
import type { CompareStore } from "./types";
import {
  filterRows,
  pixelChangesKey,
  pixelLayerState,
  statusLine,
  summarize,
  type StatusLine,
  type Summary,
} from "./derive";

export { formatPixelChange, type StatusLine, type Summary } from "./derive";

/**
 * Runs the comparison pipeline whenever its inputs change. OCR is never re-run here.
 * Once the pixel layer for these inputs is ready, unexplained pixel regions are
 * added as Visual rows (REL-02, REL-03).
 */
export function useResult(): ComparisonResult | null {
  const { images, ocr, language, options, regions, layer } = useCompareStore(
    useShallow((s) => ({
      images: s.images,
      ocr: s.ocr,
      language: s.language,
      options: s.options,
      regions: s.regions,
      layer: s.pixelChanges?.key === pixelChangesKey(s) ? s.pixelChanges.layer : null,
    })),
  );
  const text = useTextResult(images, ocr, language, options, regions);
  return useMemo(() => {
    const { before, after } = images;
    if (!text || !layer || !before || !after) return text;
    return withVisualChanges(text, layer.regions, {
      width: layer.width,
      height: layer.height,
      beforeScale: layer.width / before.width,
      afterScale: layer.width / after.width,
    });
  }, [text, layer, images]);
}

function useTextResult(
  images: CompareStore["images"],
  ocr: CompareStore["ocr"],
  language: CompareStore["language"],
  options: CompareStore["options"],
  regions: CompareStore["regions"],
): ComparisonResult | null {
  return useMemo(() => {
    const { before, after } = images;
    if (!before || !after) return null;
    const beforeLines = ocr[ocrKey(before, language)];
    const afterLines = ocr[ocrKey(after, language)];
    if (!beforeLines || !afterLines) return null;
    return compareText({
      lines: { before: beforeLines, after: afterLines },
      sizes: { before, after },
      options,
      ignoreRegions: regions,
      pixelDelta: (a, b) => regionDelta(before, after, a, b),
    });
  }, [images, ocr, language, options, regions]);
}

/** Counts and review progress for the current result. */
export function useSummary(result: ComparisonResult | null): Summary {
  const reviews = useCompareStore((s) => s.reviews);
  return useMemo(() => summarize(result?.rows ?? [], reviews), [result, reviews]);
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
  return useMemo(
    () => filterRows(result?.rows ?? [], { statusFilter, reviewFilter, search }, reviews),
    [result, statusFilter, reviewFilter, search, reviews],
  );
}

/**
 * The selected and hovered rows, plus every item id linked to each (the
 * items they were matched or merged with), for highlighting on both sides.
 */
export function useSelection(result: ComparisonResult | null) {
  const selectedKey = useCompareStore((s) => s.selectedKey);
  const hoveredKey = useCompareStore((s) => s.hoveredKey);
  // Built once per result, so hovering is a lookup instead of a scan.
  const index = useMemo(() => buildLinkIndex(result?.rows ?? []), [result]);
  return useMemo(() => {
    const rows = result?.rows ?? [];
    const selected = rows.find((row) => rowKey(row) === selectedKey) ?? null;
    const hovered = rows.find((row) => rowKey(row) === hoveredKey) ?? null;
    return {
      selected,
      selectedIds: linkedIds(selected, index),
      hoveredIds: linkedIds(hovered, index),
    };
  }, [result, index, selectedKey, hoveredKey]);
}

/** The toolbar status message. */
export function useStatusLine(
  result: ComparisonResult | null,
  summary: Summary,
  completeness: Completeness | null,
): StatusLine {
  const { phase, message, progress } = useCompareStore(
    useShallow((s) => ({ phase: s.phase, message: s.message, progress: s.progress })),
  );
  return statusLine(phase, message, progress, result, summary, completeness ?? undefined);
}

/** What the current result covers (ADR-0007); null until there is a result. */
export function useCompleteness(result: ComparisonResult | null): Completeness | null {
  const pixels = useCompareStore((s) =>
    pixelLayerState(pixelChangesKey(s), s.pixelChanges, s.pixelFailure),
  );
  return useMemo(
    () => (result ? completenessOf(result.emptySides, pixels, result.layoutShift) : null),
    [result, pixels],
  );
}
