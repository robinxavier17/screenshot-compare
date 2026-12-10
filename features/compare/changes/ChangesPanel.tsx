"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { reviewKey, rowKey, type ComparisonResult } from "@/lib/core/pipeline";
import type { Completeness, Row } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";
import type { Summary } from "@/store/selectors";
import { ChangeCard } from "./ChangeCard";
import { ChangeFilters } from "./ChangeFilters";

/** First guess at a card's height; real heights are measured after render. */
const ESTIMATED_CARD_HEIGHT = 118;
/** Cards rendered beyond the visible area, for smooth scrolling. */
const OVERSCAN = 6;

/** The side panel: summary and filters, the virtualised list, and Prev / Next. */
export function ChangesPanel({
  result,
  rows,
  summary,
  completeness,
  selected,
  hoveredIds,
  onNavigate,
}: {
  result: ComparisonResult | null;
  rows: Row[];
  summary: Summary;
  completeness: Completeness | null;
  selected: Row | null;
  hoveredIds: ReadonlySet<string>;
  onNavigate: (direction: 1 | -1) => void;
}) {
  const reviews = useCompareStore((state) => state.reviews);
  const scroller = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual is not compiler-safe
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ESTIMATED_CARD_HEIGHT,
    overscan: OVERSCAN,
    getItemKey: (index) => rowKey(rows[index]),
  });
  const selectedKey = rowKey(selected);
  const selectedIndex = rows.findIndex((row) => rowKey(row) === selectedKey);
  useEffect(() => {
    if (selectedIndex >= 0) virtualizer.scrollToIndex(selectedIndex, { align: "auto" });
  }, [selectedIndex, virtualizer]);

  const differences = rows.filter((r) => r.status !== "same");
  const position = selected ? differences.findIndex((r) => rowKey(r) === selectedKey) + 1 : 0;

  return (
    <aside aria-label="Changes" className="flex min-h-0 flex-col border-line bg-bg lg:border-l">
      <ChangeFilters result={result} summary={summary} completeness={completeness} />

      <div
        ref={scroller}
        role="list"
        aria-label="Changes list"
        data-testid="changes"
        className="min-h-48 flex-1 overflow-auto pt-2"
      >
        {!rows.length && (
          <p className="px-4 py-6 text-center text-muted">
            {result
              ? result.rows.length
                ? "No changes match the current filters."
                : "No recognised text to compare."
              : "Changes will appear here."}
          </p>
        )}
        <div style={{ height: virtualizer.getTotalSize() }} className="relative">
          {virtualizer.getVirtualItems().map((virtual) => {
            const row = rows[virtual.index];
            const key = rowKey(row);
            return (
              <div
                key={virtual.key}
                data-index={virtual.index}
                ref={virtualizer.measureElement}
                className="absolute inset-x-0"
                style={{ transform: `translateY(${virtual.start}px)` }}
              >
                <ChangeCard
                  row={row}
                  index={virtual.index}
                  selected={key === selectedKey}
                  hovered={[row.before?.id, row.after?.id].some((id) => id && hoveredIds.has(id))}
                  review={reviews[reviewKey(row)]}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-line bg-panel px-3 py-2 text-xs text-muted">
        <button
          type="button"
          className="btn btn-sm"
          disabled={!differences.length}
          onClick={() => onNavigate(-1)}
          title="Previous change (P)"
        >
          ← Prev
        </button>
        <span
          className="min-w-14 text-center font-semibold text-ink tabular-nums"
          data-testid="difference-count"
        >
          {position} of {differences.length}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!differences.length}
          onClick={() => onNavigate(1)}
          title="Next change (N)"
        >
          Next →
        </button>
        <span
          className="ml-auto hidden whitespace-nowrap 2xl:inline"
          title="N/P move between changes; E/B mark Expected/Bug"
        >
          <kbd className="kbd">N</kbd> <kbd className="kbd">P</kbd> <kbd className="kbd">E</kbd>{" "}
          <kbd className="kbd">B</kbd>
        </span>
      </div>
    </aside>
  );
}
