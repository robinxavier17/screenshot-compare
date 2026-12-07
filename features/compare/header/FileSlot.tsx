"use client";

import { SIDE_NAME, type Side } from "@/lib/core/types";
import { useFileInput } from "@/components/ui/useFileInput";
import { useCompareStore } from "@/store/compare";

/** Shows which screenshot is loaded on one side; click or drop to replace it. */
export function FileSlot({ side }: { side: Side }) {
  const image = useCompareStore((s) => s.images[side]);
  const pending = useCompareStore((s) => s.pending[side]);
  const error = useCompareStore((s) => s.errors[side]);
  const loadFiles = useCompareStore((s) => s.loadFiles);
  const file = useFileInput((f) => void loadFiles({ [side]: f ?? null }));

  return (
    <div
      data-side={side}
      className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-bg py-1 pr-1 pl-1.5 data-[drag]:border-accent data-[drag]:bg-accent-soft"
      {...file.dropProps}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL
        <img
          src={image.url}
          alt=""
          className="size-7 shrink-0 rounded border border-line bg-white object-cover object-top"
        />
      ) : (
        <span className="size-7 shrink-0 rounded border border-dashed border-line-strong" />
      )}
      <span className="min-w-0 leading-tight">
        <span
          className={`block text-[10.5px] font-bold tracking-wider ${side === "after" ? "text-accent" : "text-muted"}`}
        >
          {SIDE_NAME[side].toUpperCase()}
        </span>
        <span
          className={`block max-w-40 truncate text-xs ${error ? "text-removed" : ""}`}
          title={error ?? image?.name}
          data-testid={`${side}-name`}
        >
          {pending ? "Loading…" : error ? "Could not load" : image ? image.name : "No screenshot"}
        </span>
      </span>
      <button
        type="button"
        className="btn btn-sm ml-1"
        onClick={file.open}
        aria-label={`${image ? "Replace" : "Choose"} the ${SIDE_NAME[side]} screenshot`}
      >
        {image ? "Replace" : "Choose"}
      </button>
      <input {...file.inputProps} data-testid={`${side}-file`} />
    </div>
  );
}
