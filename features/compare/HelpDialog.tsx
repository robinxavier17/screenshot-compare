"use client";

import { useEffect, useRef } from "react";
import { useCompareStore } from "@/store/compare";

export const SHORTCUTS: [string, string][] = [
  ["N / P", "Next / previous change, centred in both screenshots"],
  ["E / B", "Mark the selected change Expected / Bug (press again to clear)"],
  ["V", "Cycle view: Side by side, Stacked, Swipe, Blend"],
  ["R", "Draw an area to ignore (clocks, ads, avatars)"],
  ["Space", "Hold and drag to pan; middle-button drag also works"],
  ["Ctrl/Cmd + wheel", "Zoom at the pointer; double-click toggles Fit and 100%"],
  ["Esc", "Leave drawing mode or an expanded viewer"],
  ["?", "Show this help"],
];

export function HelpDialog() {
  const open = useCompareStore((s) => s.helpOpen);
  const setHelpOpen = useCompareStore((s) => s.setHelpOpen);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={() => setHelpOpen(false)}
      aria-labelledby="help-title"
      className="m-auto w-[min(600px,calc(100vw-28px))] rounded-2xl border border-line bg-panel px-6 py-5 text-ink shadow-card backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="help-title" className="text-lg font-bold">
          How to use Screen Compare
        </h2>
        <button type="button" className="btn btn-sm" onClick={() => setHelpOpen(false)}>
          Close
        </button>
      </div>
      <p className="mt-2 text-muted">
        Add a Before and an After screenshot. Text is read with OCR and matched; changed words are
        highlighted on both images and listed on the right. Mark each change Expected or Bug, then
        export a report.
      </p>
      <h3 className="label-caps mt-4">Keyboard</h3>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5">
        {SHORTCUTS.map(([keys, text]) => (
          <div key={keys} className="contents">
            <dt>
              <kbd className="kbd">{keys}</kbd>
            </dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <h3 className="label-caps mt-4">Good to know</h3>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted">
        <li>
          Swipe and Blend lay Before over After; Pixel changes tints every pixel that differs,
          including non-text changes.
        </li>
        <li>
          Changed text whose pixels are identical is an OCR misread, so it is reported as Same
          (pixel-identical).
        </li>
        <li>
          Settings re-match instantly; text is only read again when the screenshots or language
          change.
        </li>
        <li>
          Screenshots never leave this browser. English OCR is built in; other languages download a
          model once.
        </li>
        <li>
          OCR is approximate. Limits: 20 MB, 50 million scaled pixels, 16,384 scaled pixels wide.
        </li>
      </ul>
    </dialog>
  );
}
