"use client";

import { useShallow } from "zustand/react/shallow";
import { RegionIcon } from "@/components/ui/icons";
import { ToggleButton } from "@/components/ui/ToggleButton";
import { nextZoom } from "@/lib/view/zoom";
import { SIDES, isOverlayView, type ViewMode } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";
import type { StatusLine } from "@/store/selectors";

const VIEWS: { mode: ViewMode; label: string; title: string }[] = [
  { mode: "side", label: "Side by side", title: "Before and After next to each other (V)" },
  { mode: "stacked", label: "Stacked", title: "Before above After: best for wide screenshots (V)" },
  { mode: "swipe", label: "Swipe", title: "Wipe between Before and After in one viewer (V)" },
  { mode: "blend", label: "Blend", title: "Fade Before over After in one viewer (V)" },
];

/** Status line colour per tone: warnings are amber, errors red. */
const STATUS_TONE_CLASS: Record<StatusLine["tone"], string> = {
  info: "text-muted",
  warning: "font-semibold text-changed",
  error: "font-semibold text-removed",
};

/** View mode, pixel and ignore-area tools, zoom, sync toggles and status. */
export function Toolbar({ status }: { status: StatusLine }) {
  const {
    view,
    mix,
    showPixelChanges,
    tool,
    regions,
    zoom,
    active,
    hasActive,
    hasSelection,
    linkedZoom,
    linkedScroll,
    sideProgress,
    setView,
    setMix,
    setShowPixelChanges,
    setTool,
    clearRegions,
    setZoom,
    sendCommand,
    toggleLinkedZoom,
    toggleLinkedScroll,
  } = useCompareStore(
    useShallow((state) => ({
      view: state.view,
      mix: state.mix,
      showPixelChanges: state.showPixelChanges,
      tool: state.tool,
      regions: state.regions.length,
      zoom: state.zoom[state.active],
      active: state.active,
      hasActive: !!state.images[state.active],
      hasSelection: !!state.selectedKey,
      linkedZoom: state.linkedZoom,
      linkedScroll: state.linkedScroll,
      sideProgress: state.progress,
      setView: state.setView,
      setMix: state.setMix,
      setShowPixelChanges: state.setShowPixelChanges,
      setTool: state.setTool,
      clearRegions: state.clearRegions,
      setZoom: state.setZoom,
      sendCommand: state.sendCommand,
      toggleLinkedZoom: state.toggleLinkedZoom,
      toggleLinkedScroll: state.toggleLinkedScroll,
    })),
  );
  const single = isOverlayView(view);
  const zoomBy = (direction: 1 | -1) => setZoom(active, nextZoom(zoom, direction));
  // Average OCR progress over the sides still being read.
  const reading = SIDES.filter((side) => sideProgress[side] !== null);
  const progress = reading.length
    ? reading.reduce((sum, side) => sum + sideProgress[side]!, 0) / reading.length
    : null;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-panel px-4 py-1.5">
      <div className="flex items-center gap-2" role="group" aria-label="View mode">
        <div className="segmented">
          {VIEWS.map(({ mode, label, title }) => (
            <ToggleButton
              key={mode}
              pressed={view === mode}
              title={title}
              onClick={() => setView(mode)}
            >
              {label}
            </ToggleButton>
          ))}
        </div>
        {single && (
          <input
            type="range"
            min={0}
            max={100}
            value={mix}
            onChange={(event) => setMix(Number(event.target.value))}
            aria-label={
              view === "blend"
                ? "Blend from Before to After"
                : "Swipe position between Before and After"
            }
            className="w-32"
          />
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <label
          className="btn btn-sm cursor-pointer has-[:checked]:border-pixel-change/50 has-[:checked]:bg-pixel-change/10"
          title="Tint every pixel that differs between the screenshots"
        >
          <input
            type="checkbox"
            className="size-[14px]"
            checked={showPixelChanges}
            onChange={(event) => setShowPixelChanges(event.target.checked)}
          />
          Pixel changes
        </label>
        <ToggleButton
          pressed={tool === "region"}
          onClick={() => setTool(tool === "region" ? "inspect" : "region")}
          title="Draw rectangles over dynamic areas (clocks, ads) to leave them out (R)"
        >
          <RegionIcon size={15} /> Ignore area{regions ? ` (${regions})` : ""}
        </ToggleButton>
        {regions > 0 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={clearRegions}>
            Clear
          </button>
        )}
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Zoom">
        <div className="segmented">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!hasActive}
            onClick={() => zoomBy(-1)}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="btn btn-sm min-w-14 tabular-nums"
            disabled={!hasActive}
            onClick={() => setZoom(active, 1)}
            title="Actual pixels"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!hasActive}
            onClick={() => zoomBy(1)}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasActive}
          onClick={() => sendCommand("fit-width")}
        >
          Fit width
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasSelection}
          onClick={() => sendCommand("fit-selection")}
        >
          Fit selection
        </button>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Viewer synchronisation">
        <ToggleButton pressed={linkedZoom} onClick={toggleLinkedZoom}>
          Link zoom
        </ToggleButton>
        <ToggleButton pressed={linkedScroll} onClick={toggleLinkedScroll}>
          Link scroll
        </ToggleButton>
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-2.5">
        <p
          role="status"
          aria-live="polite"
          data-testid="status"
          data-tone={status.tone}
          className={`truncate text-[13px] ${STATUS_TONE_CLASS[status.tone]}`}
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
