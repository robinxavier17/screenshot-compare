"use client";

import { memo, useEffect, useRef } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { rowKey } from "@/lib/core/pipeline";
import type { Region } from "@/lib/core/types";
import type { PixelChangeLayer } from "@/lib/image/pixel-changes";
import type { OverlayBox } from "@/lib/view/overlay";
import { useCompareStore } from "@/store/compare";
import type { Draft } from "./usePointerTools";

/** Positions an element by percentages of its container. */
const percentBox = (left: number, top: number, width: number, height: number) => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});

const markShadow = (selected: boolean, hovered: boolean) =>
  selected
    ? "0 0 0 2px var(--c), inset 0 -3px var(--c)"
    : hovered
      ? "inset 0 -3px var(--c)"
      : "inset 0 -2px color-mix(in srgb, var(--c) 70%, transparent)";

/**
 * Matching text (UX-01): a plain fill, with no line or ring anywhere near the
 * letters. The fill reaches 2 px beyond the OCR box (which hugs the glyphs);
 * hover and selection only deepen the fill.
 */
const matchFill = (selected: boolean, hovered: boolean) => {
  const fill = selected
    ? "color-mix(in srgb, var(--c) 32%, transparent)"
    : hovered
      ? "color-mix(in srgb, var(--c) 22%, transparent)"
      : "var(--hl)";
  return { background: fill, boxShadow: `0 0 0 2px ${fill}` };
};

// Actions are read at call time instead of subscribed to, so hundreds of
// highlights add no store subscriptions.
const actions = () => useCompareStore.getState();

/** One clickable OCR item: changed words are marked, the rest is invisible. */
export const Highlight = memo(function Highlight({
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
  return (
    <button
      type="button"
      aria-label={box.label}
      aria-pressed={selected}
      title={box.item.text}
      data-testid="highlight"
      data-status={box.status}
      data-match={box.match}
      tabIndex={interactive ? 0 : -1}
      className={`status-${box.status} ${box.match === "exact" ? "match-exact" : ""} absolute ${selected || hovered ? "z-[4]" : ""} ${interactive ? "" : "pointer-events-none"}`}
      style={percentBox(box.left, box.top, box.width, box.height)}
      onMouseEnter={() => actions().hover(key)}
      onMouseLeave={() => actions().hover("")}
      onFocus={() => actions().hover(key)}
      onBlur={() => actions().hover("")}
      onClick={() => actions().select(key)}
    >
      {box.marks.map((mark, index) => (
        <span
          key={index}
          className="pointer-events-none absolute rounded-[3px] bg-[var(--hl)]"
          style={{
            ...percentBox(mark.left, mark.top, mark.width, mark.height),
            ...(box.match
              ? matchFill(selected, hovered)
              : { boxShadow: markShadow(selected, hovered) }),
          }}
        />
      ))}
    </button>
  );
});

/** Hatched ignore areas, each with a remove button. */
export function RegionLayer({
  regions,
  draft,
  zoom,
}: {
  regions: Region[];
  draft: Draft | null;
  zoom: number;
}) {
  return (
    <>
      {regions.map((region) => (
        <div
          key={region.id}
          data-testid="ignore-region"
          className="absolute z-[5] border-2 border-dashed border-muted bg-[repeating-linear-gradient(135deg,#58637233_0_6px,transparent_6px_12px)]"
          style={percentBox(
            region.x * 100,
            region.y * 100,
            region.width * 100,
            region.height * 100,
          )}
        >
          <button
            type="button"
            aria-label="Remove ignored area"
            className="absolute -top-2.5 -right-2.5 grid size-5 place-items-center rounded-full border border-line bg-panel text-muted shadow-sm hover:text-ink"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => actions().removeRegion(region.id)}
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
    </>
  );
}

/** The pixel-change tint, stretched over the screenshot. */
export function PixelChangeCanvas({
  layer,
  visible,
}: {
  layer: PixelChangeLayer;
  visible: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    el.width = layer.width;
    el.height = layer.height;
    // Copy: ImageData needs a plain ArrayBuffer-backed array.
    el.getContext("2d")?.putImageData(
      new ImageData(new Uint8ClampedArray(layer.tint), layer.width, layer.height),
      0,
      0,
    );
  }, [layer]);
  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      data-testid="pixel-change-layer"
      hidden={!visible}
      className="pointer-events-none absolute inset-0 size-full opacity-90 [image-rendering:pixelated]"
    />
  );
}
