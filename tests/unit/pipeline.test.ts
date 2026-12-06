import { describe, expect, it } from "vitest";
import {
  DEFAULT_OPTIONS,
  compareText,
  matchItems,
  matchType,
  reviewKey,
  rowKey,
  verifyRows,
} from "@/lib/core/pipeline";
import { insideAnyRegion, regionFromDrag } from "@/lib/core/regions";
import { COMPARE_MODES, grouping, matching } from "@/lib/core/strategies";
import type { OcrLine, Row } from "@/lib/core/types";
import { OPTIONS, SIZE, item, word } from "./helpers";

const SIZES = { old: SIZE, new: SIZE };

describe("grouping strategies", () => {
  const line = [word("Submit", 0), word("form", 110), word("Cancel", 400)];

  it("splits a line into UI elements at wide gaps", () => {
    expect(grouping.elements.group([line], "old").map((i) => i.text)).toEqual([
      "Submit form",
      "Cancel",
    ]);
  });

  it("keeps whole lines or single words", () => {
    expect(grouping.lines.group([line], "old")).toHaveLength(1);
    expect(grouping.words.group([line], "old")).toHaveLength(3);
  });

  it("computes bounds, averages confidence and prefixes ids with the side", () => {
    const [grouped] = grouping.lines.group([line], "new");
    expect(grouped).toMatchObject({
      id: "new-0",
      x0: 0,
      x1: 500,
      y0: 400,
      y1: 440,
      confidence: 94,
    });
  });

  it("every compare mode pairs a grouping with a matcher", () => {
    for (const mode of Object.values(COMPARE_MODES)) {
      expect(typeof mode.grouping.group).toBe("function");
      expect(typeof mode.matching.score).toBe("function");
    }
  });
});

describe("matchItems", () => {
  it("classifies same, changed, removed and added, in review order", () => {
    const rows = matchItems(
      [item("o0", "Submit"), item("o1", "Copyright 2019"), item("o2", "Postal address")],
      [item("n0", "submit!"), item("n1", "Copyright 2026"), item("n2", "Phone number")],
      SIZES,
      OPTIONS,
      matching.fuzzy,
    );
    expect(rows.map((r) => r.status)).toEqual(["removed", "changed", "added", "same"]);
    expect(rows.map(matchType)).toEqual(["Unmatched", "Fuzzy", "Unmatched", "Exact"]);
  });

  it("merges text that OCR split on one side only and reports it as the same", () => {
    const rows = matchItems(
      [item("o", "Alpha Beta", 100, 400, 220)],
      [item("n0", "Alpha", 100), item("n1", "Beta", 210)],
      SIZES,
      OPTIONS,
      matching.fuzzy,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "same", score: 1, regrouped: true });
    expect(rows[0].new).toMatchObject({ id: "n0+n1", text: "Alpha Beta", x0: 100, x1: 310 });
    expect(matchType(rows[0])).toBe("Regrouped");
  });

  it("never hides a change inside split text (regression: price change shown as Same)", () => {
    const rows = matchItems(
      [item("o", "£9 .99 per month", 900, 400, 280)],
      [item("n0", "12.99", 900, 400, 120), item("n1", "per month", 1030, 400, 150)],
      SIZES,
      OPTIONS,
      matching.fuzzy,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "changed", regrouped: true });
    expect(rows[0].new?.text).toBe("12.99 per month");
  });

  it("does not merge pieces from other lines or far away", () => {
    const rows = matchItems(
      [item("o", "Alpha Beta", 100, 400, 220)],
      [item("n0", "Alpha", 100), item("n1", "Beta", 100, 900), item("n2", "Beta", 1500)],
      SIZES,
      OPTIONS,
      matching.fuzzy,
    );
    expect(rows.some((r) => r.regrouped)).toBe(false);
  });

  it("prefers the nearest of several identical candidates", () => {
    const rows = matchItems(
      [item("o", "Same", 800)],
      [item("far", "Same", 0), item("near", "Same", 790)],
      SIZES,
      OPTIONS,
      matching.fuzzy,
    );
    expect(rows.find((r) => r.old)?.new?.id).toBe("near");
  });

  it("the exact matcher ignores the threshold and never regroups", () => {
    const rows = matchItems(
      [item("o0", "Hello world!"), item("o1", "Partial line")],
      [item("n0", "hello world"), item("n1", "Partial line extra")],
      SIZES,
      { ...OPTIONS, threshold: 0.5 },
      matching.exact,
    );
    expect(rows.map((r) => r.status).sort()).toEqual(["added", "removed", "same"]);
    expect(rows.every((r) => !r.regrouped)).toBe(true);
  });
});

describe("compareText pipeline", () => {
  const before: OcrLine[] = [
    [word("Copyright", 100, 100), word("2019", 210, 100)],
    [word("Clock", 100, 3800), word("10:41", 210, 3800)],
  ];
  const after: OcrLine[] = [
    [word("Copyright", 100, 100), word("2026", 210, 100)],
    [word("Clock", 100, 3800), word("10:42", 210, 3800)],
  ];
  const run = (overrides: Partial<Parameters<typeof compareText>[0]> = {}) =>
    compareText({
      lines: { old: before, new: after },
      sizes: SIZES,
      options: DEFAULT_OPTIONS,
      ...overrides,
    });

  it("reports changed text by default", () => {
    const result = run();
    expect(result.rows.filter((r) => r.status === "changed")).toHaveLength(2);
    expect(result).toMatchObject({ verified: 0, ignored: 0, tooMany: false, empty: false });
  });

  it("ignore numbers treats changed years and times as the same", () => {
    const result = run({ options: { ...DEFAULT_OPTIONS, ignoreNumbers: true } });
    expect(result.rows.every((r) => r.status === "same")).toBe(true);
  });

  it("ignore regions drop the items inside them on both sides", () => {
    const clock = { id: "r1", x: 0, y: 0.9, width: 1, height: 0.1 };
    const result = run({ ignoreRegions: [clock] });
    expect(result.ignored).toBe(2);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].old?.text).toBe("Copyright 2019");
  });

  it("pixel verification turns OCR misreads into same", () => {
    const result = run({ pixelDelta: (a) => (a.text.startsWith("Clock") ? 0 : 0.3) });
    expect(result.verified).toBe(1);
    const clock = result.rows.find((r) => r.old?.text.startsWith("Clock"))!;
    expect(clock).toMatchObject({ status: "same", pixelVerified: true });
    expect(matchType(clock)).toBe("Pixel-identical");
  });

  it("flags an empty side", () => {
    expect(run({ lines: { old: before, new: [] } }).empty).toBe(true);
  });

  it("refuses comparisons that would need over a million pairs", () => {
    const many: OcrLine[] = Array.from({ length: 1001 }, (_, i) => [word(`Text ${i}`, 0, i * 3)]);
    const result = compareText({
      lines: { old: many, new: many },
      sizes: SIZES,
      options: { ...DEFAULT_OPTIONS, mode: "lines" },
    });
    expect(result.tooMany).toBe(true);
    expect(result.rows).toEqual([]);
  });
});

describe("verifyRows", () => {
  const rows = (): Row[] => [
    { old: item("o", "Rob0t"), new: item("n", "RobOt"), status: "changed", score: 0.8 },
    { old: item("o2", "Same"), new: item("n2", "Same"), status: "same", score: 1 },
  ];

  it("keeps rows whose pixels differ or cannot be read", () => {
    expect(verifyRows(rows(), () => 0.2).verified).toBe(0);
    expect(verifyRows(rows(), () => null).rows[0].status).toBe("changed");
  });
});

describe("keys", () => {
  it("review keys survive regenerated ids but not moved or edited text", () => {
    const a: Row = {
      old: item("old-3", "Price £9"),
      new: item("new-7", "Price £12"),
      status: "changed",
      score: 0.8,
    };
    const b: Row = { ...a, old: { ...a.old!, id: "old-0" }, new: { ...a.new!, id: "new-0" } };
    expect(reviewKey(a)).toBe(reviewKey(b));
    expect(rowKey(a)).not.toBe(rowKey(b));
    expect(reviewKey({ ...a, new: item("n", "Price £15") })).not.toBe(reviewKey(a));
  });
});

describe("regions", () => {
  it("tests box centres against normalised rectangles", () => {
    const region = { id: "r", x: 0.5, y: 0.5, width: 0.5, height: 0.5 };
    expect(insideAnyRegion({ x0: 1400, y0: 3000, x1: 1500, y1: 3100 }, SIZE, [region])).toBe(true);
    expect(insideAnyRegion({ x0: 0, y0: 0, x1: 100, y1: 100 }, SIZE, [region])).toBe(false);
    expect(insideAnyRegion({ x0: 0, y0: 0, x1: 100, y1: 100 }, SIZE, [])).toBe(false);
  });

  it("builds a clamped region from a drag in either direction and ignores clicks", () => {
    expect(regionFromDrag({ x: 1000, y: 2000 }, { x: 500, y: 1000 }, SIZE, "a")).toEqual({
      id: "a",
      x: 0.25,
      y: 0.25,
      width: 0.25,
      height: 0.25,
    });
    const clamped = regionFromDrag({ x: 1900, y: 3900 }, { x: 2500, y: 4500 }, SIZE, "b")!;
    expect(clamped.x + clamped.width).toBeCloseTo(1);
    expect(clamped.width).toBeCloseTo(0.05);
    expect(regionFromDrag({ x: 10, y: 10 }, { x: 12, y: 30 }, SIZE, "c")).toBeNull();
  });
});
