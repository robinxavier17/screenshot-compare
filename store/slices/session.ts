import { DEFAULT_OPTIONS } from "@/lib/core/pipeline";
import { SIDES, SIDE_NAME, isOverlayView, preferredLayout, type PerSide } from "@/lib/core/types";
import { computePixelChanges } from "@/lib/image/pixel-changes";
import { loadImage, releaseImage, type LoadedImage } from "@/lib/image/load";
import { languageByCode, type OcrProvider } from "@/lib/ocr/provider";
import { TesseractProvider } from "@/lib/ocr/tesseract";
import { pixelChangesKey } from "../derive";
import type { DataOf, Phase, SessionSlice, Slice } from "../types";
import { initialReview } from "./review";
import { initialView } from "./view";

const NO_PROGRESS: PerSide<number | null> = { before: null, after: null };

/** Data that resets with a new comparison. The OCR language is kept. */
const initialSession: Omit<DataOf<SessionSlice>, "language"> = {
  images: { before: null, after: null },
  pending: { before: false, after: false },
  errors: { before: null, after: null },
  ocr: {},
  phase: "idle" as Phase,
  message: "",
  progress: NO_PROGRESS,
  options: DEFAULT_OPTIONS,
  regions: [],
  pixelChanges: null,
  pixelFailure: null,
};

/** Cache key for OCR results: the same image read in another language is a new read. */
export const ocrKey = (image: LoadedImage, language: string) => `${image.id}:${language}`;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const perSide = <T>(sides: readonly string[], value: T) =>
  Object.fromEntries(sides.map((side) => [side, value]));

/**
 * Async work checks these before writing results. `generation` is bumped on
 * every load, swap and reset, so a slow OCR run from before is ignored;
 * `revision` does the same per side for image loads.
 */
let generation = 0;
const revision: PerSide<number> = { before: 0, after: 0 };
const invalidateAll = () => {
  ++generation;
  revision.before++;
  revision.after++;
};

let provider: OcrProvider | null = null;
let regionId = 0;
export const nextRegionId = () => `region-${++regionId}`;

export const createSessionSlice: Slice<SessionSlice> = (set, get) => {
  /** Recomputes the pixel diff in the background unless it is already current. */
  const refreshPixelChanges = () => {
    const state = get();
    const { images, regions } = state;
    const key = pixelChangesKey(state);
    if (!key || state.pixelChanges?.key === key) return;
    computePixelChanges(images.before!, images.after!, regions)
      .then((layer) => {
        if (pixelChangesKey(get()) === key)
          set({ pixelChanges: { key, layer }, pixelFailure: null });
      })
      // Text comparison works without the pixel layer, but the failure is kept
      // and shown, so the result never reads as complete (REL-01, ADR-0007).
      .catch((error: unknown) => {
        if (pixelChangesKey(get()) === key)
          set({ pixelFailure: { key, message: errorText(error) } });
      });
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
        pixelChanges: null,
        pixelFailure: null,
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
          !s.layoutChosen && !isOverlayView(s.view) && images.before && images.after
            ? preferredLayout([images.before, images.after])
            : s.view,
        zoom: s.linkedZoom ? s.zoom : { ...s.zoom, ...perSide(sides, 1) },
      }));
      // Release replaced images once React has switched to the new ones.
      if (replaced.length) setTimeout(() => replaced.forEach(releaseImage), 0);

      if (run !== generation) return;
      if (failure) set({ phase: "error", message: failure });
      else if (images.before && images.after) {
        refreshPixelChanges();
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
            return new File([await response.blob()], `example-${side}.png`, { type: "image/png" });
          }),
        );
        await get().loadFiles({ before, after });
      } catch (error) {
        set({ phase: "error", message: errorText(error) });
      }
    },

    async compare() {
      const run = ++generation;
      const stale = () => run !== generation;
      const { images, language, ocr, pending } = get();
      if (pending.before || pending.after) {
        set({ phase: "error", message: "Wait for the screenshots to finish loading." });
        return;
      }
      if (!images.before || !images.after) {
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
          before: missing.includes("before") ? 0 : null,
          after: missing.includes("after") ? 0 : null,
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
      if (!images.before && !images.after) {
        get().toast("Choose screenshots before swapping.", "error");
        return;
      }
      invalidateAll();
      set({
        images: { before: images.after, after: images.before },
        errors: { before: errors.after, after: errors.before },
        pending: { before: false, after: false },
        zoom: { before: zoom.after, after: zoom.before },
        progress: NO_PROGRESS,
        selectedKey: "",
        pixelChanges: null,
        pixelFailure: null,
        phase: "idle",
        message: "Swapped Before and After.",
      });
      if (images.before && images.after) {
        refreshPixelChanges();
        void get().compare();
      }
    },

    reset() {
      invalidateAll();
      const { images } = get();
      releaseImage(images.before);
      releaseImage(images.after);
      set({ ...initialSession, ...initialReview, ...initialView });
    },

    setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch } })),

    setLanguage(code) {
      set({ language: languageByCode(code).code });
      if (get().images.before && get().images.after) void get().compare();
    },

    addRegion(region) {
      set((s) => ({ regions: [...s.regions, region] }));
      refreshPixelChanges();
    },
    removeRegion(id) {
      set((s) => ({ regions: s.regions.filter((r) => r.id !== id) }));
      refreshPixelChanges();
    },
    clearRegions() {
      set({ regions: [] });
      refreshPixelChanges();
    },
  };
};
