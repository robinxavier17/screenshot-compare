"use client";

import { create } from "zustand";
import { DEFAULT_OPTIONS, reviewKey, type CompareOptions } from "@/lib/core/pipeline";
import {
  SIDES,
  SIDE_NAME,
  isOverlayView,
  preferredLayout,
  type OcrLine,
  type PerSide,
  type Region,
  type ReviewState,
  type Row,
  type Side,
  type Status,
  type ViewMode,
} from "@/lib/core/types";
import {
  computeHeat,
  loadImage,
  releaseImage,
  type HeatLayer,
  type LoadedImage,
} from "@/lib/image/client";
import { languageByCode, type OcrProvider } from "@/lib/ocr/provider";
import { TesseractProvider } from "@/lib/ocr/tesseract";

/** The comparison job as a small state machine. */
export type Phase = "idle" | "loading" | "reading" | "ready" | "error";
export type Tool = "inspect" | "region";
export type ReviewFilter = "all" | "unreviewed" | "expected" | "bug";
export type Theme = "system" | "light" | "dark";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

/** One-shot commands for the viewers (centre on a change, fit width…). */
export interface ViewerCommand {
  n: number;
  kind: "center" | "fit-width" | "fit-selection";
  side?: Side;
}

export interface CompareState {
  images: PerSide<LoadedImage | null>;
  pending: PerSide<boolean>;
  errors: PerSide<string | null>;
  /** OCR lines by `${imageId}:${language}`. */
  ocr: Record<string, OcrLine[]>;
  phase: Phase;
  message: string;
  progress: PerSide<number | null>;
  options: CompareOptions;
  language: string;
  regions: Region[];
  reviews: Record<string, ReviewState>;
  heat: { key: string; layer: HeatLayer } | null;

  selectedKey: string;
  hoveredKey: string;
  statusFilter: Record<Status, boolean>;
  reviewFilter: ReviewFilter;
  search: string;

  view: ViewMode;
  /** True once the user picks a view; until then the layout follows the screenshots' shape. */
  layoutChosen: boolean;
  mix: number;
  showHeat: boolean;
  tool: Tool;
  zoom: PerSide<number>;
  active: Side;
  linkedZoom: boolean;
  linkedScroll: boolean;
  focus: Side | null;
  command: ViewerCommand;

  theme: Theme;
  helpOpen: boolean;
  toasts: Toast[];
}

export interface CompareActions {
  loadFiles(files: Partial<PerSide<File | null | undefined>>): Promise<void>;
  loadExample(): Promise<void>;
  compare(): Promise<void>;
  swap(): void;
  reset(): void;
  setOptions(patch: Partial<CompareOptions>): void;
  setLanguage(code: string): void;
  addRegion(region: Region): void;
  removeRegion(id: string): void;
  clearRegions(): void;
  setReview(row: Row, state: ReviewState | null): void;
  select(key: string, center?: boolean): void;
  hover(key: string): void;
  toggleStatus(status: Status): void;
  setDifferencesOnly(only: boolean): void;
  setReviewFilter(filter: ReviewFilter): void;
  setSearch(search: string): void;
  setView(view: ViewMode): void;
  setMix(mix: number): void;
  setShowHeat(show: boolean): void;
  setTool(tool: Tool): void;
  setZoom(side: Side, zoom: number): void;
  setActive(side: Side): void;
  toggleLinkedZoom(): void;
  toggleLinkedScroll(): void;
  setFocus(side: Side | null): void;
  sendCommand(kind: ViewerCommand["kind"], side?: Side): void;
  setTheme(theme: Theme): void;
  setHelpOpen(open: boolean): void;
  toast(text: string, tone?: Toast["tone"]): void;
  dismissToast(id: number): void;
}

export const DIFFERENCES_ONLY: Record<Status, boolean> = {
  changed: true,
  removed: true,
  added: true,
  same: false,
};

const initialSession = {
  images: { old: null, new: null },
  pending: { old: false, new: false },
  errors: { old: null, new: null },
  ocr: {},
  phase: "idle" as Phase,
  message: "",
  progress: { old: null, new: null },
  options: DEFAULT_OPTIONS,
  regions: [],
  reviews: {},
  heat: null,
  selectedKey: "",
  hoveredKey: "",
  statusFilter: DIFFERENCES_ONLY,
  reviewFilter: "all" as ReviewFilter,
  search: "",
  view: "side" as ViewMode,
  layoutChosen: false,
  mix: 50,
  showHeat: false,
  tool: "inspect" as Tool,
  zoom: { old: 1, new: 1 },
  active: "old" as Side,
  linkedZoom: false,
  linkedScroll: false,
  focus: null,
} satisfies Partial<CompareState>;

export const ocrKey = (image: LoadedImage, language: string) => `${image.id}:${language}`;
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Bumped on every load, swap and reset; async work from an older run is ignored. */
let generation = 0;
const revision: PerSide<number> = { old: 0, new: 0 };
let provider: OcrProvider | null = null;
let toastId = 0;
let regionId = 0;
export const nextRegionId = () => `region-${++regionId}`;

export const useCompareStore = create<CompareState & CompareActions>()((set, get) => {
  const refreshHeat = () => {
    const { images, regions } = get();
    if (!images.old || !images.new) return;
    const key = `${images.old.id}:${images.new.id}:${JSON.stringify(regions)}`;
    if (get().heat?.key === key) return;
    computeHeat(images.old, images.new, regions)
      .then((layer) => {
        const current = get();
        const currentKey =
          current.images.old && current.images.new
            ? `${current.images.old.id}:${current.images.new.id}:${JSON.stringify(current.regions)}`
            : "";
        if (currentKey === key) set({ heat: { key, layer } });
      })
      .catch(() => undefined);
  };

  return {
    ...initialSession,
    command: { n: 0, kind: "center" },
    language: "eng",
    theme: "system",
    helpOpen: false,
    toasts: [],

    async loadFiles(files) {
      const sides = SIDES.filter((side) => files[side] !== undefined);
      if (!sides.length) return;
      const run = ++generation;
      const revisions = { ...revision };
      for (const side of sides) revisions[side] = ++revision[side];
      set((s) => ({
        phase: "loading",
        message:
          sides.length > 1
            ? "Loading screenshots…"
            : `Loading the ${SIDE_NAME[sides[0]]} screenshot…`,
        pending: { ...s.pending, ...Object.fromEntries(sides.map((x) => [x, true])) },
        errors: { ...s.errors, ...Object.fromEntries(sides.map((x) => [x, null])) },
        progress: { old: null, new: null },
        selectedKey: "",
        heat: null,
      }));
      const loaded = await Promise.all(
        sides.map(async (side) => {
          try {
            const file = files[side];
            if (!file) throw new Error("Choose an image file.");
            return { side, image: await loadImage(file), error: null };
          } catch (error) {
            return {
              side,
              image: null,
              error: `Could not load the ${SIDE_NAME[side]} screenshot: ${errorText(error)}`,
            };
          }
        }),
      );
      const images = { ...get().images };
      const errors = { ...get().errors };
      const pending = { ...get().pending };
      const replaced: LoadedImage[] = [];
      let failure: string | null = null;
      for (const { side, image, error } of loaded) {
        if (revisions[side] !== revision[side]) {
          releaseImage(image);
          continue;
        }
        pending[side] = false;
        if (error) {
          failure = error;
          errors[side] = error;
          continue;
        }
        if (images[side]) replaced.push(images[side]!);
        images[side] = image;
      }
      set((s) => ({
        images,
        errors,
        pending,
        view:
          !s.layoutChosen && !isOverlayView(s.view) && images.old && images.new
            ? preferredLayout([images.old, images.new])
            : s.view,
        zoom: s.linkedZoom
          ? s.zoom
          : { ...s.zoom, ...Object.fromEntries(sides.map((x) => [x, 1])) },
      }));
      // Release replaced images once React has switched to the new ones.
      if (replaced.length) setTimeout(() => replaced.forEach(releaseImage), 0);
      if (run !== generation) return;
      if (failure) set({ phase: "error", message: failure });
      else if (images.old && images.new) {
        refreshHeat();
        await get().compare();
      } else set({ phase: "idle", message: "Choose the other screenshot to start comparing." });
    },

    async loadExample() {
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      try {
        const [before, after] = await Promise.all(
          (["old", "new"] as const).map(async (name) => {
            const response = await fetch(`${base}/samples/${name}.png`);
            if (!response.ok) throw new Error("The example screenshots are unavailable.");
            return new File(
              [await response.blob()],
              `example-${name === "old" ? "before" : "after"}.png`,
              {
                type: "image/png",
              },
            );
          }),
        );
        await get().loadFiles({ old: before, new: after });
      } catch (error) {
        set({ phase: "error", message: errorText(error) });
      }
    },

    async compare() {
      const run = ++generation;
      const stale = () => run !== generation;
      const { images, language, ocr, pending } = get();
      if (pending.old || pending.new) {
        set({ phase: "error", message: "Wait for the screenshots to finish loading." });
        return;
      }
      if (!images.old || !images.new) {
        set({ phase: "error", message: "Choose both screenshots to compare." });
        return;
      }
      const lang = languageByCode(language);
      const missing = SIDES.filter((side) => !ocr[ocrKey(images[side]!, lang.code)]);
      if (!missing.length) {
        set({ phase: "ready", message: "" });
        return;
      }
      set({
        phase: "reading",
        message: lang.bundled
          ? "Reading text…"
          : `Downloading the ${lang.label} model and reading text…`,
        progress: {
          old: missing.includes("old") ? 0 : null,
          new: missing.includes("new") ? 0 : null,
        },
      });
      provider ??= new TesseractProvider();
      const ocrProvider = provider;
      try {
        const results = await Promise.all(
          missing.map(async (side) => {
            try {
              const lines = await ocrProvider.read(images[side]!, side, {
                language: lang,
                isStale: stale,
                onProgress: (fraction) => {
                  if (!stale()) set((s) => ({ progress: { ...s.progress, [side]: fraction } }));
                },
              });
              return [side, lines] as const;
            } catch (error) {
              await ocrProvider.discard(side);
              throw new Error(`${SIDE_NAME[side]}: ${errorText(error)}`);
            }
          }),
        );
        if (stale()) return;
        const next = { ...get().ocr };
        for (const [side, lines] of results)
          if (lines) next[ocrKey(images[side]!, lang.code)] = lines;
        set({ ocr: next, phase: "ready", message: "", progress: { old: null, new: null } });
      } catch (error) {
        if (stale()) return;
        set({
          phase: "error",
          message: `Could not read the screenshots. ${errorText(error)}`,
          progress: { old: null, new: null },
        });
      }
    },

    swap() {
      const { images, errors, zoom } = get();
      if (!images.old && !images.new) {
        get().toast("Choose screenshots before swapping.", "error");
        return;
      }
      ++generation;
      revision.old++;
      revision.new++;
      set({
        images: { old: images.new, new: images.old },
        errors: { old: errors.new, new: errors.old },
        pending: { old: false, new: false },
        zoom: { old: zoom.new, new: zoom.old },
        progress: { old: null, new: null },
        selectedKey: "",
        heat: null,
        phase: "idle",
        message: "Swapped Before and After.",
      });
      if (images.old && images.new) {
        refreshHeat();
        void get().compare();
      }
    },

    reset() {
      ++generation;
      revision.old++;
      revision.new++;
      const { images } = get();
      releaseImage(images.old);
      releaseImage(images.new);
      set({ ...initialSession, message: "" });
    },

    setOptions(patch) {
      set((s) => ({ options: { ...s.options, ...patch } }));
    },

    setLanguage(code) {
      set({ language: languageByCode(code).code });
      if (get().images.old && get().images.new) void get().compare();
    },

    addRegion(region) {
      set((s) => ({ regions: [...s.regions, region] }));
      refreshHeat();
    },
    removeRegion(id) {
      set((s) => ({ regions: s.regions.filter((r) => r.id !== id) }));
      refreshHeat();
    },
    clearRegions() {
      set({ regions: [] });
      refreshHeat();
    },

    setReview(row, state) {
      const key = reviewKey(row);
      set((s) => {
        const reviews = { ...s.reviews };
        if (state) reviews[key] = state;
        else delete reviews[key];
        return { reviews };
      });
    },

    select(key, center = true) {
      set((s) => ({
        selectedKey: key,
        command: center && key ? { n: s.command.n + 1, kind: "center" } : s.command,
      }));
    },
    hover: (key) => set({ hoveredKey: key }),
    toggleStatus: (status) =>
      set((s) => ({ statusFilter: { ...s.statusFilter, [status]: !s.statusFilter[status] } })),
    setDifferencesOnly: (only) =>
      set({
        statusFilter: only
          ? DIFFERENCES_ONLY
          : { changed: true, removed: true, added: true, same: true },
      }),
    setReviewFilter: (reviewFilter) => set({ reviewFilter }),
    setSearch: (search) => set({ search }),

    setView(view) {
      set((s) => ({
        view,
        layoutChosen: true,
        active: isOverlayView(view) ? "new" : s.active,
        focus: isOverlayView(view) && s.focus === "old" ? null : s.focus,
      }));
    },
    setMix: (mix) => set({ mix }),
    setShowHeat: (showHeat) => set({ showHeat }),
    setTool: (tool) => set({ tool }),
    setZoom(side, zoom) {
      set((s) => ({
        active: side,
        zoom: s.linkedZoom ? { old: zoom, new: zoom } : { ...s.zoom, [side]: zoom },
      }));
    },
    setActive: (active) => set({ active }),
    toggleLinkedZoom() {
      set((s) => ({
        linkedZoom: !s.linkedZoom,
        zoom: s.linkedZoom ? s.zoom : { old: s.zoom[s.active], new: s.zoom[s.active] },
      }));
    },
    toggleLinkedScroll: () => set((s) => ({ linkedScroll: !s.linkedScroll })),
    setFocus: (focus) => set({ focus }),
    sendCommand: (kind, side) => set((s) => ({ command: { n: s.command.n + 1, kind, side } })),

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
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
      setTimeout(() => get().dismissToast(id), tone === "error" ? 6000 : 3500);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  };
});
