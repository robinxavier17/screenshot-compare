import type { Box } from "../core/types";

/** A 2D context on the page or in a worker. */
export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Draws `source` onto a white `width × height` area and returns its RGBA
 * pixels. `crop` draws only that part of the source, stretched to fill the
 * area; `drawHeight` draws the whole source at that height (shorter images
 * leave white below), `top` px down from the top (REL-06 alignment; may be
 * fractional or negative). Shared by the image worker, its main-thread fallback
 * and the pixel probe, so all compare pixels the same way.
 */
export function readPixels(
  ctx: Context2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  { crop, drawHeight = height, top = 0 }: { crop?: Box; drawHeight?: number; top?: number } = {},
): Uint8ClampedArray {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  if (crop) {
    const cropWidth = Math.max(1, crop.x1 - crop.x0);
    const cropHeight = Math.max(1, crop.y1 - crop.y0);
    ctx.drawImage(source, crop.x0, crop.y0, cropWidth, cropHeight, 0, 0, width, height);
  } else {
    ctx.drawImage(source, 0, top, width, drawHeight);
  }
  return ctx.getImageData(0, 0, width, height).data;
}
