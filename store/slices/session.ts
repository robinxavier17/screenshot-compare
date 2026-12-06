import { DEFAULT_OPTIONS } from "@/lib/core/pipeline";
import { SIDES, SIDE_NAME, isOverlayView, preferredLayout, type PerSide } from "@/lib/core/types";
import { computeHeat } from "@/lib/image/heat";
import { loadImage, releaseImage, type LoadedImage } from "@/lib/image/load";
import { languageByCode, type OcrProvider } from "@/lib/ocr/provider";
import { TesseractProvider } from "@/lib/ocr/tesseract";
import type { CompareStore, DataOf, Phase, SessionSlice, Slice } from "../types";
import { initialReview } from "./review";
import { initialView } from "./view";

const NO_PROGRESS: PerSide<number | null> = { old: null, new: null };

/** Data that resets with a new comparison. The OCR language is kept. */
const initialSession: Omit<DataOf<SessionSlice>, "language"> = {
  images: { old: null, new: null },
  pending: { old: false, new: false },
  errors: { old: null, new: null },
  ocr: {},
  phase: "idle" as Phase,
  message: "",
  progress: NO_PROGRESS,
  options: DEFAULT_OPTIONS,
  regions: [],
  heat: null,
};

/** Cache key for OCR results: the same image read in another language is a new read. */
export const ocrKey = (image: LoadedImage, language: string) => `${image.id}:${language}`;

/** Identifies the inputs of a pixel diff, or "" when a screenshot is missing. */
const heatKey = ({ images, regions }: CompareStore) =>
  images.old && images.new ? `${images.old.id}:${images.new.id}:${JSON.stringify(regions)}` : "";

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const perSide = <T>(sides: readonly string[], value: T) =>
  Object.fromEntries(sides.map((side) => [side, value]));

/**
 * Async work checks these before writing results. `generation` is bumped on
 * every load, swap and reset, so a slow OCR run from before is ignored;
 * `revision` does the same per side for image loads.
 */
let generation = 0;
const revision: PerSide<number> = { old: 0, new: 0 };
const invalidateAll = () => {
  ++generation;
  revision.old++;
  revision.new++;
};

let provider: OcrProvider | null = null;
let regionId = 0;
export const nextRegionId = () => `region-${++regionId}`;

export const createSessionSlice: Slice<SessionSlice> = (set, get) => {
  /** Recomputes the pixel diff in the background unless it is already current. */
  const refreshHeat = () => {
    const state = get();
    const { images, regions } = state;
    const key = heatKey(state);
    if (!key || state.heat?.key === key) return;
    computeHeat(images.old!, images.new!, regions)
      .then((layer) => {
        if (heatKey(get()) === key) set({ heat: { key, layer } });
      })
      // The pixel layer is optional; text comparison works without it.
      .catch(() => undefined);
  };

  /** Loads the given files; failures are reported per side. */
  const readFiles = (
    sides: readonly (keyof PerSide<unknown>)[],
    files: Parameters<SessionSlice["loadFiles"]>[0],
  ) =>
    Promise.all(
      sides.map(async (side) => {
        try {
          const file = files[side];
          if (!file) throw new Error("Choose an image file.");
          return { side, image: await loadImage(file), error: null };
        } catch (error) {
          const message = `Could not load the ${SIDE_NAME[side]} screenshot: ${errorText(error)}`;
          return { side, image: null, error: message };
        }
      }),
    );

  return {
    ...initialSession,
    language: "eng",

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
        pending: { ...s.pending, ...perSide(sides, true) },
        errors: { ...s.errors, ...perSide(sides, null) },
        progress: NO_PROGRESS,
        selectedKey: "",
        heat: null,
      }));

      const loaded = await readFiles(sides, files);
      const images = { ...get().images };
      const errors = { ...get().errors };
      const pending = { ...get().pending };
      const replaced: LoadedImage[] = [];
      let failure: string | null = null;
      for (const { side, image, error } of loaded) {
        // A newer load for this side has started: drop this result.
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
        if (images[side]) replaced.push(images[side]);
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
        zoom: s.linkedZoom ? s.zoom : { ...s.zoom, ...perSide(sides, 1) },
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
          SIDES.map(async (side) => {
            const response = await fetch(`${base}/samples/${side}.png`);
            if (!response.ok) throw new Error("The example screenshots are unavailable.");
            const name = `example-${side === "old" ? "before" : "after"}.png`;
            return new File([await response.blob()], name, { type: "image/png" });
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
      // OCR is cached per image and language: only read what is missing.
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
              // A failed worker may be in a bad state; start a fresh one next time.
              await ocrProvider.discard(side);
              throw new Error(`${SIDE_NAME[side]}: ${errorText(error)}`);
            }
          }),
        );
        if (stale()) return;
        const next = { ...get().ocr };
        for (const [side, lines] of results)
          if (lines) next[ocrKey(images[side]!, lang.code)] = lines;
        set({ ocr: next, phase: "ready", message: "", progress: NO_PROGRESS });
      } catch (error) {
        if (stale()) return;
        set({
          phase: "error",
          message: `Could not read the screenshots. ${errorText(error)}`,
          progress: NO_PROGRESS,
        });
      }
    },

    swap() {
      const { images, errors, zoom } = get();
      if (!images.old && !images.new) {
        get().toast("Choose screenshots before swapping.", "error");
        return;
      }
      invalidateAll();
      set({
        images: { old: images.new, new: images.old },
        errors: { old: errors.new, new: errors.old },
        pending: { old: false, new: false },
        zoom: { old: zoom.new, new: zoom.old },
        progress: NO_PROGRESS,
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
      invalidateAll();
      const { images } = get();
      releaseImage(images.old);
      releaseImage(images.new);
      set({ ...initialSession, ...initialReview, ...initialView });
    },

    setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch } })),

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
  };
};
