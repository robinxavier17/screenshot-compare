/// <reference lib="webworker" />
// Runs pixel-heavy work off the main thread so the page stays responsive.
import type { PixelRegion } from "@/lib/core/types";
import { readPixels } from "@/lib/image/canvas";
import { brightMask, diffPixels, maskToRgba, type FractionRect } from "@/lib/image/pixels";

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
      beforeHeight: number;
      ignore: FractionRect[];
    };

export type ImageWorkerResponse =
  | { id: number; type: "mask"; rgba: Uint8ClampedArray }
  | { id: number; type: "diff"; tint: Uint8ClampedArray; ratio: number; regions: PixelRegion[] }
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
    const { before, after, width, height, beforeHeight, ignore } = message;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("2D canvas unavailable in worker");
    const afterPixels = readPixels(ctx, after, width, height);
    const beforePixels = readPixels(ctx, before, width, height, { drawHeight: beforeHeight });
    before.close();
    after.close();
    const { tint, ratio, regions } = diffPixels(
      beforePixels,
      afterPixels,
      width,
      height,
      beforeHeight,
      ignore,
    );
    const reply: ImageWorkerResponse = { id: message.id, type: "diff", tint, ratio, regions };
    scope.postMessage(reply, [tint.buffer]);
  } catch (error) {
    scope.postMessage({
      id: message.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    } satisfies ImageWorkerResponse);
  }
};
