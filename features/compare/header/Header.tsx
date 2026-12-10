"use client";

import { useShallow } from "zustand/react/shallow";
import { GitHubIcon, LockIcon, LogoIcon, SwapIcon } from "@/components/ui/icons";
import type { ComparisonResult } from "@/lib/core/pipeline";
import type { Completeness } from "@/lib/core/types";
import { useCompareStore, type Theme } from "@/store/compare";
import type { Summary } from "@/store/selectors";
import { ExportMenu } from "./ExportMenu";
import { FileSlot } from "./FileSlot";
import { SettingsMenu } from "./SettingsMenu";

const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL;
const THEMES: Theme[] = ["system", "light", "dark"];

/** App bar: brand, the two file slots, export, settings and global actions. */
export function Header({
  result,
  summary,
  completeness,
}: {
  result: ComparisonResult | null;
  summary: Summary;
  completeness: Completeness | null;
}) {
  const { theme, setTheme, swap, compare, reset, setHelpOpen, phase, hasBoth } = useCompareStore(
    useShallow((s) => ({
      theme: s.theme,
      setTheme: s.setTheme,
      swap: s.swap,
      compare: s.compare,
      reset: s.reset,
      setHelpOpen: s.setHelpOpen,
      phase: s.phase,
      hasBoth: !!(s.images.before && s.images.after),
    })),
  );
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent">
          <LogoIcon size={18} />
        </span>
        <div className="leading-tight">
          <h1 className="text-[15px] font-bold tracking-tight">Screenshot Compare</h1>
          <span
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-added"
            title="Screenshots and OCR results never leave this browser."
          >
            <LockIcon size={11} /> Processed on this device
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <FileSlot side="before" />
        <button
          type="button"
          className="btn btn-sm btn-ghost px-1.5"
          onClick={swap}
          aria-label="Swap Before and After"
          title="Swap Before and After"
        >
          <SwapIcon size={16} />
        </button>
        <FileSlot side="after" />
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
        <ExportMenu result={result} summary={summary} completeness={completeness} />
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
