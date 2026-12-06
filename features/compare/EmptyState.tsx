"use client";

import { useRef } from "react";
import { ImageIcon, UploadIcon } from "@/components/ui/icons";
import { SIDE_NAME, type Side } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";
import { dropHandlers } from "./Header";

const STEPS = [
  ["Add two screenshots", "Before and After: browse, drop or paste."],
  ["Review the changes", "Text that changed, appeared or disappeared, highlighted on both."],
  ["Triage and share", "Mark each change Expected or Bug, then export a report."],
];

function DropZone({ side }: { side: Side }) {
  const loadFiles = useCompareStore((s) => s.loadFiles);
  const image = useCompareStore((s) => s.images[side]);
  const pending = useCompareStore((s) => s.pending[side]);
  const error = useCompareStore((s) => s.errors[side]);
  const input = useRef<HTMLInputElement>(null);
  return (
    <button
      type="button"
      data-side={side}
      data-testid={`${side}-zone`}
      onClick={() => input.current?.click()}
      className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-panel p-6 text-center transition-colors hover:border-accent hover:bg-accent-soft data-[drag]:border-accent data-[drag]:bg-accent-soft"
      {...dropHandlers((file) => void loadFiles({ [side]: file ?? null }))}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL
        <img
          src={image.url}
          alt=""
          className="max-h-24 rounded border border-line object-contain"
        />
      ) : (
        <span className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent">
          <UploadIcon size={22} />
        </span>
      )}
      <span
        className={`text-[11px] font-bold tracking-wider ${side === "new" ? "text-accent" : "text-muted"}`}
      >
        {SIDE_NAME[side].toUpperCase()}
      </span>
      <strong className="text-base">
        {pending
          ? "Loading…"
          : image
            ? image.name
            : side === "old"
              ? "Original screenshot"
              : "Updated screenshot"}
      </strong>
      <span className={`text-sm ${error ? "font-semibold text-removed" : "text-muted"}`}>
        {error ??
          (image ? "Click to replace" : "Click to browse, drop a file, or paste with Ctrl/Cmd+V")}
      </span>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onClick={(e) => e.stopPropagation()}
        onChange={(event) => {
          void loadFiles({ [side]: event.target.files?.[0] ?? null });
          event.target.value = "";
        }}
      />
    </button>
  );
}

/** First screen: what the tool does, where to drop files, and a one-click example. */
export function EmptyState() {
  const loadExample = useCompareStore((s) => s.loadExample);
  return (
    <div className="col-span-full overflow-auto bg-bg px-5 py-10">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-center text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          See exactly what changed between two screenshots
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted text-balance">
          Text is read with OCR and compared word by word; a pixel diff shows everything else.
          Nothing is uploaded: it all runs in your browser.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <DropZone side="old" />
          <DropZone side="new" />
        </div>
        <div className="mt-5 flex justify-center">
          <button type="button" className="btn btn-primary" onClick={() => void loadExample()}>
            <ImageIcon size={16} /> Try it with example screenshots
          </button>
        </div>
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="rounded-xl border border-line bg-panel p-4">
              <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                {index + 1}
              </span>
              <strong className="mt-2 block">{title}</strong>
              <span className="text-sm text-muted">{text}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
