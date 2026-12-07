"use client";

import { SIDE_NAME, type Side } from "@/lib/core/types";
import type { LoadedImage } from "@/lib/image/load";
import { ZOOMS, nextZoom } from "@/lib/view/zoom";

const ACTION =
  "btn btn-sm btn-ghost min-h-7 shrink-0 px-2 text-[12.5px] [@media(pointer:coarse)]:min-h-11";

interface Props {
  side: Side;
  title: string;
  image: LoadedImage | null;
  zoom: number;
  focused: boolean;
  onZoom: (zoom: number) => void;
  onFit: () => void;
  onToggleFocus: () => void;
}

/** Name, size and zoom controls above one screenshot. */
export function ViewerHeader({
  side,
  title,
  image,
  zoom,
  focused,
  onZoom,
  onFit,
  onToggleFocus,
}: Props) {
  const name = SIDE_NAME[side];
  const meta = image ? `${image.name} · ${image.width} × ${image.height}` : "No screenshot";
  // Show the current zoom in the list even when it is not a preset (after Fit).
  const presets = ZOOMS.includes(zoom) ? ZOOMS : [...ZOOMS, zoom].sort((a, b) => a - b);

  return (
    <header className="flex min-h-11 items-center gap-2 border-b border-line px-2.5 py-1">
      <h2
        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider ${
          side === "after" ? "bg-accent-soft text-accent" : "bg-raised text-ink"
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
          className={ACTION}
          disabled={!image}
          onClick={() => onZoom(nextZoom(zoom, -1))}
          aria-label={`Zoom out ${name}`}
        >
          −
        </button>
        <select
          className="h-7 rounded-md bg-raised px-1 text-[12.5px] font-medium tabular-nums disabled:opacity-50"
          value={String(zoom)}
          disabled={!image}
          onChange={(event) => onZoom(Number(event.target.value))}
          aria-label={`${name} zoom`}
        >
          {presets.map((z) => (
            <option key={z} value={String(z)}>
              {Math.round(z * 100)}%
            </option>
          ))}
        </select>
        <button
          type="button"
          className={ACTION}
          disabled={!image}
          onClick={() => onZoom(nextZoom(zoom, 1))}
          aria-label={`Zoom in ${name}`}
        >
          +
        </button>
        <button type="button" className={ACTION} disabled={!image} onClick={onFit}>
          Fit
        </button>
        <button
          type="button"
          className={ACTION}
          disabled={!image}
          aria-expanded={focused}
          onClick={onToggleFocus}
        >
          {focused ? "Exit focus" : "Expand"}
        </button>
      </div>
    </header>
  );
}
