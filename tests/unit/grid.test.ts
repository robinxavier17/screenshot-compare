import { describe, expect, it } from "vitest";
import { buildGrid, gridRegions, markBox } from "@/lib/core/grid";

/** A width×height changed-pixel mask with the given rectangles set. */
const mask = (width: number, height: number, rects: [number, number, number, number][]) => {
  const changed = new Uint8Array(width * height);
  for (const [x0, y0, x1, y1] of rects)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) changed[y * width + x] = 1;
  return changed;
};
const regionsOf = (width: number, height: number, rects: [number, number, number, number][]) =>
  gridRegions(buildGrid(mask(width, height, rects), width, height));

// REL-02 + REL-03 region tests, moved here from pixels.test.ts by REL-06 (regions are
// now grown from a change grid after text has claimed its cells). Expectations unchanged.
describe("change grid regions", () => {
  it("finds nothing in an empty mask", () => {
    expect(regionsOf(100, 100, [])).toEqual([]);
  });

  it("returns one tight box for a single changed glyph", () => {
    expect(regionsOf(100, 100, [[20, 30, 26, 40]])).toEqual([
      { x0: 20, y0: 30, x1: 26, y1: 40, pixels: 60 },
    ]);
  });

  it("merges glyphs in touching cells into one region", () => {
    expect(
      regionsOf(100, 100, [
        [10, 10, 15, 20],
        [18, 10, 23, 20],
      ]),
    ).toEqual([{ x0: 10, y0: 10, x1: 23, y1: 20, pixels: 100 }]);
  });

  it("keeps changes far apart as separate regions, top to bottom", () => {
    expect(
      regionsOf(200, 200, [
        [150, 150, 160, 160],
        [10, 10, 20, 20],
      ]).map((r) => [r.x0, r.y0]),
    ).toEqual([
      [10, 10],
      [150, 150],
    ]);
  });

  it("ignores specks smaller than the minimum pixel count", () => {
    expect(regionsOf(100, 100, [[50, 50, 51, 52]])).toEqual([]);
  });

  // REL-06, AC 5: the documented merge distance.
  it("merges marks up to about two cells apart in touching cells, and no further", () => {
    // 15 px apart, in neighbouring cells (25 and 26): one region.
    expect(
      regionsOf(400, 40, [
        [200, 10, 202, 12],
        [215, 10, 217, 12],
      ]),
    ).toHaveLength(1);
    // Cells 25 and 27, with an empty cell between: two regions.
    expect(
      regionsOf(400, 40, [
        [200, 10, 202, 12],
        [217, 10, 219, 12],
      ]),
    ).toHaveLength(2);
  });

  it("can leave cells out, with bounds from the remaining cells only", () => {
    const grid = buildGrid(mask(100, 40, [[10, 10, 40, 20]]), 100, 40);
    const excluded = new Uint8Array(grid.counts.length);
    markBox(grid, excluded, { x0: 0, y0: 0, x1: 15, y1: 40 }, 0);
    expect(gridRegions(grid, excluded)).toEqual([{ x0: 16, y0: 10, x1: 40, y1: 20, pixels: 240 }]);
  });

  it("marks every cell a box touches, widened by the margin", () => {
    const grid = buildGrid(new Uint8Array(64 * 64), 64, 64);
    const marked = new Uint8Array(grid.counts.length);
    markBox(grid, marked, { x0: 20, y0: 20, x1: 30, y1: 28 }, 4);
    // 16..34 × 16..32 → columns 2–4, rows 2–3 (cell 8 px).
    const cells = [...marked.keys()].filter((i) => marked[i]);
    expect(cells).toEqual([18, 19, 20, 26, 27, 28]);
  });
});
