"use client";

import type { ChangeGrid } from "../core/grid";
import type { Region } from "../core/types";
import { readPixels } from "./canvas";
import type { LoadedImage } from "./load";
import { comparePixels, layerGeometry, type FractionRect } from "./pixels";
import { imageWorker } from "./worker-client";

export interface PixelChangeLayer {
  width: number;
  height: number;
  /** RGBA tint: magenta where pixels differ, transparent elsewhere. */
  tint: Uint8ClampedArray;
  /** Share of compared pixels that changed. */
  ratio: number;
  /** Changed pixels per 8 px cell, in layer coordinates (REL-02, REL-03, REL-06). */
  grid: ChangeGrid;
  /** Vertical offset (After − Before, layer px) the diff was aligned by (REL-06). */
  offset: number;
  /** Layer px at the bottom of a taller Before that were not compared (REL-06); 0 when none. */
  croppedBefore: number;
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
  const { width, height, afterDrawHeight, beforeDrawHeight, croppedBefore } = layerGeometry(
    before,
    after,
  );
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
    {
      type: "diff",
      before: b,
      after: a,
      width,
      height,
      afterHeight: afterDrawHeight,
      beforeHeight: beforeDrawHeight,
      step: width / after.width,
      ignore: rects,
    },
    [b, a],
  );
  if (reply?.type === "diff") {
    const { tint, ratio, grid, offset } = reply;
    return { width, height, tint, ratio, grid, offset, croppedBefore };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const afterPixels = readPixels(ctx, a, width, height, { drawHeight: afterDrawHeight });
  const beforePixels = readPixels(ctx, b, width, height, { drawHeight: beforeDrawHeight });
  return {
    width,
    height,
    ...comparePixels(
      beforePixels,
      afterPixels,
      width,
      height,
      beforeDrawHeight,
      rects,
      width / after.width,
      (offset) => readPixels(ctx, b, width, height, { drawHeight: beforeDrawHeight, top: offset }),
    ),
    croppedBefore,
  };
}
