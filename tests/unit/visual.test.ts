import { describe, expect, it } from "vitest";
import type { PixelRegion, Row, TextItem } from "@/lib/core/types";
import { matchType, withVisualChanges, type ComparisonResult } from "@/lib/core/pipeline";
import { classifyRegions, type LayerGeometry } from "@/lib/core/visual";
import { item } from "./helpers";

// Layer and images at the same scale unless a test says otherwise.
const GEOMETRY: LayerGeometry = { width: 1000, height: 1000, beforeScale: 1, afterScale: 1 };
const region = (x0: number, y0: number, x1: number, y1: number): PixelRegion => ({
  x0,
  y0,
  x1,
  y1,
  pixels: (x1 - x0) * (y1 - y0),
});
const at = (id: string, text: string, x0: number, y0: number, width = 100): TextItem =>
  item(id, text, x0, y0, width);
const same = (before: TextItem, after: TextItem): Row => ({
  before,
  after,
  status: "same",
  score: 1,
});

describe("classifyRegions (REL-02 + REL-03)", () => {
  it("lists nothing when there are no regions", () => {
    expect(classifyRegions([], [], GEOMETRY)).toEqual({ rows: [], layoutShift: null });
  });

  it("does not list a region that a text change already explains", () => {
    const changed: Row = {
      before: at("b1", "£9.99", 100, 100),
      after: at("a1", "£12.99", 100, 100),
      status: "changed",
      score: 0.8,
    };
    // Antialiasing can spill a few pixels past the OCR box.
    expect(classifyRegions([region(98, 98, 205, 142)], [changed], GEOMETRY).rows).toEqual([]);
  });

  it("does not list regions under removed or added text", () => {
    const removed: Row = {
      before: at("b1", "Postal", 100, 300),
      after: null,
      status: "removed",
      score: null,
    };
    const added: Row = {
      before: null,
      after: at("a1", "Phone", 100, 500),
      status: "added",
      score: null,
    };
    const regions = [region(100, 300, 200, 340), region(100, 500, 200, 540)];
    expect(classifyRegions(regions, [removed, added], GEOMETRY).rows).toEqual([]);
  });

  it("reports pixels that changed where no text was read as an unread Visual change", () => {
    const { rows } = classifyRegions([region(600, 700, 680, 730)], [], GEOMETRY);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "visual", visual: "unread", score: null });
    expect(matchType(rows[0])).toBe("Unread change");
    expect(rows[0].after).toMatchObject({ text: "", x0: 600, y0: 700, x1: 680, y1: 730 });
    expect(rows[0].before).toMatchObject({ text: "", x0: 600, y0: 700, x1: 680, y1: 730 });
  });

  it("reports pixels that changed under text that reads the same as a same-text Visual change", () => {
    const unchanged = same(at("b1", "Save changes", 100, 100), at("a1", "Save changes", 100, 100));
    const { rows } = classifyRegions([region(120, 105, 160, 135)], [unchanged], GEOMETRY);
    expect(rows).toEqual([expect.objectContaining({ status: "visual", visual: "same-text" })]);
    expect(matchType(rows[0])).toBe("Same text, pixels differ");
  });

  it("treats a moved Same row as explaining the pixels at both of its positions", () => {
    const moved = same(at("b1", "Team", 100, 100), at("a1", "Team", 400, 100));
    const regions = [region(100, 100, 200, 140), region(400, 100, 500, 140)];
    expect(classifyRegions(regions, [moved], GEOMETRY).rows).toEqual([]);
  });

  it("skips listing on a vertically shifted page and reports the shift instead", () => {
    const rows = [0, 1, 2, 3].map((i) =>
      same(
        at(`b${i}`, `Row ${i}`, 100, 100 + i * 100),
        at(`a${i}`, `Row ${i}`, 100, 140 + i * 100),
      ),
    );
    // A border that moved with the page: no text there.
    const result = classifyRegions(
      [region(0, 60, 1000, 62), region(0, 100, 1000, 102)],
      rows,
      GEOMETRY,
    );
    expect(result).toEqual({ rows: [], layoutShift: 40 });
  });

  it("needs a consistent shift: scattered moves don't count as a page shift", () => {
    const rows = [
      same(at("b0", "A", 100, 100), at("a0", "A", 100, 140)),
      same(at("b1", "B", 100, 300), at("a1", "B", 100, 300)),
      same(at("b2", "C", 100, 500), at("a2", "C", 100, 500)),
    ];
    expect(classifyRegions([region(700, 800, 760, 830)], rows, GEOMETRY).layoutShift).toBeNull();
  });

  it("maps boxes through the layer's scale for each screenshot", () => {
    // Layer at half the After width; Before twice as wide as After.
    const geometry: LayerGeometry = { width: 500, height: 500, beforeScale: 0.25, afterScale: 0.5 };
    const [row] = classifyRegions([region(100, 50, 150, 60)], [], geometry).rows;
    expect(row.after).toMatchObject({ x0: 200, y0: 100, x1: 300, y1: 120 });
    expect(row.before).toMatchObject({ x0: 400, y0: 200, x1: 600, y1: 240 });
  });

  it("gives each Visual change a stable id from its position, so reviews survive re-matching", () => {
    const first = classifyRegions([region(600, 700, 680, 730)], [], GEOMETRY).rows[0];
    const again = classifyRegions([region(600, 700, 680, 730)], [], GEOMETRY).rows[0];
    expect(first.after!.id).toBe(again.after!.id);
    expect(first.after!.id).not.toBe(first.before!.id);
  });
});

describe("withVisualChanges", () => {
  const base = (rows: Row[]): ComparisonResult => ({
    rows,
    verified: 0,
    ignored: 0,
    tooMany: false,
    empty: false,
    emptySides: [],
    layoutShift: null,
  });

  it("adds Visual rows in display order, after text changes and before Same", () => {
    const changed: Row = {
      before: at("b1", "£9.99", 100, 900),
      after: at("a1", "£12.99", 100, 900),
      status: "changed",
      score: 0.8,
    };
    const unchanged = same(at("b2", "Total", 100, 50), at("a2", "Total", 100, 50));
    const input = base([changed, unchanged]);
    const out = withVisualChanges(input, [region(600, 10, 640, 30)], GEOMETRY);
    expect(out.rows.map((r) => r.status)).toEqual(["changed", "visual", "same"]);
    expect(out.layoutShift).toBeNull();
    // Pure: the input result is not modified.
    expect(input.rows).toHaveLength(2);
  });

  it("is idempotent: Visual rows already present are replaced, not duplicated", () => {
    const once = withVisualChanges(base([]), [region(600, 10, 640, 30)], GEOMETRY);
    const twice = withVisualChanges(once, [region(600, 10, 640, 30)], GEOMETRY);
    expect(twice.rows).toEqual(once.rows);
  });

  it("records the page shift and lists no Visual rows when the page moved", () => {
    const moved = [100, 200, 300].map((y, i) =>
      same(at(`b${i}`, `Line ${i}`, 50, y), at(`a${i}`, `Line ${i}`, 50, y + 20)),
    );
    const out = withVisualChanges(base(moved), [region(600, 10, 640, 30)], GEOMETRY);
    expect(out.rows.some((r) => r.status === "visual")).toBe(false);
    expect(out.layoutShift).toBe(20);
  });
});
