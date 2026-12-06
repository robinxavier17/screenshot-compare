"use client";

import { create } from "zustand";
import { createReviewSlice } from "./slices/review";
import { createSessionSlice } from "./slices/session";
import { createUiSlice } from "./slices/ui";
import { createViewSlice } from "./slices/view";
import type { CompareStore } from "./types";

/**
 * The app's single store, composed from four slices so each concern lives
 * in its own file: session (screenshots and OCR), review (triage and
 * filters), view (zoom and layout) and ui (theme, help, toasts).
 */
export const useCompareStore = create<CompareStore>()((...args) => ({
  ...createSessionSlice(...args),
  ...createReviewSlice(...args),
  ...createViewSlice(...args),
  ...createUiSlice(...args),
}));

export { DIFFERENCES_ONLY } from "./slices/review";
export { nextRegionId, ocrKey } from "./slices/session";
export type * from "./types";
