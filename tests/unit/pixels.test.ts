import { describe, expect, it } from "vitest";
import { brightMask, diffPixels, maskToRgba, regionDifference } from "@/lib/image/pixels";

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
