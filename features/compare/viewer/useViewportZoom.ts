"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { isOverlayView, type Box, type Row, type Side, type ViewMode } from "@/lib/core/types";
import type { LoadedImage } from "@/lib/image/load";
import { anchoredScroll, clampZoom, fitBoxZoom, fitWidthZoom, nextZoom } from "@/lib/view/zoom";
import { useCompareStore, type ViewerCommand } from "@/store/compare";
import { withoutScrollSync } from "./linked-scroll";

type Point = { x: number; y: number };

/** Image id and layout each side was last fitted for; survives remounts. */
const fittedFor: Record<Side, string | null> = { before: null, after: null };

interface Options {
  side: Side;
  viewport: RefObject<HTMLDivElement | null>;
  image: LoadedImage | null;
  zoom: number;
  view: ViewMode;
  command: ViewerCommand;
  active: Side;
  selected: Row | null;
}

/**
 * Everything about zoom and scroll position for one viewer:
 * zooming around an anchor point, fitting new screenshots, Ctrl/Cmd + wheel,
 * and the one-shot commands (centre on a change, fit width, fit selection).
 */
export function useViewportZoom({
  side,
  viewport,
  image,
  zoom,
  view,
  command,
  active,
  selected,
}: Options) {
  const setZoom = useCompareStore((s) => s.setZoom);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const previousZoom = useRef(zoom);

  /** Zooms keeping `anchor` (viewport pixels) still; defaults to the centre. */
  const zoomTo = (value: number, anchor?: Point) => {
    const el = viewport.current;
    if (!image || !el || !Number.isFinite(value)) return;
    const next = clampZoom(value);
    const point = anchor ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    pendingScroll.current = {
      left: anchoredScroll(el.scrollLeft, point.x, zoom, next),
      top: anchoredScroll(el.scrollTop, point.y, zoom, next),
    };
    setZoom(side, next);
  };

  /** Zooms so the screenshot's whole width is visible. */
  const fitWidth = () => {
    const el = viewport.current;
    if (image && el) zoomTo(fitWidthZoom(el.clientWidth, el.clientHeight, image));
  };

  /** Zooms in on `box` and centres it. */
  const fitBox = (box: Box) => {
    const el = viewport.current;
    if (!el) return;
    const next = fitBoxZoom(el.clientWidth, el.clientHeight, box);
    pendingScroll.current = {
      left: ((box.x0 + box.x1) / 2) * next - el.clientWidth / 2,
      top: ((box.y0 + box.y1) / 2) * next - el.clientHeight / 2,
    };
    setZoom(side, next);
  };

  const center = (box: Box) => {
    const el = viewport.current;
    if (!el) return;
    withoutScrollSync(() => {
      el.scrollLeft = ((box.x0 + box.x1) / 2) * zoom - el.clientWidth / 2;
      el.scrollTop = ((box.y0 + box.y1) / 2) * zoom - el.clientHeight / 2;
    });
  };

  // Apply the scroll that keeps the zoom anchor still. A zoom changed
  // elsewhere (toolbar, linked zoom) keeps the viewport centre still.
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
    withoutScrollSync(() => {
      el.scrollLeft = target.left;
      el.scrollTop = target.top;
    });
  }, [zoom, viewport]);

  // Fit each new screenshot, and refit when the layout changes the viewer's
  // shape, so the whole page is visible instead of a cropped corner.
  const layout = view === "stacked" ? "stacked" : isOverlayView(view) ? "overlay" : "side";
  useLayoutEffect(() => {
    const el = viewport.current;
    const key = `${image?.id}:${layout}`;
    if (!image || !el || fittedFor[side] === key) return;
    fittedFor[side] = key;
    const fit = fitWidthZoom(el.clientWidth, el.clientHeight, image, { cap: true });
    pendingScroll.current = { left: 0, top: 0 };
    if (Math.abs(fit - zoom) > 0.001) setZoom(side, fit);
    else withoutScrollSync(() => el.scrollTo(0, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per image and layout
  }, [image?.id, layout]);

  // One-shot commands from the store.
  const lastCommand = useRef(command.n);
  useEffect(() => {
    if (command.n === lastCommand.current) return;
    lastCommand.current = command.n;
    const item = selected?.[side];
    if (command.kind === "center") {
      if (item) requestAnimationFrame(() => center(item));
      return;
    }
    if ((command.side ?? active) !== side) return;
    if (command.kind === "fit-width") fitWidth();
    else if (item) fitBox(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per command
  }, [command.n]);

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
  }, [viewport]);

  return { zoomTo, fitWidth };
}
