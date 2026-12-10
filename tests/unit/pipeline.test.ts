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
import { COMPARE_MODES, GROUPING_STRATEGIES, MATCH_STRATEGIES } from "@/lib/core/strategies";
import type { OcrLine, Row } from "@/lib/core/types";
import { OPTIONS, SIZE, item, word } from "./helpers";

const SIZES = { before: SIZE, after: SIZE };

describe("grouping strategies", () => {
  const line = [word("Submit", 0), word("form", 110), word("Cancel", 400)];

  it("splits a line into UI elements at wide gaps", () => {
    expect(GROUPING_STRATEGIES.elements.group([line], "before").map((i) => i.text)).toEqual([
      "Submit form",
      "Cancel",
    ]);
  });

  it("keeps whole lines or single words", () => {
    expect(GROUPING_STRATEGIES.lines.group([line], "before")).toHaveLength(1);
    expect(GROUPING_STRATEGIES.words.group([line], "before")).toHaveLength(3);
  });

  it("computes bounds, averages confidence and prefixes ids with the side", () => {
    const [grouped] = GROUPING_STRATEGIES.lines.group([line], "after");
    expect(grouped).toMatchObject({
      id: "after-0",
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
      MATCH_STRATEGIES.fuzzy,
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
      MATCH_STRATEGIES.fuzzy,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "same", score: 1, regrouped: true });
    expect(rows[0].after).toMatchObject({ id: "n0+n1", text: "Alpha Beta", x0: 100, x1: 310 });
    expect(matchType(rows[0])).toBe("Regrouped");
  });

  it("never hides a change inside split text (regression: price change shown as Same)", () => {
    const rows = matchItems(
      [item("o", "£9 .99 per month", 900, 400, 280)],
      [item("n0", "12.99", 900, 400, 120), item("n1", "per month", 1030, 400, 150)],
      SIZES,
      OPTIONS,
      MATCH_STRATEGIES.fuzzy,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "changed", regrouped: true });
    expect(rows[0].after?.text).toBe("12.99 per month");
  });

  it("does not merge pieces from other lines or far away", () => {
    const rows = matchItems(
      [item("o", "Alpha Beta", 100, 400, 220)],
      [item("n0", "Alpha", 100), item("n1", "Beta", 100, 900), item("n2", "Beta", 1500)],
      SIZES,
      OPTIONS,
      MATCH_STRATEGIES.fuzzy,
    );
    expect(rows.some((r) => r.regrouped)).toBe(false);
  });

  it("prefers the nearest of several identical candidates", () => {
    const rows = matchItems(
      [item("o", "Same", 800)],
      [item("far", "Same", 0), item("near", "Same", 790)],
      SIZES,
      OPTIONS,
      MATCH_STRATEGIES.fuzzy,
    );
    expect(rows.find((r) => r.before)?.after?.id).toBe("near");
  });

  it("the exact matcher ignores the threshold and never regroups", () => {
    const rows = matchItems(
      [item("o0", "Hello world!"), item("o1", "Partial line")],
      [item("n0", "hello world"), item("n1", "Partial line extra")],
      SIZES,
      { ...OPTIONS, threshold: 0.5 },
      MATCH_STRATEGIES.exact,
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
      lines: { before, after },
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
    expect(result.rows[0].before?.text).toBe("Copyright 2019");
  });

  it("pixel verification turns OCR misreads into same", () => {
    const result = run({ pixelDelta: (a) => (a.text.startsWith("Clock") ? 0 : 0.3) });
    expect(result.verified).toBe(1);
    const clock = result.rows.find((r) => r.before?.text.startsWith("Clock"))!;
    expect(clock).toMatchObject({ status: "same", pixelVerified: true });
    expect(matchType(clock)).toBe("Pixel-identical");
  });

  it("flags an empty side", () => {
    expect(run({ lines: { before, after: [] } }).empty).toBe(true);
  });

  it("refuses comparisons that would need over a million pairs", () => {
    const many: OcrLine[] = Array.from({ length: 1001 }, (_, i) => [word(`Text ${i}`, 0, i * 3)]);
    const result = compareText({
      lines: { before: many, after: many },
      sizes: SIZES,
      options: { ...DEFAULT_OPTIONS, mode: "lines" },
    });
    expect(result.tooMany).toBe(true);
    expect(result.rows).toEqual([]);
  });
});

describe("verifyRows", () => {
  const rows = (): Row[] => [
    { before: item("o", "Rob0t"), after: item("n", "RobOt"), status: "changed", score: 0.8 },
    { before: item("o2", "Same"), after: item("n2", "Same"), status: "same", score: 1 },
  ];

  it("keeps rows whose pixels differ or cannot be read", () => {
    expect(verifyRows(rows(), () => 0.2).verified).toBe(0);
    expect(verifyRows(rows(), () => null).rows[0].status).toBe("changed");
  });
});

describe("keys", () => {
  it("review keys survive regenerated ids but not moved or edited text", () => {
    const a: Row = {
      before: item("before-3", "Price £9"),
      after: item("after-7", "Price £12"),
      status: "changed",
      score: 0.8,
    };
    const b: Row = {
      ...a,
      before: { ...a.before!, id: "before-0" },
      after: { ...a.after!, id: "after-0" },
    };
    expect(reviewKey(a)).toBe(reviewKey(b));
    expect(rowKey(a)).not.toBe(rowKey(b));
    expect(reviewKey({ ...a, after: item("n", "Price £15") })).not.toBe(reviewKey(a));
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

// FR-103: integration through the whole pipeline (grouping, matching, verification).
describe("strict numeric validation in compareText (FR-103)", () => {
  /** One OCR line per text, with words laid out left to right. */
  const ocr = (text: string): OcrLine[] => [
    text.split(" ").map((w, i) => word(w, 100 + i * 120, 400)),
  ];
  const compare = (
    before: string,
    after: string,
    options: Partial<typeof DEFAULT_OPTIONS> = {},
    pixelDelta?: Parameters<typeof compareText>[0]["pixelDelta"],
  ) =>
    compareText({
      lines: { before: ocr(before), after: ocr(after) },
      sizes: SIZES,
      options: { ...DEFAULT_OPTIONS, ...options },
      pixelDelta,
    }).rows;

  it("is on by default", () => {
    expect(DEFAULT_OPTIONS.strictNumbers).toBe(true);
  });

  // REL-06, AC 7 (L1): identical pixels mean OCR misread the number.
  it("clears Number changed when pixel verification finds the pixels identical", () => {
    const [row] = compare("Total £1,000", "Total £1.000", {}, () => 0);
    expect(row.status).toBe("same");
    expect(row.pixelVerified).toBe(true);
    expect(row.numberChanged).toBeFalsy();
  });

  // Every one of these was reported as Same before FR-103 (measured 10 Dec 2026).
  it.each([
    ["£10.00", "$10.00"],
    ["Total -£20.00", "Total £20.00"],
    ["Balance (20.00)", "Balance 20.00"],
    ["Change +5%", "Change 5%"],
    ["Discount 50%", "Discount 50"],
    ["1,000 items", "1.000 items"],
    ["€1.234,56", "€1,234.56"],
    ["Rate 0,5", "Rate 0.5"],
    ["Delta -5", "Delta 5"],
    ["Invoice INV-2024-001", "Invoice INV/2024/001"],
    ["Order #10045", "Order 10045"],
    ["Opens 10:30", "Opens 10.30"],
    ["Due 01/02/2026", "Due 01-02-2026"],
    ["Call +44 20 7946 0958", "Call 44 20 7946 0958"],
  ])("reports %s → %s as Changed, flagged numberChanged", (before, after) => {
    const rows = compare(before, after);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "changed", numberChanged: true });
    expect(rows[0].score).toBeLessThan(1);
  });

  it("flags numberChanged on pairs that were already Changed", () => {
    const [row] = compare("Price £9.99 monthly", "Price £9.98 monthly");
    expect(row).toMatchObject({ status: "changed", numberChanged: true });
  });

  it("leaves text-only edits unflagged", () => {
    const [row] = compare("Pro billed monthly", "Pro billed montly");
    expect(row.status).toBe("changed");
    expect(row.numberChanged).toBeFalsy();
  });

  it.each([
    ["spacing", "Total £ 10", "Total £10"],
    ["dash variant", "Delta −5", "Delta -5"],
    ["prose punctuation", "Save changes!", "Save changes"],
    ["case in a reference while ignoring case", "Ref inv-2024-001", "Ref INV-2024-001"],
  ])("keeps %s as Same", (_, before, after) => {
    const [row] = compare(before, after);
    expect(row.status).toBe("same");
    expect(row.numberChanged).toBeFalsy();
  });

  it("Ignore numbers wins: numeric edits stay Same and the check doesn't run", () => {
    const [row] = compare("Delta -5", "Delta 5", { ignoreNumbers: true });
    expect(row.status).toBe("same");
    expect(row.numberChanged).toBeFalsy();
  });

  it("turning Strict numbers off restores the earlier behaviour exactly", () => {
    const [row] = compare("Delta -5", "Delta 5", { strictNumbers: false });
    expect(row).toEqual(expect.objectContaining({ status: "same", score: 1 }));
    expect(row.numberChanged).toBeFalsy();
  });

  it("case inside a reference counts when case is not ignored", () => {
    const [row] = compare("Ref inv-2024-001", "Ref INV-2024-001", { ignoreCase: false });
    expect(row).toMatchObject({ status: "changed", numberChanged: true });
  });

  it("pixel verification still suppresses an OCR misread when the pixels are identical", () => {
    const [row] = compare("Delta -5", "Delta 5", {}, () => 0);
    expect(row).toMatchObject({ status: "same", pixelVerified: true });
  });

  it("pixel verification keeps a real numeric change", () => {
    const [row] = compare("Delta -5", "Delta 5", {}, () => 0.2);
    expect(row).toMatchObject({ status: "changed", numberChanged: true });
  });
});
