/**
 * The change grid (REL-02, REL-03, REL-06). Pure and runtime-neutral: the
 * image worker builds it from the changed-pixel mask, and the core grows
 * regions from it once text rows have claimed their cells.
 *
 * Changed pixels are binned into GRID_CELL-sized cells, keeping a count and
 * tight bounds per cell. Cells that touch (including diagonally) form one
 * region, so marks up to about two cells (15 px) apart merge into one
 * change, and marks in cells with an empty cell between them don't.
 */
import type { PixelRegion } from "./types";

const GRID_CELL = 8;
/** Regions with fewer changed pixels are antialiasing specks, not changes. */
const MIN_REGION_PIXELS = 4;

export interface ChangeGrid {
  cell: number;
  columns: number;
  rows: number;
  /** Size of the layer the grid covers, in layer px. */
  width: number;
  height: number;
  /** Changed pixels per cell. */
  counts: Uint32Array;
  /** Tight bounds per cell (x0, y0, x1, y1; end-exclusive), valid where counts > 0. */
  bounds: Int32Array;
}

/** An axis-aligned box in layer px (end-exclusive). */
export interface GridBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function buildGrid(
  changed: Uint8Array,
  width: number,
  height: number,
  cell = GRID_CELL,
): ChangeGrid {
  const columns = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  const counts = new Uint32Array(columns * rows);
  const bounds = new Int32Array(columns * rows * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!changed[y * width + x]) continue;
      const c = Math.floor(y / cell) * columns + Math.floor(x / cell);
      const b = c * 4;
      if (!counts[c]++) {
        bounds[b] = x;
        bounds[b + 1] = y;
        bounds[b + 2] = x + 1;
        bounds[b + 3] = y + 1;
      } else {
        if (x < bounds[b]) bounds[b] = x;
        if (y < bounds[b + 1]) bounds[b + 1] = y;
        if (x + 1 > bounds[b + 2]) bounds[b + 2] = x + 1;
        if (y + 1 > bounds[b + 3]) bounds[b + 3] = y + 1;
      }
    }
  return { cell, columns, rows, width, height, counts, bounds };
}

/** Sets `marks` for every cell that `box`, widened by `margin`, touches. */
export function markBox(grid: ChangeGrid, marks: Uint8Array, box: GridBox, margin: number): void {
  const x0 = Math.max(0, Math.floor((box.x0 - margin) / grid.cell));
  const y0 = Math.max(0, Math.floor((box.y0 - margin) / grid.cell));
  const x1 = Math.min(grid.columns - 1, Math.ceil((box.x1 + margin) / grid.cell) - 1);
  const y1 = Math.min(grid.rows - 1, Math.ceil((box.y1 + margin) / grid.cell) - 1);
  for (let y = y0; y <= y1; y++) marks.fill(1, y * grid.columns + x0, y * grid.columns + x1 + 1);
}

/**
 * Connected regions of changed cells, leaving out cells set in `excluded`.
 * Bounds are tight to the changed pixels of the included cells. Sorted top
 * to bottom, then left to right.
 */
export function gridRegions(
  grid: ChangeGrid,
  excluded?: Uint8Array,
  minPixels = MIN_REGION_PIXELS,
): PixelRegion[] {
  const { columns, rows, counts, bounds } = grid;
  const usable = (c: number) => counts[c] > 0 && !(excluded && excluded[c]);
  const visited = new Uint8Array(counts.length);
  const queue = new Int32Array(counts.length);
  const regions: PixelRegion[] = [];
  for (let start = 0; start < counts.length; start++) {
    if (visited[start] || !usable(start)) continue;
    const region: PixelRegion = {
      x0: grid.width,
      y0: grid.height,
      x1: 0,
      y1: 0,
      pixels: 0,
    };
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    while (head < tail) {
      const c = queue[head++];
      const b = c * 4;
      region.pixels += counts[c];
      region.x0 = Math.min(region.x0, bounds[b]);
      region.y0 = Math.min(region.y0, bounds[b + 1]);
      region.x1 = Math.max(region.x1, bounds[b + 2]);
      region.y1 = Math.max(region.y1, bounds[b + 3]);
      const cx = c % columns;
      const cy = (c - cx) / columns;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) continue;
          const next = ny * columns + nx;
          if (visited[next] || !usable(next)) continue;
          visited[next] = 1;
          queue[tail++] = next;
        }
    }
    if (region.pixels >= minPixels) regions.push(region);
  }
  return regions.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
