"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { CloseIcon } from "@/components/ui/icons";
import { regionFromDrag } from "@/lib/core/regions";
import { rowKey } from "@/lib/core/pipeline";
import { SIDE_NAME, isOverlayView, type Box, type Row, type Side } from "@/lib/core/types";
import {
  ZOOMS,
  anchoredScroll,
  clampZoom,
  nextZoom,
  proportionalScroll,
  type OverlayBox,
} from "@/lib/overlay";
import { nextRegionId, useCompareStore } from "@/store/compare";
import { dropHandlers } from "./Header";

/** Viewports of both sides, for linked scrolling. */
const viewports: Record<Side, HTMLDivElement | null> = { old: null, new: null };
/** Image id each side was last fitted for, so remounting a viewer keeps the user's zoom. */
const fittedFor: Record<Side, string | null> = { old: null, new: null };
let scrollGuard = 0;

/** Runs a programmatic scroll without letting linked scrolling echo it back. */
function guarded(action: () => void) {
  const token = ++scrollGuard;
  action();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (scrollGuard === token) scrollGuard = 0;
    }),
  );
}

const Highlight = memo(function Highlight({
  box,
  selected,
  hovered,
  interactive,
}: {
  box: OverlayBox;
  selected: boolean;
  hovered: boolean;
  interactive: boolean;
}) {
  const key = rowKey(box.row);
  const { select, hover } = useCompareStore(
    useShallow((s) => ({ select: s.select, hover: s.hover })),
  );
  return (
    <button
      type="button"
      aria-label={box.label}
      aria-pressed={selected}
      title={box.item.text}
      data-testid="highlight"
      data-status={box.status}
      tabIndex={interactive ? 0 : -1}
      className={`status-${box.status} absolute ${selected || hovered ? "z-[4]" : ""} ${interactive ? "" : "pointer-events-none"}`}
      style={{
        left: `${box.left}%`,
        top: `${box.top}%`,
        width: `${box.width}%`,
        height: `${box.height}%`,
      }}
      onMouseEnter={() => hover(key)}
      onMouseLeave={() => hover("")}
      onFocus={() => hover(key)}
      onBlur={() => hover("")}
      onClick={() => select(key)}
    >
      {box.marks.map((mark, index) => (
        <span
          key={index}
          className="pointer-events-none absolute rounded-[3px] bg-[var(--hl)]"
          style={{
            left: `${mark.left}%`,
            top: `${mark.top}%`,
            width: `${mark.width}%`,
            height: `${mark.height}%`,
            boxShadow: selected
              ? "0 0 0 2px var(--c), inset 0 -3px var(--c)"
              : hovered
                ? "inset 0 -3px var(--c)"
                : "inset 0 -2px color-mix(in srgb, var(--c) 70%, transparent)",
          }}
        />
      ))}
    </button>
  );
});

interface ViewerProps {
  side: Side;
  boxes: OverlayBox[];
  selectedIds: Set<string>;
  hoveredIds: Set<string>;
  selected: Row | null;
  spaceDown: boolean;
}

export function Viewer({ side, boxes, selectedIds, hoveredIds, selected, spaceDown }: ViewerProps) {
  const s = useCompareStore(
    useShallow((state) => ({
      image: state.images[side],
      before: state.images.old,
      zoom: state.zoom[side],
      view: state.view,
      mix: state.mix,
      heat: side === "new" ? (state.heat?.layer ?? null) : null,
      showHeat: state.showHeat,
      tool: state.tool,
      regions: state.regions,
      focus: state.focus,
      command: state.command,
      active: state.active,
      linkedScroll: state.linkedScroll,
      progress: state.progress[side],
      reading: state.phase === "reading",
      setZoom: state.setZoom,
      setActive: state.setActive,
      setFocus: state.setFocus,
      addRegion: state.addRegion,
      removeRegion: state.removeRegion,
      loadFiles: state.loadFiles,
    })),
  );
  const { image, zoom } = s;
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const heatCanvas = useRef<HTMLCanvasElement>(null);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const previousZoom = useRef(zoom);
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const [draft, setDraft] = useState<{
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null>(null);
  const focused = s.focus === side;
  const single = isOverlayView(s.view) && !!s.before && !!image && side === "new";
  const swipe = single && s.view === "swipe";

  useEffect(() => {
    viewports[side] = viewport.current;
    return () => {
      viewports[side] = null;
    };
  }, [side]);

  /** Zoom keeping `anchor` (viewport pixels) still; defaults to the centre. */
  const zoomTo = (value: number, anchor?: { x: number; y: number }) => {
    const el = viewport.current;
    if (!image || !el || !Number.isFinite(value)) return;
    const next = clampZoom(value);
    const point = anchor ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    pendingScroll.current = {
      left: anchoredScroll(el.scrollLeft, point.x, zoom, next),
      top: anchoredScroll(el.scrollTop, point.y, zoom, next),
    };
    s.setZoom(side, next);
  };
  const center = (box: Box, atZoom = zoom) => {
    const el = viewport.current;
    if (!el) return;
    guarded(() => {
      el.scrollLeft = ((box.x0 + box.x1) / 2) * atZoom - el.clientWidth / 2;
      el.scrollTop = ((box.y0 + box.y1) / 2) * atZoom - el.clientHeight / 2;
    });
  };

  // Apply the scroll that keeps the zoom anchor still. Zoom changed elsewhere
  // (toolbar, linked zoom) keeps the viewport centre still instead.
  useLayoutEffect(() => {
    const el = viewport.current;
    const previous = previousZoom.current;
    previousZoom.current = zoom;
    if (!el || previous === zoom) return;
    const target = pendingScroll.current ?? {
      left: anchoredScroll(el.scrollLeft, el.clientWidth / 2, previous, zoom),
      top: anchoredScroll(el.scrollTop, el.clientHeight / 2, previous, zoom),
    };
    pendingScroll.current = null;
    guarded(() => {
      el.scrollLeft = target.left;
      el.scrollTop = target.top;
    });
  }, [zoom]);

  // Fit each newly loaded screenshot to the viewer width (never above 100%),
  // so the whole page is visible instead of a cropped corner.
  useLayoutEffect(() => {
    const el = viewport.current;
    // Refit when the screenshot changes, or when the layout changes the viewer's shape.
    const key = `${image?.id}:${s.view === "stacked" ? "stacked" : isOverlayView(s.view) ? "overlay" : "side"}`;
    if (!image || !el || fittedFor[side] === key) return;
    fittedFor[side] = key;
    let fit = el.clientWidth / image.width;
    // A tall image gets a vertical scrollbar; leave room so no horizontal one appears.
    if (image.height * fit > el.clientHeight) fit = (el.clientWidth - 16) / image.width;
    fit = clampZoom(Math.min(1, fit));
    pendingScroll.current = { left: 0, top: 0 };
    if (Math.abs(fit - zoom) > 0.001) s.setZoom(side, fit);
    else guarded(() => el.scrollTo(0, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per image and layout
  }, [image?.id, s.view]);

  // Commands from the store: centre on the selected change, fit width or selection.
  const lastCommand = useRef(s.command.n);
  useEffect(() => {
    if (s.command.n === lastCommand.current) return;
    lastCommand.current = s.command.n;
    const el = viewport.current;
    if (!el || !image) return;
    const item = selected?.[side];
    if (s.command.kind === "center") {
      if (item) requestAnimationFrame(() => center(item));
      return;
    }
    if ((s.command.side ?? s.active) !== side) return;
    if (s.command.kind === "fit-width") zoomTo(el.clientWidth / image.width);
    else if (item) {
      const next = clampZoom(
        Math.min(
          (el.clientWidth * 0.8) / Math.max(1, item.x1 - item.x0),
          (el.clientHeight * 0.8) / Math.max(1, item.y1 - item.y0),
        ),
      );
      pendingScroll.current = {
        left: ((item.x0 + item.x1) / 2) * next - el.clientWidth / 2,
        top: ((item.y0 + item.y1) / 2) * next - el.clientHeight / 2,
      };
      s.setZoom(side, next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per command
  }, [s.command.n]);

  // Ctrl/Cmd + wheel zooms at the pointer; needs a non-passive listener.
  const wheelZoom = useRef(zoomTo);
  useEffect(() => {
    wheelZoom.current = zoomTo;
  });
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      wheelZoom.current(nextZoom(previousZoom.current, event.deltaY < 0 ? 1 : -1), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const el = heatCanvas.current;
    const heat = s.heat;
    if (!el || !heat) return;
    el.width = heat.width;
    el.height = heat.height;
    el.getContext("2d")?.putImageData(
      new ImageData(new Uint8ClampedArray(heat.tint), heat.width, heat.height),
      0,
      0,
    );
  }, [s.heat]);

  const toImage = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom };
  };
  const drawing = s.tool === "region" && !spaceDown;
  const meta = image ? `${image.name} · ${image.width} × ${image.height}` : "No screenshot";
  const title = !single
    ? SIDE_NAME[side].toUpperCase()
    : swipe
      ? "BEFORE | AFTER"
      : "BEFORE + AFTER";
  const presets = ZOOMS.includes(zoom) ? ZOOMS : [...ZOOMS, zoom].sort((a, b) => a - b);
  const actionButton =
    "btn btn-sm btn-ghost min-h-7 shrink-0 px-2 text-[12.5px] [@media(pointer:coarse)]:min-h-11";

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
      onPointerDown={() => s.setActive(side)}
      onFocus={() => s.setActive(side)}
      {...dropHandlers((file) => void s.loadFiles({ [side]: file ?? null }))}
    >
      <header className="flex min-h-11 items-center gap-2 border-b border-line px-2.5 py-1">
        <h2
          className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider ${
            side === "new" ? "bg-accent-soft text-accent" : "bg-raised text-ink"
          }`}
        >
          {title}
        </h2>
        <span className="min-w-0 truncate text-xs text-muted tabular-nums" title={meta}>
          {meta}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            className={actionButton}
            disabled={!image}
            onClick={() => zoomTo(nextZoom(zoom, -1))}
            aria-label={`Zoom out ${SIDE_NAME[side]}`}
          >
            −
          </button>
          <select
            className="h-7 rounded-md bg-raised px-1 text-[12.5px] font-medium tabular-nums disabled:opacity-50"
            value={String(zoom)}
            disabled={!image}
            onChange={(e) => zoomTo(Number(e.target.value))}
            aria-label={`${SIDE_NAME[side]} zoom`}
          >
            {presets.map((z) => (
              <option key={z} value={String(z)}>
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button
            type="button"
            className={actionButton}
            disabled={!image}
            onClick={() => zoomTo(nextZoom(zoom, 1))}
            aria-label={`Zoom in ${SIDE_NAME[side]}`}
          >
            +
          </button>
          <button
            type="button"
            className={actionButton}
            disabled={!image}
            onClick={() =>
              image && viewport.current && zoomTo(viewport.current.clientWidth / image.width)
            }
          >
            Fit
          </button>
          <button
            type="button"
            className={actionButton}
            disabled={!image}
            aria-expanded={focused}
            onClick={() => s.setFocus(focused ? null : side)}
          >
            {focused ? "Exit focus" : "Expand"}
          </button>
        </div>
      </header>

      <div
        ref={viewport}
        tabIndex={0}
        data-testid={`${side}-viewport`}
        aria-label={`${SIDE_NAME[side]} screenshot viewport`}
        className={`relative min-h-0 flex-1 overflow-auto overscroll-contain bg-viewer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/40 ${
          drawing ? "cursor-crosshair" : spaceDown ? "cursor-grab" : ""
        } data-[panning]:cursor-grabbing data-[panning]:select-none`}
        onScroll={() => {
          if (scrollGuard || !s.linkedScroll) return;
          const source = viewport.current;
          const target = viewports[side === "old" ? "new" : "old"];
          if (!source || !target) return;
          guarded(() => {
            target.scrollTop = proportionalScroll(
              source.scrollTop,
              source.scrollHeight - source.clientHeight,
              target.scrollHeight - target.clientHeight,
            );
            target.scrollLeft = proportionalScroll(
              source.scrollLeft,
              source.scrollWidth - source.clientWidth,
              target.scrollWidth - target.clientWidth,
            );
          });
        }}
        onDoubleClick={(event) => {
          if (drawing || !image || !viewport.current) return;
          event.preventDefault();
          zoomTo(Math.abs(zoom - 1) < 0.001 ? viewport.current.clientWidth / image.width : 1);
        }}
        onPointerDown={(event) => {
          const el = event.currentTarget;
          if (
            drawing &&
            event.button === 0 &&
            image &&
            canvas.current?.contains(event.target as Node)
          ) {
            event.preventDefault();
            el.setPointerCapture(event.pointerId);
            const point = toImage(event.clientX, event.clientY);
            setDraft({ start: point, end: point });
            return;
          }
          if (event.button !== 1 && !(spaceDown && event.button === 0)) return;
          event.preventDefault();
          pan.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: el.scrollLeft,
            top: el.scrollTop,
          };
          el.setPointerCapture(event.pointerId);
          el.setAttribute("data-panning", "true");
        }}
        onPointerMove={(event) => {
          if (draft) {
            setDraft({ ...draft, end: toImage(event.clientX, event.clientY) });
            return;
          }
          const p = pan.current;
          if (!p || p.id !== event.pointerId) return;
          event.currentTarget.scrollLeft = p.left - (event.clientX - p.x);
          event.currentTarget.scrollTop = p.top - (event.clientY - p.y);
        }}
        onPointerUp={(event) => {
          if (draft && image) {
            const region = regionFromDrag(
              draft.start,
              toImage(event.clientX, event.clientY),
              image,
              nextRegionId(),
            );
            setDraft(null);
            if (region) s.addRegion(region);
            return;
          }
          pan.current = null;
          event.currentTarget.removeAttribute("data-panning");
        }}
        onPointerCancel={(event) => {
          setDraft(null);
          pan.current = null;
          event.currentTarget.removeAttribute("data-panning");
        }}
      >
        {image ? (
          <div
            ref={canvas}
            className="relative overflow-hidden bg-white leading-none shadow-[0_0_0_1px_#0000000f]"
            style={{ width: image.width * zoom, height: image.height * zoom }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
            <img
              src={image.url}
              alt={`${SIDE_NAME[side]} screenshot`}
              draggable={false}
              className="block size-full max-w-none select-none"
            />
            {single && (
              // eslint-disable-next-line @next/next/no-img-element -- local blob URL
              <img
                src={s.before!.url}
                alt=""
                draggable={false}
                data-testid="ghost-image"
                className="pointer-events-none absolute inset-0 size-full max-w-none"
                style={
                  swipe
                    ? { clipPath: `inset(0 ${100 - s.mix}% 0 0)` }
                    : { opacity: (100 - s.mix) / 100 }
                }
              />
            )}
            {s.heat && (
              <canvas
                ref={heatCanvas}
                aria-hidden="true"
                data-testid="heat-layer"
                hidden={!s.showHeat}
                className="pointer-events-none absolute inset-0 size-full opacity-90 [image-rendering:pixelated]"
              />
            )}
            {swipe && (
              <div
                className="pointer-events-none absolute inset-y-0 z-[3] -ml-px w-0.5 bg-accent shadow-[0_0_0_1px_#fff9]"
                style={{ left: `${s.mix}%` }}
              />
            )}
            <div
              className="absolute inset-0 z-[2]"
              style={swipe ? { clipPath: `inset(0 0 0 ${s.mix}%)` } : undefined}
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
            {s.regions.map((region) => (
              <div
                key={region.id}
                data-testid="ignore-region"
                className="absolute z-[5] border-2 border-dashed border-muted bg-[repeating-linear-gradient(135deg,#58637233_0_6px,transparent_6px_12px)]"
                style={{
                  left: `${region.x * 100}%`,
                  top: `${region.y * 100}%`,
                  width: `${region.width * 100}%`,
                  height: `${region.height * 100}%`,
                }}
              >
                <button
                  type="button"
                  aria-label="Remove ignored area"
                  className="absolute -top-2.5 -right-2.5 grid size-5 place-items-center rounded-full border border-line bg-panel text-muted shadow-sm hover:text-ink"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => s.removeRegion(region.id)}
                >
                  <CloseIcon size={11} />
                </button>
              </div>
            ))}
            {draft && (
              <div
                className="absolute z-[6] border-2 border-accent bg-accent/10"
                style={{
                  left: Math.min(draft.start.x, draft.end.x) * zoom,
                  top: Math.min(draft.start.y, draft.end.y) * zoom,
                  width: Math.abs(draft.end.x - draft.start.x) * zoom,
                  height: Math.abs(draft.end.y - draft.start.y) * zoom,
                }}
              />
            )}
          </div>
        ) : (
          <div className="grid h-full min-h-48 place-items-center p-8 text-center text-muted">
            Drop a screenshot here, or use Choose above.
          </div>
        )}
        {s.reading && s.progress !== null && (
          <div className="pointer-events-none sticky inset-x-0 bottom-3 z-10 mx-auto w-fit rounded-full border border-line bg-panel/95 px-3.5 py-1.5 text-xs font-semibold shadow-card">
            Reading {SIDE_NAME[side]} text… {Math.round(s.progress * 100)}%
          </div>
        )}
      </div>
    </section>
  );
}
