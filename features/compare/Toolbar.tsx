"use client";

import { useShallow } from "zustand/react/shallow";
import { RegionIcon } from "@/components/ui/icons";
import { nextZoom } from "@/lib/overlay";
import { isOverlayView, type ViewMode } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";

const VIEWS: { mode: ViewMode; label: string; title: string }[] = [
  { mode: "side", label: "Side by side", title: "Before and After next to each other (V)" },
  { mode: "stacked", label: "Stacked", title: "Before above After: best for wide screenshots (V)" },
  { mode: "swipe", label: "Swipe", title: "Wipe between Before and After in one viewer (V)" },
  { mode: "blend", label: "Blend", title: "Fade Before over After in one viewer (V)" },
];

export function Toolbar({
  status,
}: {
  status: { text: string; tone: "info" | "error"; busy: boolean };
}) {
  const s = useCompareStore(
    useShallow((state) => ({
      view: state.view,
      mix: state.mix,
      showHeat: state.showHeat,
      tool: state.tool,
      regions: state.regions.length,
      zoom: state.zoom[state.active],
      active: state.active,
      hasActive: !!state.images[state.active],
      hasSelection: !!state.selectedKey,
      linkedZoom: state.linkedZoom,
      linkedScroll: state.linkedScroll,
      progress: state.progress,
      setView: state.setView,
      setMix: state.setMix,
      setShowHeat: state.setShowHeat,
      setTool: state.setTool,
      clearRegions: state.clearRegions,
      setZoom: state.setZoom,
      sendCommand: state.sendCommand,
      toggleLinkedZoom: state.toggleLinkedZoom,
      toggleLinkedScroll: state.toggleLinkedScroll,
    })),
  );
  const single = isOverlayView(s.view);
  const sides = (["old", "new"] as const).filter((side) => s.progress[side] !== null);
  const progress = sides.length
    ? sides.reduce((sum, side) => sum + s.progress[side]!, 0) / sides.length
    : null;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-panel px-4 py-1.5">
      <div className="flex items-center gap-2" role="group" aria-label="View mode">
        <div className="segmented">
          {VIEWS.map(({ mode, label, title }) => (
            <button
              key={mode}
              type="button"
              className="btn btn-sm"
              aria-pressed={s.view === mode}
              title={title}
              onClick={() => s.setView(mode)}
            >
              {label}
            </button>
          ))}
        </div>
        {single && (
          <input
            type="range"
            min={0}
            max={100}
            value={s.mix}
            onChange={(e) => s.setMix(Number(e.target.value))}
            aria-label={
              s.view === "blend"
                ? "Blend from Before to After"
                : "Swipe position between Before and After"
            }
            className="w-32"
          />
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <label
          className="btn btn-sm cursor-pointer has-[:checked]:border-heat/50 has-[:checked]:bg-heat/10"
          title="Tint every pixel that differs between the screenshots"
        >
          <input
            type="checkbox"
            className="size-[14px]"
            checked={s.showHeat}
            onChange={(e) => s.setShowHeat(e.target.checked)}
          />
          Pixel changes
        </label>
        <button
          type="button"
          className="btn btn-sm"
          aria-pressed={s.tool === "region"}
          onClick={() => s.setTool(s.tool === "region" ? "inspect" : "region")}
          title="Draw rectangles over dynamic areas (clocks, ads) to leave them out (R)"
        >
          <RegionIcon size={15} /> Ignore area{s.regions ? ` (${s.regions})` : ""}
        </button>
        {s.regions > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={s.clearRegions}>
            Clear
          </button>
        )}
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Zoom">
        <div className="segmented">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!s.hasActive}
            onClick={() => s.setZoom(s.active, nextZoom(s.zoom, -1))}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="btn btn-sm min-w-14 tabular-nums"
            disabled={!s.hasActive}
            onClick={() => s.setZoom(s.active, 1)}
            title="Actual pixels"
          >
            {Math.round(s.zoom * 100)}%
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!s.hasActive}
            onClick={() => s.setZoom(s.active, nextZoom(s.zoom, 1))}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!s.hasActive}
          onClick={() => s.sendCommand("fit-width")}
        >
          Fit width
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!s.hasSelection}
          onClick={() => s.sendCommand("fit-selection")}
        >
          Fit selection
        </button>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Viewer synchronisation">
        <button
          type="button"
          className="btn btn-sm"
          aria-pressed={s.linkedZoom}
          onClick={s.toggleLinkedZoom}
        >
          Link zoom
        </button>
        <button
          type="button"
          className="btn btn-sm"
          aria-pressed={s.linkedScroll}
          onClick={s.toggleLinkedScroll}
        >
          Link scroll
        </button>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-2.5">
        <p
          role="status"
          aria-live="polite"
          data-testid="status"
          className={`truncate text-[13px] ${status.tone === "error" ? "font-semibold text-removed" : "text-muted"}`}
          title={status.text}
        >
          {status.text}
        </p>
        {progress !== null && (
          <progress
            max={1}
            value={progress}
            aria-label="Reading text"
            className="h-1.5 w-28 accent-accent"
          />
        )}
      </div>
    </div>
  );
}
