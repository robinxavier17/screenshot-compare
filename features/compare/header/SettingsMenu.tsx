"use client";

import { useShallow } from "zustand/react/shallow";
import { Menu } from "@/components/ui/Menu";
import { SettingsIcon } from "@/components/ui/icons";
import { COMPARE_MODES, type CompareModeId } from "@/lib/core/strategies";
import { OCR_LANGUAGES } from "@/lib/ocr/provider";
import { useCompareStore } from "@/store/compare";

/** Text-ignore options shown as checkboxes: store key, label and example. */
const IGNORE_OPTIONS = [
  ["ignoreCase", "Letter case", "Login equals LOGIN"],
  ["ignorePunctuation", "Punctuation", "Save! equals Save"],
  ["ignoreNumbers", "Numbers", "Dates, prices and IDs count as equal"],
] as const;

/** Comparison options and the OCR language. */
export function SettingsMenu() {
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
              onChange={(event) => setOptions({ mode: event.target.value as CompareModeId })}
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
              onChange={(event) => setOptions({ threshold: Number(event.target.value) })}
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
            {IGNORE_OPTIONS.map(([key, label, hint]) => (
              <label key={key} className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  className="mt-1 size-[15px]"
                  checked={options[key]}
                  onChange={(event) => setOptions({ [key]: event.target.checked })}
                  aria-label={`Ignore ${label.toLowerCase()}`}
                />
                <span>
                  {label}
                  <span className="block text-xs text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              className="mt-1 size-[15px]"
              checked={options.strictNumbers && !options.ignoreNumbers}
              disabled={options.ignoreNumbers}
              onChange={(event) => setOptions({ strictNumbers: event.target.checked })}
              aria-label="Strict numbers"
            />
            <span>
              Strict numbers
              <span className="block text-xs text-muted">
                {options.ignoreNumbers
                  ? "Off while numbers are ignored."
                  : "Signs, currency, decimals, % and reference punctuation must match exactly."}
              </span>
            </span>
          </label>
          <label className="block">
            <span className="label-caps">Text language</span>
            <select
              className="btn mt-1 w-full justify-start"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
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
