import { describe, expect, it } from "vitest";
import { extractLines, mergeLines, overlap, stripLayout } from "@/lib/ocr/extract";
import { word } from "./helpers";

describe("extractLines", () => {
  it("scales to source pixels and drops noise", () => {
    const bbox = { x0: 20, y0: 40, x1: 100, y1: 80 };
    const lines = extractLines(
      {
        blocks: [
          {
            paragraphs: [
              {
                lines: [
                  {
                    words: [
                      { text: "Hello", confidence: 94, bbox },
                      { text: "x", confidence: 50, bbox },
                      { text: "***", confidence: 94, bbox },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      2,
    );
    expect(lines).toEqual([[{ text: "Hello", confidence: 94, x0: 10, y0: 20, x1: 50, y1: 40 }]]);
  });

  it("copes with missing blocks", () => {
    expect(extractLines({ blocks: null }, 1)).toEqual([]);
  });
});

describe("overlap and mergeLines", () => {
  it("measures intersection over the smaller box", () => {
    expect(overlap({ x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 5, y0: 0, x1: 10, y1: 10 })).toBe(1);
    expect(overlap({ x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 20, y0: 0, x1: 30, y1: 10 })).toBe(0);
  });

  it("adds confident second-pass words to the matching line only once", () => {
    const dark = word("Dark", 0, 0);
    const bright = word("Bright", 500, 0);
    const merged = mergeLines([[dark]], [[dark, bright]]);
    expect(merged).toHaveLength(1);
    expect(merged[0].map((w) => w.text)).toEqual(["Dark", "Bright"]);
  });

  it("starts a new line for words with no vertical neighbour", () => {
    const merged = mergeLines([[word("Top", 0, 0)]], [[word("Footer", 0, 900)]]);
    expect(merged).toHaveLength(2);
  });
});

describe("stripLayout", () => {
  it("uses one strip for small images", () => {
    expect(stripLayout(1000, 1480, 2).starts).toEqual([0]);
  });

  it("splits the 2× scaled demo screenshot into two overlapping strips", () => {
    const { stripHeight, starts } = stripLayout(2200, 1480, 2);
    expect(stripHeight).toBe(1363);
    expect(starts).toEqual([0, 1363 - 192]);
  });

  it("overlaps strips for long images and covers the full height", () => {
    const { stripHeight, starts } = stripLayout(1000, 10000, 1);
    expect(stripHeight).toBe(3000);
    expect(starts[1] - starts[0]).toBe(3000 - 96);
    expect(starts.at(-1)! + stripHeight).toBeGreaterThanOrEqual(10000);
  });
});
