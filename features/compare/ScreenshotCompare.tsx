"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { Toasts } from "@/components/ui/Toasts";
import { rowKey } from "@/lib/core/pipeline";
import { SIDES, isOverlayView } from "@/lib/core/types";
import { buildOverlay } from "@/lib/view/overlay";
import { useCompareStore } from "@/store/compare";
import {
  useResult,
  useSelection,
  useCompleteness,
  useStatusLine,
  useSummary,
  useVisibleRows,
} from "@/store/selectors";
import { ChangesPanel } from "./changes/ChangesPanel";
import { EmptyState } from "./EmptyState";
import { Header } from "./header/Header";
import { HelpDialog } from "./HelpDialog";
import { Toolbar } from "./Toolbar";
import { useShortcuts } from "./useShortcuts";
import { Viewer } from "./viewer/Viewer";

/**
 * Composition root. State lives in the store, comparison logic in lib/core;
 * this component only wires derived data to the panels.
 */
export function ScreenshotCompare() {
  const { images, pending, view, select, setTheme } = useCompareStore(
    useShallow((s) => ({
      images: s.images,
      pending: s.pending,
      view: s.view,
      select: s.select,
      setTheme: s.setTheme,
    })),
  );
  const result = useResult();
  const summary = useSummary(result);
  const rows = useVisibleRows(result);
  const { selected, selectedIds, hoveredIds } = useSelection(result);
  const completeness = useCompleteness(result);
  const status = useStatusLine(result, summary, completeness);

  const navigate = useCallback(
    (direction: 1 | -1) => {
      const differences = rows.filter((row) => row.status !== "same");
      if (!differences.length) return;
      const index = selected
        ? differences.findIndex((row) => rowKey(row) === rowKey(selected))
        : -1;
      const next =
        index < 0
          ? direction > 0
            ? 0
            : differences.length - 1
          : (index + direction + differences.length) % differences.length;
      select(rowKey(differences[next]));
    },
    [rows, selected, select],
  );
  const spaceDown = useShortcuts(navigate, selected);

  const overlays = useMemo(
    () => ({
      before: images.before ? buildOverlay(rows, "before", images.before) : [],
      after: images.after ? buildOverlay(rows, "after", images.after) : [],
    }),
    [rows, images],
  );

  // Sync the theme button with the theme the layout script already applied.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch {
      // Storage unavailable.
    }
  }, [setTheme]);

  const showEmpty = !images.before && !images.after && !pending.before && !pending.after;
  const single = isOverlayView(view);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <Header result={result} summary={summary} completeness={completeness} />
      <Toolbar status={status} />
      <main className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        {showEmpty ? (
          <EmptyState />
        ) : (
          <>
            <section
              aria-label="Screenshots"
              className={`grid min-h-0 gap-px bg-line max-lg:h-[78vh] ${
                single
                  ? "grid-cols-1"
                  : view === "stacked"
                    ? "grid-cols-1 grid-rows-2"
                    : "grid-rows-2 sm:grid-cols-2 sm:grid-rows-1"
              }`}
            >
              {SIDES.filter((side) => !(single && side === "before")).map((side) => (
                <Viewer
                  key={side}
                  side={side}
                  boxes={overlays[side]}
                  selectedIds={selectedIds}
                  hoveredIds={hoveredIds}
                  selected={selected}
                  spaceDown={spaceDown}
                />
              ))}
            </section>
            <ChangesPanel
              result={result}
              rows={rows}
              summary={summary}
              completeness={completeness}
              selected={selected}
              hoveredIds={hoveredIds}
              onNavigate={navigate}
            />
          </>
        )}
      </main>
      <Toasts />
      <HelpDialog />
    </div>
  );
}
