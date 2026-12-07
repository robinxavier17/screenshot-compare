"use client";

import { useRef, useState, type PointerEvent, type RefObject } from "react";
import { regionFromDrag } from "@/lib/core/regions";
import type { LoadedImage } from "@/lib/image/load";
import { nextRegionId, useCompareStore } from "@/store/compare";

type Point = { x: number; y: number };
export type Draft = { start: Point; end: Point };

interface Options {
  image: LoadedImage | null;
  zoom: number;
  /** The element holding the image; drawing starts only inside it. */
  canvas: RefObject<HTMLDivElement | null>;
  /** True while the Ignore area tool is on. */
  drawing: boolean;
  /** True while Space is held. */
  spaceDown: boolean;
}

/**
 * Pointer handling for a viewport: drag to draw an ignore area (when the
 * tool is on), or pan with Space + drag or the middle button.
 */
export function usePointerTools({ image, zoom, canvas, drawing, spaceDown }: Options) {
  const addRegion = useCompareStore((s) => s.addRegion);
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  /** Converts a pointer position to image pixels. */
  const toImage = (event: PointerEvent): Point => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };
  const stopPanning = (el: HTMLElement) => {
    pan.current = null;
    el.removeAttribute("data-panning");
  };

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const el = event.currentTarget;
      const insideImage = canvas.current?.contains(event.target as Node);
      if (drawing && event.button === 0 && image && insideImage) {
        event.preventDefault();
        el.setPointerCapture(event.pointerId);
        const point = toImage(event);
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
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (draft) {
        setDraft({ ...draft, end: toImage(event) });
        return;
      }
      const start = pan.current;
      if (!start || start.id !== event.pointerId) return;
      event.currentTarget.scrollLeft = start.left - (event.clientX - start.x);
      event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (draft && image) {
        const region = regionFromDrag(draft.start, toImage(event), image, nextRegionId());
        setDraft(null);
        if (region) addRegion(region);
        return;
      }
      stopPanning(event.currentTarget);
    },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) {
      setDraft(null);
      stopPanning(event.currentTarget);
    },
  };

  return { draft, handlers };
}
