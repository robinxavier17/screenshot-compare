import { isOverlayView, type Side, type ViewMode } from "@/lib/core/types";
import type { DataOf, Slice, Tool, ViewSlice } from "../types";

/** Data that resets with a new comparison; the command counter is kept. */
export const initialView: Omit<DataOf<ViewSlice>, "command"> = {
  view: "side" as ViewMode,
  layoutChosen: false,
  mix: 50,
  showPixelChanges: false,
  tool: "inspect" as Tool,
  zoom: { before: 1, after: 1 },
  active: "before" as Side,
  linkedZoom: false,
  linkedScroll: false,
  focus: null,
};

export const createViewSlice: Slice<ViewSlice> = (set) => ({
  ...initialView,
  command: { n: 0, kind: "center" },

  setView(view) {
    // Overlay views show only After, so it becomes the active side.
    set((s) => ({
      view,
      layoutChosen: true,
      active: isOverlayView(view) ? "after" : s.active,
      focus: isOverlayView(view) && s.focus === "before" ? null : s.focus,
    }));
  },
  setMix: (mix) => set({ mix }),
  setShowPixelChanges: (showPixelChanges) => set({ showPixelChanges }),
  setTool: (tool) => set({ tool }),
  setZoom(side, zoom) {
    set((s) => ({
      active: side,
      zoom: s.linkedZoom ? { before: zoom, after: zoom } : { ...s.zoom, [side]: zoom },
    }));
  },
  setActive: (active) => set({ active }),
  toggleLinkedZoom() {
    // Linking adopts the active side's zoom for both.
    set((s) => ({
      linkedZoom: !s.linkedZoom,
      zoom: s.linkedZoom ? s.zoom : { before: s.zoom[s.active], after: s.zoom[s.active] },
    }));
  },
  toggleLinkedScroll: () => set((s) => ({ linkedScroll: !s.linkedScroll })),
  setFocus: (focus) => set({ focus }),
  sendCommand: (kind, side) => set((s) => ({ command: { n: s.command.n + 1, kind, side } })),
});
