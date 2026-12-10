import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OcrLine } from "@/lib/core/types";

// The session slice talks to the image loader, the OCR engine and the pixel
// worker. Those are browser-only, so they are replaced with controllable fakes.
const read = vi.fn<(image: { id: string }) => Promise<OcrLine[]>>();
const discard = vi.fn(async () => undefined);
let imageCount = 0;

vi.mock("@/lib/image/load", () => ({
  loadImage: vi.fn(async (file: File) => {
    if (file.type !== "image/png") throw new Error("Not an image.");
    return {
      id: `img-${++imageCount}`,
      name: file.name,
      url: "blob:x",
      width: 800,
      height: 600,
      bitmap: {},
    };
  }),
  releaseImage: vi.fn(),
}));
vi.mock("@/lib/ocr/tesseract", () => ({
  TesseractProvider: class {
    read = read;
    discard = discard;
  },
}));
vi.mock("@/lib/image/pixel-changes", () => ({
  computePixelChanges: vi.fn(async () => ({
    ratio: 0.02,
    width: 1,
    height: 1,
    tint: new Uint8ClampedArray(4),
    grid: {
      cell: 8,
      columns: 1,
      rows: 1,
      width: 1,
      height: 1,
      counts: new Uint32Array(1),
      bounds: new Int32Array(4),
    },
    offset: 0,
    croppedBefore: 0,
  })),
}));

const { useCompareStore, ocrKey } = await import("@/store/compare");
const { computePixelChanges } = await import("@/lib/image/pixel-changes");
const { pixelChangesKey } = await import("@/store/derive");
const pixelLayer = vi.mocked(computePixelChanges);
const store = useCompareStore.getState;
const png = (name: string) => new File(["x"], name, { type: "image/png" });
const line = (text: string): OcrLine => [{ text, confidence: 95, x0: 0, y0: 0, x1: 10, y1: 10 }];

describe("session slice", () => {
  beforeEach(() => {
    store().reset();
    read.mockReset();
    read.mockImplementation(async (image) => [line(`text of ${image.id}`)]);
  });
  afterEach(() => vi.useRealTimers());

  it("loads both screenshots, reads their text and becomes ready", async () => {
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    const { images, phase, ocr, language } = store();
    expect(phase).toBe("ready");
    expect(images.before?.name).toBe("a.png");
    expect(ocr[ocrKey(images.after!, language)]).toEqual([line(`text of ${images.after!.id}`)]);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("waits for the second screenshot before comparing", async () => {
    await store().loadFiles({ before: png("a.png") });
    expect(store()).toMatchObject({
      phase: "idle",
      message: "Choose the other screenshot to start comparing.",
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("reports a file that cannot be loaded on its side", async () => {
    await store().loadFiles({
      before: png("a.png"),
      after: new File(["x"], "notes.txt", { type: "text/plain" }),
    });
    expect(store().phase).toBe("error");
    expect(store().errors.after).toMatch(/Could not load the After screenshot: Not an image/);
    expect(store().pending).toEqual({ before: false, after: false });
  });

  it("re-uses cached OCR: comparing again reads nothing", async () => {
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await store().compare();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("an OCR failure is reported and the worker is discarded", async () => {
    read.mockRejectedValueOnce(new Error("worker crashed"));
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    expect(store().phase).toBe("error");
    expect(store().message).toMatch(/Could not read the screenshots\. .*worker crashed/);
    expect(discard).toHaveBeenCalled();
  });

  it("ignores results from an OCR run that was superseded", async () => {
    let finishSlowRun!: () => void;
    read.mockImplementationOnce(
      (image) =>
        new Promise((resolve) => (finishSlowRun = () => resolve([line(`stale ${image.id}`)]))),
    );
    const first = store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await vi.waitFor(() => expect(store().phase).toBe("reading"));
    store().reset();
    finishSlowRun();
    await first;
    expect(store()).toMatchObject({
      phase: "idle",
      ocr: {},
      images: { before: null, after: null },
    });
  });

  it("computes the pixel layer once both screenshots are in", async () => {
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await vi.waitFor(() => expect(store().pixelChanges?.layer.ratio).toBe(0.02));
  });

  // REL-01, AC 2: a pixel-layer failure is kept, not swallowed.
  it("records a pixel-layer failure with its message for the inputs that failed", async () => {
    pixelLayer.mockRejectedValueOnce(new Error("canvas unavailable"));
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await vi.waitFor(() => expect(store().pixelFailure).not.toBeNull());
    expect(store().pixelFailure).toEqual({
      key: pixelChangesKey(store()),
      message: "canvas unavailable",
    });
    expect(store().pixelChanges).toBeNull();
    // Text comparison is unaffected.
    expect(store().phase).toBe("ready");
  });

  it("retries with new inputs, and success clears the failure", async () => {
    pixelLayer.mockRejectedValueOnce(new Error("canvas unavailable"));
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await vi.waitFor(() => expect(store().pixelFailure).not.toBeNull());
    store().addRegion({ id: "r1", x: 0, y: 0, width: 0.1, height: 0.1 });
    await vi.waitFor(() => expect(store().pixelChanges?.layer.ratio).toBe(0.02));
    expect(store().pixelFailure).toBeNull();
  });

  it("ignores a failure that arrives after the inputs changed", async () => {
    let fail!: (error: Error) => void;
    pixelLayer.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    store().addRegion({ id: "r1", x: 0, y: 0, width: 0.1, height: 0.1 });
    await vi.waitFor(() => expect(store().pixelChanges).not.toBeNull());
    fail(new Error("late"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store().pixelFailure).toBeNull();
  });

  it("clears a recorded failure on reset", async () => {
    pixelLayer.mockRejectedValueOnce(new Error("canvas unavailable"));
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    await vi.waitFor(() => expect(store().pixelFailure).not.toBeNull());
    store().reset();
    expect(store().pixelFailure).toBeNull();
  });

  it("swap exchanges sides, zoom and keeps the OCR cache", async () => {
    await store().loadFiles({ before: png("a.png"), after: png("b.png") });
    store().setZoom("before", 2);
    store().swap();
    expect(store().images.before?.name).toBe("b.png");
    expect(store().zoom).toEqual({ before: 1, after: 2 });
    await vi.waitFor(() => expect(store().phase).toBe("ready"));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("swap with nothing loaded explains why", () => {
    store().swap();
    expect(store().toasts.at(-1)).toMatchObject({
      text: "Choose screenshots before swapping.",
      tone: "error",
    });
  });

  it("compare while a screenshot is still loading is refused", async () => {
    useCompareStore.setState({ pending: { before: true, after: false } });
    await store().compare();
    expect(store().message).toBe("Wait for the screenshots to finish loading.");
  });

  it("options merge rather than replace", () => {
    store().setOptions({ threshold: 90 });
    store().setOptions({ ignoreCase: false });
    expect(store().options).toMatchObject({ threshold: 90, ignoreCase: false });
  });
});

describe("ui slice", () => {
  it("keeps at most three toasts and dismisses them after a delay", () => {
    vi.useFakeTimers();
    for (const text of ["a", "b", "c", "d"]) store().toast(text);
    expect(store().toasts.map((t) => t.text)).toEqual(["b", "c", "d"]);
    store().toast("bad", "error");
    vi.advanceTimersByTime(3500);
    expect(store().toasts.map((t) => t.text)).toEqual(["bad"]);
    vi.advanceTimersByTime(2500);
    expect(store().toasts).toEqual([]);
  });

  it("applies the theme to the document and remembers it", () => {
    const root = { dataset: {} as Record<string, string> };
    vi.stubGlobal("document", { documentElement: root });
    const saved: Record<string, string> = {};
    vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => (saved[k] = v) });
    store().setTheme("dark");
    expect(root.dataset.theme).toBe("dark");
    store().setTheme("system");
    expect(root.dataset.theme).toBeUndefined();
    expect(saved.theme).toBe("system");
    vi.unstubAllGlobals();
  });
});
