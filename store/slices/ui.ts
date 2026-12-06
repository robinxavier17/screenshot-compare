import type { Slice, UiSlice } from "../types";

/** Toasts on screen at once; older ones are dropped. */
const MAX_TOASTS = 3;
const TOAST_MS = 3500;
/** Errors stay longer so there is time to read them. */
const ERROR_TOAST_MS = 6000;

let toastId = 0;

export const createUiSlice: Slice<UiSlice> = (set, get) => ({
  theme: "system",
  helpOpen: false,
  toasts: [],

  setTheme(theme) {
    set({ theme });
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {
      // Storage may be unavailable (private browsing); the theme still applies.
    }
  },
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  toast(text, tone = "info") {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-(MAX_TOASTS - 1)), { id, text, tone }] }));
    setTimeout(() => get().dismissToast(id), tone === "error" ? ERROR_TOAST_MS : TOAST_MS);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
});
