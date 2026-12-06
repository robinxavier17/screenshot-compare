/// <reference lib="webworker" />
// Runs pixel-heavy work off the main thread so the page stays responsive.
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
  | { id: number; type: "diff"; tint: Uint8ClampedArray; ratio: number }
  | { id: number; type: "error"; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

function readPixels(
  ctx: OffscreenCanvasRenderingContext2D,
  bitmap: ImageBitmap,
  width: number,
  height: number,
  drawHeight: number,
) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, drawHeight);
  return ctx.getImageData(0, 0, width, height).data;
}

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
    const afterPixels = readPixels(ctx, after, width, height, height);
    const beforePixels = readPixels(ctx, before, width, height, beforeHeight);
    before.close();
    after.close();
    const { tint, ratio } = diffPixels(
      beforePixels,
      afterPixels,
      width,
      height,
      beforeHeight,
      ignore,
    );
    const reply: ImageWorkerResponse = { id: message.id, type: "diff", tint, ratio };
    scope.postMessage(reply, [tint.buffer]);
  } catch (error) {
    scope.postMessage({
      id: message.id,
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    } satisfies ImageWorkerResponse);
  }
};
