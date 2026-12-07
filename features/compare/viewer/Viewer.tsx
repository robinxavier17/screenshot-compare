"use client";

import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { dropTargetProps } from "@/components/ui/useFileInput";
import { SIDE_NAME, isOverlayView, type Row, type Side } from "@/lib/core/types";
import type { OverlayBox } from "@/lib/view/overlay";
import { useCompareStore } from "@/store/compare";
import { PixelChangeCanvas, Highlight, RegionLayer } from "./Layers";
import { syncScrollFrom, viewports } from "./linked-scroll";
import { usePointerTools } from "./usePointerTools";
import { useViewportZoom } from "./useViewportZoom";
import { ViewerHeader } from "./ViewerHeader";

interface ViewerProps {
  side: Side;
  boxes: OverlayBox[];
  selectedIds: ReadonlySet<string>;
  hoveredIds: ReadonlySet<string>;
  selected: Row | null;
  spaceDown: boolean;
}

/**
 * One screenshot with its highlights, ignore areas and (for After in Swipe
 * or Blend) the Before screenshot laid over it. Zoom, scrolling and pointer
 * tools live in hooks; this component only composes the layers.
 */
export function Viewer({ side, boxes, selectedIds, hoveredIds, selected, spaceDown }: ViewerProps) {
  const {
    image,
    before,
    zoom,
    view,
    mix,
    pixelChanges,
    showPixelChanges,
    tool,
    regions,
    focused,
    command,
    active,
    linkedScroll,
    progress,
  } = useCompareStore(
    useShallow((state) => ({
      image: state.images[side],
      before: state.images.before,
      zoom: state.zoom[side],
      view: state.view,
      mix: state.mix,
      pixelChanges: side === "after" ? (state.pixelChanges?.layer ?? null) : null,
      showPixelChanges: state.showPixelChanges,
      tool: state.tool,
      regions: state.regions,
      focused: state.focus === side,
      command: state.command,
      active: state.active,
      linkedScroll: state.linkedScroll,
      progress: state.phase === "reading" ? state.progress[side] : null,
    })),
  );
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const drawing = tool === "region" && !spaceDown;
  const overlay = isOverlayView(view) && !!before && !!image && side === "after";
  const swipe = overlay && view === "swipe";

  const { zoomTo, fitWidth } = useViewportZoom({
    side,
    viewport,
    image,
    zoom,
    view: view,
    command: command,
    active: active,
    selected,
  });
  const { draft, handlers } = usePointerTools({ image, zoom, canvas, drawing, spaceDown });

  useEffect(() => {
    viewports[side] = viewport.current;
    return () => {
      viewports[side] = null;
    };
  }, [side]);

  const title = !overlay
    ? SIDE_NAME[side].toUpperCase()
    : swipe
      ? "BEFORE | AFTER"
      : "BEFORE + AFTER";
  const store = useCompareStore.getState;

  return (
    <section
      data-side={side}
      data-testid={`${side}-pane`}
      aria-label={`${SIDE_NAME[side]} screenshot`}
      className={`relative flex min-h-0 min-w-0 flex-col bg-panel data-[drag]:shadow-[inset_0_0_0_3px_var(--accent)] ${
        focused
          ? "fixed inset-2.5 z-30 rounded-xl border border-line shadow-[0_0_0_20px_#0009]"
          : ""
      }`}
      onPointerDown={() => store().setActive(side)}
      onFocus={() => store().setActive(side)}
      {...dropTargetProps((file) => void store().loadFiles({ [side]: file ?? null }))}
    >
      <ViewerHeader
        side={side}
        title={title}
        image={image}
        zoom={zoom}
        focused={focused}
        onZoom={zoomTo}
        onFit={fitWidth}
        onToggleFocus={() => store().setFocus(focused ? null : side)}
      />

      <div
        ref={viewport}
        tabIndex={0}
        data-testid={`${side}-viewport`}
        aria-label={`${SIDE_NAME[side]} screenshot viewport`}
        className={`relative min-h-0 flex-1 overflow-auto overscroll-contain bg-viewer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/40 ${
          drawing ? "cursor-crosshair" : spaceDown ? "cursor-grab" : ""
        } data-[panning]:cursor-grabbing data-[panning]:select-none`}
        onScroll={() => linkedScroll && syncScrollFrom(side)}
        onDoubleClick={(event) => {
          if (drawing || !image) return;
          event.preventDefault();
          if (Math.abs(zoom - 1) < 0.001) fitWidth();
          else zoomTo(1);
        }}
        {...handlers}
      >
        {image ? (
          <div
            ref={canvas}
            className="relative overflow-hidden bg-white leading-none shadow-[0_0_0_1px_#0000000f]"
            style={{ width: image.width * zoom, height: image.height * zoom }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL, nothing to optimise */}
            <img
              src={image.url}
              alt={`${SIDE_NAME[side]} screenshot`}
              draggable={false}
              className="block size-full max-w-none select-none"
            />
            {overlay && (
              // eslint-disable-next-line @next/next/no-img-element -- local blob URL, nothing to optimise
              <img
                src={before!.url}
                alt=""
                draggable={false}
                data-testid="ghost-image"
                className="pointer-events-none absolute inset-0 size-full max-w-none"
                style={
                  swipe
                    ? { clipPath: `inset(0 ${100 - mix}% 0 0)` }
                    : { opacity: (100 - mix) / 100 }
                }
              />
            )}
            {pixelChanges && <PixelChangeCanvas layer={pixelChanges} visible={showPixelChanges} />}
            {swipe && (
              <div
                className="pointer-events-none absolute inset-y-0 z-[3] -ml-px w-0.5 bg-accent shadow-[0_0_0_1px_#fff9]"
                style={{ left: `${mix}%` }}
              />
            )}
            {/* In Swipe, After's highlights cover only the After side of the line. */}
            <div
              className="absolute inset-0 z-[2]"
              style={swipe ? { clipPath: `inset(0 0 0 ${mix}%)` } : undefined}
            >
              {boxes.map((box) => (
                <Highlight
                  key={box.id}
                  box={box}
                  selected={selectedIds.has(box.id)}
                  hovered={hoveredIds.has(box.id)}
                  interactive={!drawing && !spaceDown}
                />
              ))}
            </div>
            <RegionLayer regions={regions} draft={draft} zoom={zoom} />
          </div>
        ) : (
          <div className="grid h-full min-h-48 place-items-center p-8 text-center text-muted">
            Drop a screenshot here, or use Choose above.
          </div>
        )}
        {progress !== null && (
          <div className="pointer-events-none sticky inset-x-0 bottom-3 z-10 mx-auto w-fit rounded-full border border-line bg-panel/95 px-3.5 py-1.5 text-xs font-semibold shadow-card">
            Reading {SIDE_NAME[side]} text… {Math.round(progress * 100)}%
          </div>
        )}
      </div>
    </section>
  );
}
