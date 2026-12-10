"use client";

import type { PixelRegion, Region } from "../core/types";
import { readPixels } from "./canvas";
import type { LoadedImage } from "./load";
import { diffPixels, type FractionRect } from "./pixels";
import { imageWorker } from "./worker-client";

/** The pixel diff runs at most this wide and this tall; plenty for a tint layer. */
const MAX_LAYER_WIDTH = 1200;
const MAX_LAYER_HEIGHT = 8000;

export interface PixelChangeLayer {
  width: number;
  height: number;
  /** RGBA tint: magenta where pixels differ, transparent elsewhere. */
  tint: Uint8ClampedArray;
  /** Share of compared pixels that changed. */
  ratio: number;
  /** Connected areas of changed pixels, in layer coordinates (REL-02, REL-03). */
  regions: PixelRegion[];
}

/**
 * Tints every pixel that differs, outside ignore regions. Before is scaled
 * to After's width so same-layout screenshots line up. Runs in the image
 * worker, or on the main thread where workers are unavailable.
 */
export async function computePixelChanges(
  before: LoadedImage,
  after: LoadedImage,
  ignore: readonly Region[],
): Promise<PixelChangeLayer> {
  let scale = Math.min(1, MAX_LAYER_WIDTH / after.width);
  if (after.height * scale > MAX_LAYER_HEIGHT) scale = MAX_LAYER_HEIGHT / after.height;
  const width = Math.max(1, Math.round(after.width * scale));
  const height = Math.max(1, Math.round(after.height * scale));
  const beforeHeight = Math.round((before.height * width) / before.width);
  const rects: FractionRect[] = ignore.map(({ x, y, width: w, height: h }) => ({
    x,
    y,
    width: w,
    height: h,
  }));

  // The worker takes ownership of the bitmaps it is sent, so send copies.
  const [b, a] = await Promise.all([
    createImageBitmap(before.bitmap),
    createImageBitmap(after.bitmap),
  ]);
  const reply = await imageWorker.request(
    { type: "diff", before: b, after: a, width, height, beforeHeight, ignore: rects },
    [b, a],
  );
  if (reply?.type === "diff")
    return { width, height, tint: reply.tint, ratio: reply.ratio, regions: reply.regions };

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const afterPixels = readPixels(ctx, a, width, height);
  const beforePixels = readPixels(ctx, b, width, height, { drawHeight: beforeHeight });
  return {
    width,
    height,
    ...diffPixels(beforePixels, afterPixels, width, height, beforeHeight, rects),
  };
}
