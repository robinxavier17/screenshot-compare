/**
 * Pure pixel routines. They take RGBA arrays so they run the same in a Web
 * Worker, in the browser and in unit tests.
 */

/**
 * Finds light text on dark backgrounds (buttons, banners) that Tesseract
 * misses: pixels at least 30 levels brighter than their local mean become
 * black-on-white. Connected regions taller than a text line are dropped.
 * Returns 0 = background, 2 = kept text pixel.
 */
export function brightMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number,
): Uint8Array {
  const count = width * height;
  const lum = new Uint8Array(count);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const k = i * 4;
      lum[i] = Math.round(0.299 * rgba[k] + 0.587 * rgba[k + 1] + 0.114 * rgba[k + 2]);
      sum += lum[i];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + sum;
    }
  }
  const mask = new Uint8Array(count);
  const r = 15 * scale;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0];
      if (lum[y * width + x] > sum / ((x1 - x0) * (y1 - y0)) + 30) mask[y * width + x] = 1;
    }
  }
  const queue = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    if (mask[i] !== 1) continue;
    let head = 0;
    let tail = 0;
    let minY = height;
    let maxY = 0;
    queue[tail++] = i;
    mask[i] = 2;
    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = Math.floor(p / width);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const visit = (q: number) => {
        if (mask[q] !== 1) return;
        mask[q] = 2;
        queue[tail++] = q;
      };
      if (x > 0) visit(p - 1);
      if (x + 1 < width) visit(p + 1);
      if (y > 0) visit(p - width);
      if (y + 1 < height) visit(p + width);
    }
    if (maxY - minY + 1 > 34 * scale) for (let k = 0; k < tail; k++) mask[queue[k]] = 0;
  }
  return mask;
}

/** Writes a mask into RGBA as black text on white, ready for OCR. */
export function maskToRgba(mask: Uint8Array, rgba: Uint8ClampedArray): void {
  for (let i = 0; i < mask.length; i++) {
    const value = mask[i] ? 0 : 255;
    const o = i * 4;
    rgba[o] = rgba[o + 1] = rgba[o + 2] = value;
    rgba[o + 3] = 255;
  }
}

/** Largest per-channel difference that still counts as "unchanged". */
export const PIXEL_TOLERANCE = 40;

/** A rectangle in fractions of the image (0–1), as stored for ignore regions. */
export interface FractionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Compares two equally sized RGBA images. Rows at or beyond `beforeRows`
 * have no Before pixels and always count as changed. Pixels inside an
 * `ignore` rectangle are skipped and left out of the ratio. Returns a tint
 * layer (magenta where pixels differ, transparent elsewhere) and the share
 * of compared pixels that changed.
 */
export function diffPixels(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows = height,
  ignore: readonly FractionRect[] = [],
  tolerance = PIXEL_TOLERANCE,
): { tint: Uint8ClampedArray; ratio: number } {
  const tint = new Uint8ClampedArray(width * height * 4);
  const skip = new Uint8Array(width * height);
  for (const r of ignore) {
    const x0 = Math.max(0, Math.floor(r.x * width));
    const x1 = Math.min(width, Math.ceil((r.x + r.width) * width));
    const y0 = Math.max(0, Math.floor(r.y * height));
    const y1 = Math.min(height, Math.ceil((r.y + r.height) * height));
    for (let y = y0; y < y1; y++) skip.fill(1, y * width + x0, y * width + x1);
  }
  const limit = Math.min(height, beforeRows) * width;
  let changed = 0;
  let compared = 0;
  for (let p = 0, i = 0; p < width * height; p++, i += 4) {
    if (skip[p]) continue;
    compared++;
    const differs =
      p >= limit ||
      Math.max(
        Math.abs(after[i] - before[i]),
        Math.abs(after[i + 1] - before[i + 1]),
        Math.abs(after[i + 2] - before[i + 2]),
      ) > tolerance;
    if (!differs) continue;
    changed++;
    tint[i] = 255;
    tint[i + 1] = 45;
    tint[i + 2] = 120;
    tint[i + 3] = 150;
  }
  return { tint, ratio: compared ? changed / compared : 0 };
}

/** Share of pixels that clearly differ (any channel off by more than 60). */
export function regionDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length || !a.length) return 1;
  let different = 0;
  for (let i = 0; i < a.length; i += 4)
    if (
      Math.max(
        Math.abs(a[i] - b[i]),
        Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]),
      ) > 60
    )
      different++;
  return different / (a.length / 4);
}
