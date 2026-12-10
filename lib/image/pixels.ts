/**
 * Pure pixel routines. They take RGBA arrays so they run the same in a Web
 * Worker, in the browser and in unit tests.
 */
import type { PixelRegion } from "../core/types";

/** Half-width of the window used for the local mean brightness, at 1× scale. */
const LOCAL_MEAN_RADIUS = 15;
/** Levels above the local mean a pixel must be to count as light text. */
const BRIGHTNESS_MARGIN = 30;
/** Taller connected regions are icons or shapes, not text (at 1× scale). */
const MAX_TEXT_HEIGHT = 34;
/** Mask values: background, light pixel not yet visited, kept text pixel. */
const BACKGROUND = 0;
const CANDIDATE = 1;
const TEXT = 2;

/**
 * Finds light text on dark backgrounds (buttons, banners) that Tesseract
 * misses: pixels at least BRIGHTNESS_MARGIN levels brighter than their local
 * mean are candidates, and connected regions taller than a text line are
 * dropped. Returns BACKGROUND (0) or TEXT (2) per pixel.
 */
export function brightMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number,
): Uint8Array {
  const count = width * height;
  const luminance = new Uint8Array(count);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const offset = index * 4;
      // ITU-R BT.601 luma weights.
      luminance[index] = Math.round(
        0.299 * rgba[offset] + 0.587 * rgba[offset + 1] + 0.114 * rgba[offset + 2],
      );
      sum += luminance[index];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + sum;
    }
  }
  const mask = new Uint8Array(count);
  const radius = LOCAL_MEAN_RADIUS * scale;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      if (luminance[y * width + x] > mean + BRIGHTNESS_MARGIN) mask[y * width + x] = CANDIDATE;
    }
  }
  const queue = new Int32Array(count);
  // Flood-fill each candidate region and drop it if it is too tall to be text.
  for (let start = 0; start < count; start++) {
    if (mask[start] !== CANDIDATE) continue;
    let head = 0;
    let tail = 0;
    let minY = height;
    let maxY = 0;
    queue[tail++] = start;
    mask[start] = TEXT;
    while (head < tail) {
      const pixel = queue[head++];
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const visit = (neighbour: number) => {
        if (mask[neighbour] !== CANDIDATE) return;
        mask[neighbour] = TEXT;
        queue[tail++] = neighbour;
      };
      if (x > 0) visit(pixel - 1);
      if (x + 1 < width) visit(pixel + 1);
      if (y > 0) visit(pixel - width);
      if (y + 1 < height) visit(pixel + width);
    }
    if (maxY - minY + 1 > MAX_TEXT_HEIGHT * scale)
      for (let i = 0; i < tail; i++) mask[queue[i]] = BACKGROUND;
  }
  return mask;
}

/** Writes a mask into RGBA as black text on white, ready for OCR. */
export function maskToRgba(mask: Uint8Array, rgba: Uint8ClampedArray): void {
  for (let i = 0; i < mask.length; i++) {
    const value = mask[i] ? 0 : 255;
    const offset = i * 4;
    rgba[offset] = rgba[offset + 1] = rgba[offset + 2] = value;
    rgba[offset + 3] = 255;
  }
}

/** Largest per-channel difference that still counts as "unchanged". */
const PIXEL_TOLERANCE = 40;
/** Stricter "clearly different" level used when verifying OCR text boxes. */
const CLEAR_DIFFERENCE = 60;
/** Changed pixels are painted magenta (the --pixel-change colour), semi-transparent. */
const TINT = [255, 45, 120, 150] as const;

/** Largest difference across the red, green and blue channels at `offset`. */
function channelDifference(a: Uint8ClampedArray, b: Uint8ClampedArray, offset: number): number {
  return Math.max(
    Math.abs(a[offset] - b[offset]),
    Math.abs(a[offset + 1] - b[offset + 1]),
    Math.abs(a[offset + 2] - b[offset + 2]),
  );
}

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
): { tint: Uint8ClampedArray; ratio: number; regions: PixelRegion[] } {
  const tint = new Uint8ClampedArray(width * height * 4);
  const skip = new Uint8Array(width * height);
  for (const rect of ignore) {
    const x0 = Math.max(0, Math.floor(rect.x * width));
    const x1 = Math.min(width, Math.ceil((rect.x + rect.width) * width));
    const y0 = Math.max(0, Math.floor(rect.y * height));
    const y1 = Math.min(height, Math.ceil((rect.y + rect.height) * height));
    for (let y = y0; y < y1; y++) skip.fill(1, y * width + x0, y * width + x1);
  }
  const limit = Math.min(height, beforeRows) * width;
  const changedMask = new Uint8Array(width * height);
  let changed = 0;
  let compared = 0;
  for (let pixel = 0, offset = 0; pixel < width * height; pixel++, offset += 4) {
    if (skip[pixel]) continue;
    compared++;
    const differs = pixel >= limit || channelDifference(after, before, offset) > tolerance;
    if (!differs) continue;
    changed++;
    changedMask[pixel] = 1;
    tint.set(TINT, offset);
  }
  return {
    tint,
    ratio: compared ? changed / compared : 0,
    regions: changedRegions(changedMask, width, height),
  };
}

/** Changes closer than this many pixels belong to one region (glyphs of one word or label). */
const REGION_CELL = 8;
/** Regions with fewer changed pixels are antialiasing specks, not changes. */
const MIN_REGION_PIXELS = 4;

/**
 * Connected areas of changed pixels (REL-02, REL-03). The mask is binned
 * into REGION_CELL-sized cells; cells that touch (8-neighbourhood) form one
 * region, so nearby glyphs merge. Boxes are tight to the changed pixels
 * (end-exclusive), sorted top to bottom, then left to right.
 */
export function changedRegions(
  changed: Uint8Array,
  width: number,
  height: number,
  cell = REGION_CELL,
  minPixels = MIN_REGION_PIXELS,
): PixelRegion[] {
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  // Per cell: changed-pixel count and tight bounds.
  const count = new Uint32Array(columns * rows);
  const bounds = new Int32Array(columns * rows * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!changed[y * width + x]) continue;
      const c = Math.floor(y / cell) * columns + Math.floor(x / cell);
      if (!count[c]++) bounds.set([x, y, x + 1, y + 1], c * 4);
      else {
        bounds[c * 4] = Math.min(bounds[c * 4], x);
        bounds[c * 4 + 1] = Math.min(bounds[c * 4 + 1], y);
        bounds[c * 4 + 2] = Math.max(bounds[c * 4 + 2], x + 1);
        bounds[c * 4 + 3] = Math.max(bounds[c * 4 + 3], y + 1);
      }
    }

  const regions: PixelRegion[] = [];
  const visited = new Uint8Array(columns * rows);
  const queue = new Int32Array(columns * rows);
  for (let start = 0; start < count.length; start++) {
    if (!count[start] || visited[start]) continue;
    const region: PixelRegion = { x0: width, y0: height, x1: 0, y1: 0, pixels: 0 };
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    while (head < tail) {
      const c = queue[head++];
      region.pixels += count[c];
      region.x0 = Math.min(region.x0, bounds[c * 4]);
      region.y0 = Math.min(region.y0, bounds[c * 4 + 1]);
      region.x1 = Math.max(region.x1, bounds[c * 4 + 2]);
      region.y1 = Math.max(region.y1, bounds[c * 4 + 3]);
      const cx = c % columns;
      const cy = Math.floor(c / columns);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) continue;
          const neighbour = ny * columns + nx;
          if (!count[neighbour] || visited[neighbour]) continue;
          visited[neighbour] = 1;
          queue[tail++] = neighbour;
        }
    }
    if (region.pixels >= minPixels) regions.push(region);
  }
  return regions.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

/** Share of pixels that clearly differ (any channel off by more than CLEAR_DIFFERENCE). */
export function regionDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length || !a.length) return 1;
  let different = 0;
  for (let offset = 0; offset < a.length; offset += 4)
    if (channelDifference(a, b, offset) > CLEAR_DIFFERENCE) different++;
  return different / (a.length / 4);
}
