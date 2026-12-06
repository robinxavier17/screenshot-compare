"use client";

import { useRef, type DragEvent } from "react";
import { useShallow } from "zustand/react/shallow";
import { Menu, MenuItem } from "@/components/ui/Menu";
import {
  GitHubIcon,
  LockIcon,
  LogoIcon,
  SettingsIcon,
  ShareIcon,
  SwapIcon,
} from "@/components/ui/icons";
import type { ComparisonResult } from "@/lib/core/pipeline";
import { COMPARE_MODES, type GroupMode } from "@/lib/core/strategies";
import { SIDE_NAME, type Side } from "@/lib/core/types";
import { EXPORTERS, type Exporter } from "@/lib/export";
import { cropToDataUrl } from "@/lib/image/client";
import { OCR_LANGUAGES } from "@/lib/ocr/provider";
import { useCompareStore, type Theme } from "@/store/compare";
import type { Summary } from "@/store/selectors";

const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL;
const THEMES: Theme[] = ["system", "light", "dark"];

export function dropHandlers(onFile: (file: File | undefined) => void) {
  return {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      event.currentTarget.setAttribute("data-drag", "true");
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node))
        event.currentTarget.removeAttribute("data-drag");
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.removeAttribute("data-drag");
      onFile(event.dataTransfer.files[0]);
    },
  };
}

/** Shows which screenshot is loaded on one side; click or drop to replace it. */
function FileSlot({ side }: { side: Side }) {
  const image = useCompareStore((s) => s.images[side]);
  const pending = useCompareStore((s) => s.pending[side]);
  const error = useCompareStore((s) => s.errors[side]);
  const loadFiles = useCompareStore((s) => s.loadFiles);
  const input = useRef<HTMLInputElement>(null);
  const load = (file: File | undefined | null) => void loadFiles({ [side]: file ?? null });

  return (
    <div
      data-side={side}
      className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-bg py-1 pr-1 pl-1.5 data-[drag]:border-accent data-[drag]:bg-accent-soft"
      {...dropHandlers(load)}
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
          className={`block text-[10.5px] font-bold tracking-wider ${side === "new" ? "text-accent" : "text-muted"}`}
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
        onClick={() => input.current?.click()}
        aria-label={`${image ? "Replace" : "Choose"} the ${SIDE_NAME[side]} screenshot`}
      >
        {image ? "Replace" : "Choose"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        data-testid={`${side}-file`}
        onChange={(event) => {
          load(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function download(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([mime.startsWith("text/csv") ? "﻿" + content : content], { type: mime }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportMenu({ result, summary }: { result: ComparisonResult | null; summary: Summary }) {
  const { images, reviews, regions, heat, toast } = useCompareStore(
    useShallow((s) => ({
      images: s.images,
      reviews: s.reviews,
      regions: s.regions,
      heat: s.heat,
      toast: s.toast,
    })),
  );
  const run = async (exporter: Exporter) => {
    if (!result || !images.old || !images.new) {
      toast("Compare two screenshots before exporting.", "error");
      return;
    }
    const rows = result.rows.filter((r) => r.status !== "same");
    const content = exporter.build({
      rows,
      reviews,
      names: { old: images.old.name, new: images.new.name },
      summary: {
        matched: `${summary.matched}% matched`,
        pixelChange: heat ? `${(heat.layer.ratio * 100).toFixed(1)}% of pixels changed` : null,
        ignoredRegions: regions.length,
      },
      crop: (side, box) => cropToDataUrl(images[side]!, box),
    });
    if (exporter.clipboard) {
      try {
        await navigator.clipboard.writeText(content);
        toast("Markdown table copied.", "success");
      } catch {
        download(`screen-compare.${exporter.extension}`, exporter.mime, content);
        toast("Clipboard unavailable, so the report was downloaded instead.");
      }
      return;
    }
    download(`screen-compare-report.${exporter.extension}`, exporter.mime, content);
    toast(`${exporter.extension.toUpperCase()} report downloaded.`, "success");
  };

  return (
    <Menu
      label={
        <>
          <ShareIcon size={15} /> Export
        </>
      }
      buttonClassName="btn"
    >
      {(close) =>
        EXPORTERS.map((exporter) => (
          <MenuItem
            key={exporter.id}
            title={exporter.label}
            description={exporter.description}
            onClick={() => {
              close();
              void run(exporter);
            }}
          />
        ))
      }
    </Menu>
  );
}

function SettingsMenu() {
  const { options, setOptions, language, setLanguage } = useCompareStore(
    useShallow((s) => ({
      options: s.options,
      setOptions: s.setOptions,
      language: s.language,
      setLanguage: s.setLanguage,
    })),
  );
  const mode = COMPARE_MODES[options.mode];
  return (
    <Menu
      label={
        <>
          <SettingsIcon size={15} /> Settings
        </>
      }
      width="w-80"
    >
      {() => (
        <div className="space-y-3.5 p-2.5" aria-label="Comparison settings">
          <label className="block">
            <span className="label-caps">Compare by</span>
            <select
              className="btn mt-1 w-full justify-start"
              value={options.mode}
              onChange={(e) => setOptions({ mode: e.target.value as GroupMode })}
            >
              {Object.entries(COMPARE_MODES).map(([id, m]) => (
                <option key={id} value={id}>
                  {m.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted">{mode.description}</span>
          </label>
          <label
            className="block"
            title="How similar two pieces of text must be to count as the same element"
          >
            <span className="flex justify-between">
              <span className="label-caps">Match at</span>
              <output className="font-semibold tabular-nums">{options.threshold}%</output>
            </span>
            <input
              type="range"
              min={50}
              max={100}
              value={options.threshold}
              disabled={!mode.matching.usesThreshold}
              onChange={(e) => setOptions({ threshold: Number(e.target.value) })}
              className="mt-1 w-full disabled:opacity-50"
              aria-label="Match at"
            />
            <span className="block text-xs text-muted">
              {mode.matching.usesThreshold
                ? "Lower finds more renamed text as Changed."
                : "Not used for exact lines."}
            </span>
          </label>
          <fieldset className="space-y-1.5">
            <legend className="label-caps mb-1">Ignore</legend>
            {(
              [
                ["ignoreCase", "Letter case", "Login equals LOGIN"],
                ["ignorePunctuation", "Punctuation", "Save! equals Save"],
                ["ignoreNumbers", "Numbers", "Dates, prices and IDs count as equal"],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  className="mt-1 size-[15px]"
                  checked={options[key]}
                  onChange={(e) => setOptions({ [key]: e.target.checked })}
                  aria-label={`Ignore ${label.toLowerCase()}`}
                />
                <span>
                  {label}
                  <span className="block text-xs text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="block">
            <span className="label-caps">Text language</span>
            <select
              className="btn mt-1 w-full justify-start"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {OCR_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted">
              English is built in. Other languages download a model (2–15 MB) once; screenshots
              still stay on this device.
            </span>
          </label>
        </div>
      )}
    </Menu>
  );
}

export function Header({ result, summary }: { result: ComparisonResult | null; summary: Summary }) {
  const { theme, setTheme, swap, compare, reset, setHelpOpen, phase, hasBoth } = useCompareStore(
    useShallow((s) => ({
      theme: s.theme,
      setTheme: s.setTheme,
      swap: s.swap,
      compare: s.compare,
      reset: s.reset,
      setHelpOpen: s.setHelpOpen,
      phase: s.phase,
      hasBoth: !!(s.images.old && s.images.new),
    })),
  );
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent">
          <LogoIcon size={18} />
        </span>
        <div className="leading-tight">
          <h1 className="text-[15px] font-bold tracking-tight">Screen Compare</h1>
          <span
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-added"
            title="Screenshots and OCR results never leave this browser."
          >
            <LockIcon size={11} /> Processed on this device
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <FileSlot side="old" />
        <button
          type="button"
          className="btn btn-sm btn-ghost px-1.5"
          onClick={swap}
          aria-label="Swap Before and After"
          title="Swap Before and After"
        >
          <SwapIcon size={16} />
        </button>
        <FileSlot side="new" />
        {hasBoth && phase !== "reading" && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void compare()}
            title="Read the text again with the current language"
          >
            Re-run
          </button>
        )}
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <ExportMenu result={result} summary={summary} />
        <SettingsMenu />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])}
          title="Cycle system, light and dark theme"
        >
          Theme: {theme}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setHelpOpen(true)}
          title="Help and keyboard shortcuts (?)"
        >
          Help
        </button>
        <button type="button" className="btn btn-ghost" onClick={reset}>
          Reset
        </button>
        {REPO_URL && (
          <a
            className="btn btn-ghost px-2"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Source code on GitHub"
          >
            <GitHubIcon />
          </a>
        )}
      </div>
    </header>
  );
}
