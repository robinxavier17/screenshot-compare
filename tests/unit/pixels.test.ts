import { describe, expect, it } from "vitest";
import {
  brightMask,
  changedRegions,
  diffPixels,
  maskToRgba,
  regionDifference,
} from "@/lib/image/pixels";

function grey(width: number, height: number, value: (x: number, y: number) => number) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = value(x, y);
      rgba.set([v, v, v, 255], (y * width + x) * 4);
    }
  return rgba;
}

describe("brightMask", () => {
  it("keeps short bright text and rejects tall bright shapes", () => {
    const width = 60;
    const height = 50;
    const rgba = grey(width, height, (x, y) =>
      (x === 5 && y >= 2 && y < 47) || (x >= 35 && x < 40 && y >= 10 && y < 15) ? 255 : 0,
    );
    const mask = brightMask(rgba, width, height, 1);
    expect(mask[12 * width + 37]).toBe(2);
    expect(mask[12 * width + 5]).toBe(0);
  });

  it("renders the mask as black text on white", () => {
    const rgba = new Uint8ClampedArray(8);
    maskToRgba(new Uint8Array([2, 0]), rgba);
    expect([...rgba]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
  });
});

describe("diffPixels", () => {
  it("ignores small shifts and tints real changes", () => {
    const before = grey(10, 10, () => 255);
    const after = grey(10, 10, (_, y) => (y === 0 ? 0 : 250));
    const { tint, ratio } = diffPixels(before, after, 10, 10);
    expect(ratio).toBe(0.1);
    expect(tint[3]).toBe(150);
    expect(tint[10 * 4 + 3]).toBe(0);
  });

  it("skips ignored rectangles and leaves them out of the ratio", () => {
    const before = grey(10, 10, () => 255);
    const after = grey(10, 10, (_, y) => (y < 5 ? 0 : 255));
    const { tint, ratio } = diffPixels(before, after, 10, 10, 10, [
      { x: 0, y: 0, width: 1, height: 0.5 },
    ]);
    expect(ratio).toBe(0);
    expect(tint.every((v) => v === 0)).toBe(true);
    expect(
      diffPixels(before, after, 10, 10, 10, [{ x: 0, y: 0, width: 1, height: 0.2 }]).ratio,
    ).toBe(3 / 8);
  });

  it("counts rows with no Before pixels as changed", () => {
    const same = grey(10, 10, () => 255);
    expect(diffPixels(same, same, 10, 10, 5).ratio).toBe(0.5);
    expect(diffPixels(same, same, 10, 10).ratio).toBe(0);
  });
});

describe("regionDifference", () => {
  it("is zero for identical pixels and high for different ones", () => {
    const a = grey(8, 4, (x) => (x % 2 ? 255 : 0));
    const b = grey(8, 4, (x) => (x % 2 ? 0 : 255));
    expect(regionDifference(a, a.slice())).toBe(0);
    expect(regionDifference(a, b)).toBe(1);
  });

  it("treats unreadable regions as different", () => {
    expect(regionDifference(new Uint8ClampedArray(4), new Uint8ClampedArray(8))).toBe(1);
  });
});

// REL-02 + REL-03: connected regions of changed pixels.
describe("changedRegions", () => {
  /** A width×height changed-pixel mask with the given rectangles set. */
  const mask = (width: number, height: number, rects: [number, number, number, number][]) => {
    const changed = new Uint8Array(width * height);
    for (const [x0, y0, x1, y1] of rects)
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) changed[y * width + x] = 1;
    return changed;
  };

  it("finds nothing in an empty mask", () => {
    expect(changedRegions(mask(100, 100, []), 100, 100)).toEqual([]);
  });

  it("returns one tight box for a single changed glyph", () => {
    expect(changedRegions(mask(100, 100, [[20, 30, 26, 40]]), 100, 100)).toEqual([
      { x0: 20, y0: 30, x1: 26, y1: 40, pixels: 60 },
    ]);
  });

  it("merges glyphs closer than one cell into one region", () => {
    const regions = changedRegions(
      mask(100, 100, [
        [10, 10, 15, 20],
        [18, 10, 23, 20],
      ]),
      100,
      100,
    );
    expect(regions).toEqual([{ x0: 10, y0: 10, x1: 23, y1: 20, pixels: 100 }]);
  });

  it("keeps changes far apart as separate regions, top to bottom", () => {
    const regions = changedRegions(
      mask(200, 200, [
        [150, 150, 160, 160],
        [10, 10, 20, 20],
      ]),
      200,
      200,
    );
    expect(regions.map((r) => [r.x0, r.y0])).toEqual([
      [10, 10],
      [150, 150],
    ]);
  });

  it("ignores specks smaller than the minimum pixel count", () => {
    expect(changedRegions(mask(100, 100, [[50, 50, 51, 52]]), 100, 100)).toEqual([]);
  });

  it("is returned by diffPixels, and ignore areas leave no region", () => {
    const before = grey(40, 40, () => 255);
    const after = grey(40, 40, (x, y) => (x >= 5 && x < 12 && y >= 5 && y < 12 ? 0 : 255));
    expect(diffPixels(before, after, 40, 40).regions).toEqual([
      { x0: 5, y0: 5, x1: 12, y1: 12, pixels: 49 },
    ]);
    const ignored = diffPixels(before, after, 40, 40, 40, [
      { x: 0, y: 0, width: 0.5, height: 0.5 },
    ]);
    expect(ignored.regions).toEqual([]);
  });
});
