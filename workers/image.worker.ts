/// <reference lib="webworker" />
// Runs pixel-heavy work off the main thread so the page stays responsive.
import type { ChangeGrid } from "@/lib/core/grid";
import { readPixels } from "@/lib/image/canvas";
import { brightMask, comparePixels, maskToRgba, type FractionRect } from "@/lib/image/pixels";

export type ImageWorkerRequest =
  | {
      id: number;
      type: "mask";
      rgba: Uint8ClampedArray;
      width: number;
      height: number;
      scale: number;
    }
  | {
      id: number;
      type: "diff";
      before: ImageBitmap;
      after: ImageBitmap;
      width: number;
      height: number;
      /** Exact drawn heights at the layer width (REL-06). */
      afterHeight: number;
      beforeHeight: number;
      /** Layer px per After px: alignment tries whole After pixels (REL-06). */
      step: number;
      ignore: FractionRect[];
    };

export type ImageWorkerResponse =
  | { id: number; type: "mask"; rgba: Uint8ClampedArray }
  | {
      id: number;
      type: "diff";
      tint: Uint8ClampedArray;
      ratio: number;
      grid: ChangeGrid;
      offset: number;
    }
  | { id: number; type: "error"; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<ImageWorkerRequest>) => {
  const message = event.data;
  try {
    if (message.type === "mask") {
      const { rgba, width, height, scale } = message;
      maskToRgba(brightMask(rgba, width, height, scale), rgba);
      const reply: ImageWorkerResponse = { id: message.id, type: "mask", rgba };
      scope.postMessage(reply, [rgba.buffer]);
      return;
    }
    const { before, after, width, height, afterHeight, beforeHeight, step, ignore } = message;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("2D canvas unavailable in worker");
    let compared: ReturnType<typeof comparePixels>;
    try {
      const afterPixels = readPixels(ctx, after, width, height, { drawHeight: afterHeight });
      const beforePixels = readPixels(ctx, before, width, height, { drawHeight: beforeHeight });
      compared = comparePixels(
        beforePixels,
        afterPixels,
        width,
        height,
        beforeHeight,
        ignore,
        step,
        (offset) =>
          readPixels(ctx, before, width, height, { drawHeight: beforeHeight, top: offset }),
      );
    } finally {
      // Closed only now: the alignment check may redraw Before.
      before.close();
      after.close();
    }
    const { tint, ratio, grid, offset } = compared;
    const reply: ImageWorkerResponse = { id: message.id, type: "diff", tint, ratio, grid, offset };
    scope.postMessage(reply, [tint.buffer, grid.counts.buffer, grid.bounds.buffer]);
  } catch (error) {
    scope.postMessage({
      id: message.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    } satisfies ImageWorkerResponse);
  }
};
