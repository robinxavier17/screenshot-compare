/**
 * Pure pixel routines. They take RGBA arrays so they run the same in a Web
 * Worker, in the browser and in unit tests.
 */
import { buildGrid, type ChangeGrid } from "../core/grid";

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

/** Largest pixel layer, so tall pages stay fast and within canvas limits. */
const MAX_LAYER_WIDTH = 1200;
const MAX_LAYER_HEIGHT = 8000;

export interface LayerGeometry {
  /** Layer size in px: After scaled to fit the limits. */
  width: number;
  height: number;
  /** Each screenshot's height when drawn at the layer width: exact, not rounded (REL-06, M1). */
  afterDrawHeight: number;
  beforeDrawHeight: number;
  /** Layer px of Before below the layer that are not compared (REL-06, H2); 0 when none. */
  croppedBefore: number;
}

/**
 * Where both screenshots land on the pixel layer. After sets the size; Before
 * is scaled to the same width by its own exact factor. A Before more than
 * 1 layer px taller than the layer is reported as cropped.
 */
export function layerGeometry(
  before: { width: number; height: number },
  after: { width: number; height: number },
): LayerGeometry {
  let scale = Math.min(1, MAX_LAYER_WIDTH / after.width);
  if (after.height * scale > MAX_LAYER_HEIGHT) scale = MAX_LAYER_HEIGHT / after.height;
  const width = Math.max(1, Math.round(after.width * scale));
  const height = Math.max(1, Math.round(after.height * scale));
  const afterDrawHeight = (after.height * width) / after.width;
  const beforeDrawHeight = (before.height * width) / before.width;
  const extra = beforeDrawHeight - height;
  return { width, height, afterDrawHeight, beforeDrawHeight, croppedBefore: extra > 1 ? extra : 0 };
}

/** Largest vertical offset tried between Before and After, in After px (REL-06, H1). */
const MAX_ALIGNMENT = 3;
/** Columns sampled when choosing the offset; every row is used. */
const ALIGNMENT_COLUMN_STEP = 32;

/** Ignore rectangles as a per-pixel skip mask. */
function skipMask(ignore: readonly FractionRect[], width: number, height: number): Uint8Array {
  const skip = new Uint8Array(width * height);
  for (const rect of ignore) {
    const x0 = Math.max(0, Math.floor(rect.x * width));
    const x1 = Math.min(width, Math.ceil((rect.x + rect.width) * width));
    const y0 = Math.max(0, Math.floor(rect.y * height));
    const y1 = Math.min(height, Math.ceil((rect.y + rect.height) * height));
    for (let y = y0; y < y1; y++) skip.fill(1, y * width + x0, y * width + x1);
  }
  return skip;
}

/** Largest channel difference between pixel `ai` of `a` and pixel `bi` of `b`. */
function differenceAt(a: Uint8ClampedArray, ai: number, b: Uint8ClampedArray, bi: number) {
  return Math.max(
    Math.abs(a[ai] - b[bi]),
    Math.abs(a[ai + 1] - b[bi + 1]),
    Math.abs(a[ai + 2] - b[bi + 2]),
  );
}

/**
 * Compares After row `y` with Before row `y - offset`. Returns null when that
 * Before row is outside the layer (an edge row with no counterpart, skipped),
 * true when Before has no pixels there (After is taller), false otherwise.
 */
function rowState(y: number, offset: number, height: number, beforeRows: number) {
  const source = y - offset;
  if (source < 0 || source > height - 1) return null;
  return source >= beforeRows;
}

/** Where After row `y` reads Before: start offsets of the two Before rows and the blend. */
interface RowSource {
  row0: number;
  row1: number;
  fraction: number;
}

function rowSource(
  y: number,
  offset: number,
  width: number,
  height: number,
  drawnAtOffset: boolean,
): RowSource {
  // Before already drawn at the offset: same row, no interpolation needed.
  const source = drawnAtOffset ? y : y - offset;
  const row = Math.floor(source);
  return {
    row0: row * width * 4,
    row1: Math.min(row + 1, height - 1) * width * 4,
    fraction: source - row,
  };
}

/**
 * Largest channel difference between After pixel `x` of row starting at
 * `afterRow` and Before read through `from`, interpolating between the two
 * nearest Before rows when the offset is fractional (a capture offset on a
 * downscaled layer).
 */
function shiftedDifference(
  after: Uint8ClampedArray,
  before: Uint8ClampedArray,
  afterRow: number,
  from: RowSource,
  x: number,
): number {
  const a = afterRow + x * 4;
  const b0 = from.row0 + x * 4;
  if (!from.fraction) return differenceAt(after, a, before, b0);
  const b1 = from.row1 + x * 4;
  const keep = 1 - from.fraction;
  let largest = 0;
  for (let channel = 0; channel < 3; channel++) {
    const value = before[b0 + channel] * keep + before[b1 + channel] * from.fraction;
    largest = Math.max(largest, Math.abs(after[a + channel] - value));
  }
  return largest;
}

/**
 * Calls `visit` for every After row that has a Before counterpart at
 * `offset`, with whether Before is missing there, where Before is read, and
 * the start of the After row. Stops when `visit` returns false.
 */
function forEachComparedRow(
  width: number,
  height: number,
  beforeRows: number,
  offset: number,
  drawnAtOffset: boolean,
  visit: (y: number, missing: boolean, from: RowSource, afterRow: number) => boolean,
): void {
  for (let y = 0; y < height; y++) {
    const missing = rowState(y, offset, height, beforeRows);
    if (missing === null) continue;
    if (!visit(y, missing, rowSource(y, offset, width, height, drawnAtOffset), y * width * 4))
      return;
  }
}

function changedCount(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows: number,
  skip: Uint8Array,
  offset: number,
  tolerance: number,
  drawnAtOffset = false,
  limit = Infinity,
): number {
  let changed = 0;
  forEachComparedRow(
    width,
    height,
    beforeRows,
    offset,
    drawnAtOffset,
    (y, missing, from, afterRow) => {
      const keep = 1 - from.fraction;
      // Counted in a local: a hot loop updating a closure variable is markedly slower.
      let row = 0;
      for (let x = 0; x < width; x += ALIGNMENT_COLUMN_STEP) {
        if (skip[y * width + x]) continue;
        if (missing) {
          row++;
          continue;
        }
        // Ranking offsets only needs a cheap signal: the green channel (most of luminance).
        const g = x * 4 + 1;
        const value = from.fraction
          ? before[from.row0 + g] * keep + before[from.row1 + g] * from.fraction
          : before[from.row0 + g];
        if (Math.abs(after[afterRow + g] - value) > tolerance) row++;
      }
      changed += row;
      // Only the best candidate matters, so stop once this one is worse.
      return changed <= limit;
    },
  );
  return changed;
}

/**
 * The vertical offset (After − Before, in layer px) with the fewest changed
 * pixels, trying whole After pixels up to ±MAX_ALIGNMENT; `step` is layer px
 * per After px, so on a downscaled layer the offset is fractional and Before
 * rows are interpolated. Ties go to the smaller offset.
 */
function bestOffset(
  count: (offset: number, limit: number) => number,
  step: number,
): { offset: number; atZero: number; best: number } {
  const atZero = count(0, Infinity);
  let offset = 0;
  let best = atZero;
  if (!atZero) return { offset, atZero, best };
  for (let k = 1; k <= MAX_ALIGNMENT; k++)
    for (const candidate of [k * step, -k * step]) {
      const value = count(candidate, best);
      if (value < best) {
        offset = candidate;
        best = value;
      }
    }
  return { offset, atZero, best };
}

/** Ranks the candidate offsets for a pair, counting changed pixels on the sampled columns. */
function rankOffsets(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows: number,
  skip: Uint8Array,
  tolerance: number,
  step: number,
) {
  return bestOffset(
    (candidate, limit) =>
      changedCount(
        before,
        after,
        width,
        height,
        beforeRows,
        skip,
        candidate,
        tolerance,
        false,
        limit,
      ),
    step,
  );
}

/**
 * The vertical offset that clearly fits best: a non-zero offset is used only
 * when it at least halves the changed pixels at offset 0. REL-06, H1: a
 * capture that is 1–3 px off is not a page full of changes.
 */
export function alignmentOffset(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows = height,
  ignore: readonly FractionRect[] = [],
  tolerance = PIXEL_TOLERANCE,
  step = 1,
): number {
  const skip = skipMask(ignore, width, height);
  const { offset, atZero, best } = rankOffsets(
    before,
    after,
    width,
    height,
    beforeRows,
    skip,
    tolerance,
    step,
  );
  return best * 2 <= atZero ? offset : 0;
}

/**
 * Compares two RGBA images of the same size, After row `y` against Before
 * row `y - offset`. Before rows at or beyond `beforeRows` have no pixels and
 * count as changed; edge rows with no Before counterpart because of the
 * offset are skipped, as are pixels inside an `ignore` rectangle. Returns a
 * tint layer (magenta where pixels differ), the share of compared pixels
 * that changed, and the change grid (REL-02, REL-03, REL-06).
 */
export function diffPixels(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows = height,
  ignore: readonly FractionRect[] = [],
  tolerance = PIXEL_TOLERANCE,
  offset = 0,
  drawnAtOffset = false,
): { tint: Uint8ClampedArray; ratio: number; grid: ChangeGrid } {
  const tint = new Uint8ClampedArray(width * height * 4);
  const skip = skipMask(ignore, width, height);
  const changedMask = new Uint8Array(width * height);
  let changed = 0;
  let compared = 0;
  forEachComparedRow(
    width,
    height,
    beforeRows,
    offset,
    drawnAtOffset,
    (y, missing, from, afterRow) => {
      // Counted in locals, then added once per row (see changedCount).
      let rowCompared = 0;
      let rowChanged = 0;
      for (let x = 0; x < width; x++) {
        const pixel = y * width + x;
        if (skip[pixel]) continue;
        rowCompared++;
        const differs = missing || shiftedDifference(after, before, afterRow, from, x) > tolerance;
        if (!differs) continue;
        rowChanged++;
        changedMask[pixel] = 1;
        tint.set(TINT, pixel * 4);
      }
      compared += rowCompared;
      changed += rowChanged;
      return true;
    },
  );
  return {
    tint,
    ratio: compared ? changed / compared : 0,
    grid: buildGrid(changedMask, width, height),
  };
}

/**
 * Chooses the alignment offset, then diffs at it. Used by the worker and its
 * fallback. Interpolated rows pick the best candidate cheaply; when `redraw`
 * is given, Before is then drawn at that exact offset by the canvas (the same
 * resampling After went through) and the offset is kept only if that at
 * least halves the changed pixels. Without `redraw` the interpolated rows
 * decide.
 */
export function comparePixels(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
  beforeRows: number,
  ignore: readonly FractionRect[],
  step = 1,
  redraw?: (offset: number) => Uint8ClampedArray,
): { tint: Uint8ClampedArray; ratio: number; grid: ChangeGrid; offset: number } {
  const skip = skipMask(ignore, width, height);
  const { offset, atZero, best } = rankOffsets(
    before,
    after,
    width,
    height,
    beforeRows,
    skip,
    PIXEL_TOLERANCE,
    step,
  );
  const diff = (pixels: Uint8ClampedArray, at: number, drawn: boolean) => ({
    ...diffPixels(pixels, after, width, height, beforeRows, ignore, PIXEL_TOLERANCE, at, drawn),
    offset: at,
  });
  if (!offset || best >= atZero) return diff(before, 0, false);
  if (!redraw) return best * 2 <= atZero ? diff(before, offset, false) : diff(before, 0, false);
  const shifted = redraw(offset);
  const exact = changedCount(
    shifted,
    after,
    width,
    height,
    beforeRows,
    skip,
    offset,
    PIXEL_TOLERANCE,
    true,
  );
  return exact * 2 <= atZero ? diff(shifted, offset, true) : diff(before, 0, false);
}

/** Share of pixels that clearly differ (any channel off by more than CLEAR_DIFFERENCE). */
export function regionDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length || !a.length) return 1;
  let different = 0;
  for (let offset = 0; offset < a.length; offset += 4)
    if (channelDifference(a, b, offset) > CLEAR_DIFFERENCE) different++;
  return different / (a.length / 4);
}
