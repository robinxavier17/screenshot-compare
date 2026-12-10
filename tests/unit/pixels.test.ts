import { describe, expect, it } from "vitest";
import { gridRegions } from "@/lib/core/grid";
import {
  alignmentOffset,
  brightMask,
  comparePixels,
  diffPixels,
  layerGeometry,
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
// REL-02 + REL-03: the diff carries a change grid; regions are grown from it (grid.test.ts).
describe("diffPixels change grid", () => {
  it("is returned by diffPixels, and ignore areas leave no region", () => {
    const before = grey(40, 40, () => 255);
    const after = grey(40, 40, (x, y) => (x >= 5 && x < 12 && y >= 5 && y < 12 ? 0 : 255));
    expect(gridRegions(diffPixels(before, after, 40, 40).grid)).toEqual([
      { x0: 5, y0: 5, x1: 12, y1: 12, pixels: 49 },
    ]);
    const ignored = diffPixels(before, after, 40, 40, 40, [
      { x: 0, y: 0, width: 0.5, height: 0.5 },
    ]);
    expect(gridRegions(ignored.grid)).toEqual([]);
  });
});

// REL-06, AC 1: small capture offsets between Before and After.
describe("alignment", () => {
  /** White, with a black bar on rows top..top+2 and a grey bar 20 rows lower. */
  const page = (top: number) =>
    grey(40, 60, (_, y) =>
      y >= top && y < top + 3 ? 0 : y >= top + 20 && y < top + 23 ? 120 : 255,
    );

  it("diffs Before at an offset, skipping rows that have no counterpart", () => {
    const before = page(10);
    const after = page(11);
    expect(diffPixels(before, after, 40, 60).ratio).toBeGreaterThan(0);
    const aligned = diffPixels(before, after, 40, 60, 60, [], undefined, 1);
    expect(aligned.ratio).toBe(0);
    expect(gridRegions(aligned.grid)).toEqual([]);
  });

  it("finds the offset that clearly fits best, up to 3 px either way", () => {
    expect(alignmentOffset(page(10), page(10), 40, 60, 60)).toBe(0);
    expect(alignmentOffset(page(10), page(11), 40, 60, 60)).toBe(1);
    expect(alignmentOffset(page(10), page(12), 40, 60, 60)).toBe(2);
    expect(alignmentOffset(page(12), page(9), 40, 60, 60)).toBe(-3);
    // Beyond the search range: no offset is used.
    expect(alignmentOffset(page(10), page(15), 40, 60, 60)).toBe(0);
  });

  // A downscaled layer: 1 After px is less than 1 layer px, so offsets are fractional.
  it("searches whole After pixels on a scaled layer, and diffs at fractional offsets", () => {
    // Step 0.5 layer px per After px: a 1 layer px shift is 2 After px.
    expect(alignmentOffset(page(10), page(11), 40, 60, 60, [], undefined, 0.5)).toBe(1);
    // A smooth gradient moved by half a pixel matches exactly once interpolated.
    const before = grey(8, 40, (_, y) => y * 6);
    const after = grey(8, 40, (_, y) => Math.max(0, (y - 0.5) * 6));
    expect(diffPixels(before, after, 8, 40, 40, [], 0, 0.5).ratio).toBe(0);
  });

  it("keeps offset 0 when shifting doesn't at least halve the changes", () => {
    const before = grey(40, 60, () => 255);
    const after = grey(40, 60, (x, y) => (x < 20 && y >= 20 && y < 40 ? 0 : 255));
    expect(alignmentOffset(before, after, 40, 60, 60)).toBe(0);
  });

  it("comparePixels keeps an offset only if Before redrawn at it really fits", () => {
    // The redraw returns Before drawn 1 px lower, exactly as the canvas would.
    const fits = comparePixels(page(10), page(11), 40, 60, 60, [], 1, () => page(11));
    expect(fits.offset).toBe(1);
    expect(fits.ratio).toBe(0);
    // A redraw that doesn't match (here: unshifted) rejects the offset.
    const rejected = comparePixels(page(10), page(11), 40, 60, 60, [], 1, () => page(10));
    expect(rejected.offset).toBe(0);
    expect(rejected.ratio).toBeGreaterThan(0);
  });

  it("comparePixels aligns, then diffs: a 1 px nudge leaves nothing changed", () => {
    const result = comparePixels(page(10), page(11), 40, 60, 60, []);
    expect(result.offset).toBe(1);
    expect(result.ratio).toBe(0);
    expect(gridRegions(result.grid)).toEqual([]);
  });
});

// REL-06, AC 2 and 3: both screenshots at one exact scale; a taller Before is reported.
describe("layerGeometry", () => {
  it("scales both screenshots by the same exact factor and reports the cropped strip", () => {
    expect(layerGeometry({ width: 1280, height: 950 }, { width: 1280, height: 800 })).toEqual({
      width: 1200,
      height: 750,
      afterDrawHeight: 750,
      beforeDrawHeight: 890.625,
      croppedBefore: 140.625,
    });
  });

  it("reports nothing cropped when Before is not taller", () => {
    expect(layerGeometry({ width: 1000, height: 800 }, { width: 1000, height: 800 })).toEqual({
      width: 1000,
      height: 800,
      afterDrawHeight: 800,
      beforeDrawHeight: 800,
      croppedBefore: 0,
    });
    expect(
      layerGeometry({ width: 500, height: 300 }, { width: 1000, height: 800 }).croppedBefore,
    ).toBe(0);
  });

  it("ignores sub-pixel differences from rounding", () => {
    // 1000 × 801 drawn at 1000 px wide is 801 px: 1 px taller than After is not cropped.
    expect(
      layerGeometry({ width: 1000, height: 801 }, { width: 1000, height: 800 }).croppedBefore,
    ).toBe(0);
    expect(
      layerGeometry({ width: 1000, height: 802 }, { width: 1000, height: 800 }).croppedBefore,
    ).toBe(2);
  });

  it("keeps very tall pages within the layer limits", () => {
    const geometry = layerGeometry({ width: 1200, height: 20000 }, { width: 1200, height: 16000 });
    expect(geometry.height).toBe(8000);
    expect(geometry.width).toBe(600);
    expect(geometry.beforeDrawHeight).toBe(10000);
  });
});
