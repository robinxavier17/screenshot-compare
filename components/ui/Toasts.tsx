"use client";

import { useCompareStore } from "@/store/compare";
import { CloseIcon } from "./icons";

const tone = {
  info: "border-line",
  success: "border-added/50",
  error: "border-removed/60",
};

/** Short confirmations ("Report copied") that disappear on their own. */
export function Toasts() {
  const toasts = useCompareStore((s) => s.toasts);
  const dismiss = useCompareStore((s) => s.dismissToast);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-3"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          data-testid="toast"
          className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border bg-panel py-2 pr-2 pl-4 shadow-card ${tone[toast.tone]}`}
        >
          <span className={toast.tone === "error" ? "font-semibold text-removed" : ""}>
            {toast.text}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost px-1.5"
            aria-label="Dismiss"
            onClick={() => dismiss(toast.id)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
