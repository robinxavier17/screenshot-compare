import { describe, expect, it } from "vitest";
import type { Row, TextItem } from "@/lib/core/types";
import { buildGrid, type ChangeGrid } from "@/lib/core/grid";
import { matchType, withVisualChanges, type ComparisonResult } from "@/lib/core/pipeline";
import { classifyChanges, MAX_VISUAL_ROWS, type LayerGeometry } from "@/lib/core/visual";
import { item } from "./helpers";

// Layer and images at the same scale unless a test says otherwise.
const GEOMETRY: LayerGeometry = { width: 1000, height: 1000, beforeScale: 1, afterScale: 1 };
type Rect = [number, number, number, number];
const region = (x0: number, y0: number, x1: number, y1: number): Rect => [x0, y0, x1, y1];
/**
 * REL-06: the pixel layer now delivers a change grid rather than finished
 * regions, so these tests fill the given rectangles into a 1000 × 1000 grid.
 */
const changes = (...rects: Rect[]): ChangeGrid => {
  const mask = new Uint8Array(1000 * 1000);
  for (const [x0, y0, x1, y1] of rects)
    for (let y = y0; y < y1; y++) mask.fill(1, y * 1000 + x0, y * 1000 + x1);
  return buildGrid(mask, 1000, 1000);
};
const at = (id: string, text: string, x0: number, y0: number, width = 100): TextItem =>
  item(id, text, x0, y0, width);
const same = (before: TextItem, after: TextItem): Row => ({
  before,
  after,
  status: "same",
  score: 1,
});

describe("classifyChanges (REL-02 + REL-03, REL-06)", () => {
  it("lists nothing when there are no regions", () => {
    expect(classifyChanges(changes(), [], GEOMETRY)).toEqual({
      rows: [],
      layoutShift: null,
      notListed: 0,
    });
  });

  it("does not list a region that a text change already explains", () => {
    const changed: Row = {
      before: at("b1", "£9.99", 100, 100),
      after: at("a1", "£12.99", 100, 100),
      status: "changed",
      score: 0.8,
    };
    // Antialiasing can spill a few pixels past the OCR box.
    expect(classifyChanges(changes(region(98, 98, 205, 142)), [changed], GEOMETRY).rows).toEqual(
      [],
    );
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
    const regions = changes(region(100, 300, 200, 340), region(100, 500, 200, 540));
    expect(classifyChanges(regions, [removed, added], GEOMETRY).rows).toEqual([]);
  });

  it("reports pixels that changed where no text was read as an unread Visual change", () => {
    const { rows } = classifyChanges(changes(region(600, 700, 680, 730)), [], GEOMETRY);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "visual", visual: "unread", score: null });
    expect(matchType(rows[0])).toBe("Unread change");
    expect(rows[0].after).toMatchObject({ text: "", x0: 600, y0: 700, x1: 680, y1: 730 });
    expect(rows[0].before).toMatchObject({ text: "", x0: 600, y0: 700, x1: 680, y1: 730 });
  });

  it("reports pixels that changed under text that reads the same as a same-text Visual change", () => {
    const unchanged = same(at("b1", "Save changes", 100, 100), at("a1", "Save changes", 100, 100));
    const { rows } = classifyChanges(changes(region(120, 105, 160, 135)), [unchanged], GEOMETRY);
    expect(rows).toEqual([expect.objectContaining({ status: "visual", visual: "same-text" })]);
    expect(matchType(rows[0])).toBe("Same text, pixels differ");
  });

  it("treats a moved Same row as explaining the pixels at both of its positions", () => {
    const moved = same(at("b1", "Team", 100, 100), at("a1", "Team", 400, 100));
    const regions = changes(region(100, 100, 200, 140), region(400, 100, 500, 140));
    expect(classifyChanges(regions, [moved], GEOMETRY).rows).toEqual([]);
  });

  it("skips listing on a vertically shifted page and reports the shift instead", () => {
    const rows = [0, 1, 2, 3].map((i) =>
      same(
        at(`b${i}`, `Row ${i}`, 100, 100 + i * 100),
        at(`a${i}`, `Row ${i}`, 100, 140 + i * 100),
      ),
    );
    // A border that moved with the page: no text there.
    const result = classifyChanges(
      changes(region(0, 60, 1000, 62), region(0, 100, 1000, 102)),
      rows,
      GEOMETRY,
    );
    expect(result).toEqual({ rows: [], layoutShift: 40, notListed: 0 });
  });

  it("needs a consistent shift: scattered moves don't count as a page shift", () => {
    const rows = [
      same(at("b0", "A", 100, 100), at("a0", "A", 100, 140)),
      same(at("b1", "B", 100, 300), at("a1", "B", 100, 300)),
      same(at("b2", "C", 100, 500), at("a2", "C", 100, 500)),
    ];
    expect(
      classifyChanges(changes(region(700, 800, 760, 830)), rows, GEOMETRY).layoutShift,
    ).toBeNull();
  });

  it("maps boxes through the layer's scale for each screenshot", () => {
    // Layer at half the After width; Before twice as wide as After.
    const geometry: LayerGeometry = { width: 500, height: 500, beforeScale: 0.25, afterScale: 0.5 };
    const [row] = classifyChanges(changes(region(100, 50, 150, 60)), [], geometry).rows;
    expect(row.after).toMatchObject({ x0: 200, y0: 100, x1: 300, y1: 120 });
    expect(row.before).toMatchObject({ x0: 400, y0: 200, x1: 600, y1: 240 });
  });

  it("gives each Visual change a stable id from its position, so reviews survive re-matching", () => {
    const first = classifyChanges(changes(region(600, 700, 680, 730)), [], GEOMETRY).rows[0];
    const again = classifyChanges(changes(region(600, 700, 680, 730)), [], GEOMETRY).rows[0];
    expect(first.after!.id).toBe(again.after!.id);
    expect(first.after!.id).not.toBe(first.before!.id);
  });
});

// REL-06: fixes from the independent review.
describe("classifyChanges after the review (REL-06)", () => {
  const price: Row = {
    before: at("b1", "£9.99", 100, 100),
    after: at("a1", "£12.99", 100, 100),
    status: "changed",
    score: 0.8,
  };

  // AC 5 (M3): a text change explains only the cells it covers.
  it("lists an icon that changed 6 px from a changed price", () => {
    const { rows } = classifyChanges(
      changes(region(102, 105, 198, 135), region(206, 105, 220, 135)),
      [price],
      GEOMETRY,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "visual", visual: "unread" });
    expect(rows[0].after!.x0).toBeGreaterThanOrEqual(206);
    expect(rows[0].after!.x1).toBe(220);
  });

  it("lists a card background that changed around a changed price", () => {
    const { rows } = classifyChanges(changes(region(50, 50, 400, 300)), [price], GEOMETRY);
    expect(rows).toHaveLength(1);
    expect(rows[0].after).toMatchObject({ x0: 50, y0: 50, x1: 400, y1: 300 });
  });

  // AC 1 (H1): rows are compared to the layer at its alignment offset.
  it("treats a Same row that moved by exactly the layer offset as not moved", () => {
    const nudged = same(at("b1", "Save", 100, 100), at("a1", "Save", 100, 103));
    const grid = changes(region(120, 110, 160, 130));
    // Without the offset, a 3 px move counts as moved and explains the change.
    expect(classifyChanges(grid, [nudged], GEOMETRY).rows).toEqual([]);
    expect(classifyChanges(grid, [nudged], { ...GEOMETRY, offset: 3 }).rows).toEqual([
      expect.objectContaining({ status: "visual", visual: "same-text" }),
    ]);
  });

  it("places a Visual change's Before box back by the layer offset", () => {
    const [row] = classifyChanges(changes(region(600, 200, 640, 220)), [], {
      ...GEOMETRY,
      offset: 2,
    }).rows;
    expect(row.after).toMatchObject({ y0: 200, y1: 220 });
    expect(row.before).toMatchObject({ y0: 198, y1: 218 });
  });

  it("detects a page shift on what remains after the offset, and reports the whole move", () => {
    const moved = (by: number) =>
      [0, 1, 2, 3].map((i) =>
        same(
          at(`b${i}`, `Row ${i}`, 100, 100 + i * 100),
          at(`a${i}`, `Row ${i}`, 100, 100 + by + i * 100),
        ),
      );
    const grid = changes(region(700, 800, 760, 830));
    // Rows moved by exactly the offset: no shift, so the change is listed.
    const aligned = classifyChanges(grid, moved(3), { ...GEOMETRY, offset: 3 });
    expect(aligned.layoutShift).toBeNull();
    expect(aligned.rows).toHaveLength(1);
    // A real 40 px move with a 3 px offset is still a 40 px move.
    expect(classifyChanges(grid, moved(40), { ...GEOMETRY, offset: 3 }).layoutShift).toBe(40);
  });

  // AC 8 (L2): the list is bounded, keeping the largest changes.
  it(`lists at most ${MAX_VISUAL_ROWS} Visual changes, the largest, and counts the rest`, () => {
    const rects: Rect[] = [];
    for (let i = 0; i < MAX_VISUAL_ROWS + 50; i++) {
      const x = (i % 40) * 24;
      const y = Math.floor(i / 40) * 24;
      // The first 50 are small (4 px), the rest larger (9 px).
      rects.push(i < 50 ? region(x, y, x + 2, y + 2) : region(x, y, x + 3, y + 3));
    }
    const result = classifyChanges(changes(...rects), [], GEOMETRY);
    expect(result.rows).toHaveLength(MAX_VISUAL_ROWS);
    expect(result.notListed).toBe(50);
    expect(result.rows.every((row) => row.after!.x1 - row.after!.x0 === 3)).toBe(true);
    // Still in display order.
    const ys = result.rows.map((row) => row.after!.y0);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });
});

// REL-07, AC 3: a reordered Same row no longer explains the pixels under it.
describe("reordered rows (REL-07)", () => {
  it("lists the pixel change of a reordered Same row instead of explaining it", () => {
    const moved = same(at("b1", "£10.00", 700, 200), at("a1", "£10.00", 700, 440));
    const grid = changes(region(702, 205, 790, 235), region(702, 445, 790, 475));
    expect(classifyChanges(grid, [moved], GEOMETRY).rows).toEqual([]);
    const rows = classifyChanges(grid, [{ ...moved, reordered: true }], GEOMETRY).rows;
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.status === "visual")).toBe(true);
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
    visualNotListed: 0,
    pixelLayer: null,
    layout: "aligned",
  });

  // ACC-08: pixels of two different layouts say nothing about changes.
  it("lists no Visual rows when the layouts differ", () => {
    const input = { ...base([]), layout: "reflowed" as const };
    const out = withVisualChanges(input, changes(region(600, 10, 640, 30)), GEOMETRY);
    expect(out.rows).toEqual([]);
    expect(out.visualNotListed).toBe(0);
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
    const out = withVisualChanges(input, changes(region(600, 10, 640, 30)), GEOMETRY);
    expect(out.rows.map((r) => r.status)).toEqual(["changed", "visual", "same"]);
    expect(out.layoutShift).toBeNull();
    // Pure: the input result is not modified.
    expect(input.rows).toHaveLength(2);
  });

  it("is idempotent: Visual rows already present are replaced, not duplicated", () => {
    const once = withVisualChanges(base([]), changes(region(600, 10, 640, 30)), GEOMETRY);
    const twice = withVisualChanges(once, changes(region(600, 10, 640, 30)), GEOMETRY);
    expect(twice.rows).toEqual(once.rows);
  });

  it("passes on the number of Visual changes not listed", () => {
    const rects: Rect[] = [];
    for (let i = 0; i < MAX_VISUAL_ROWS + 3; i++)
      rects.push(
        region(
          (i % 40) * 24,
          Math.floor(i / 40) * 24,
          (i % 40) * 24 + 3,
          Math.floor(i / 40) * 24 + 3,
        ),
      );
    expect(withVisualChanges(base([]), changes(...rects), GEOMETRY).visualNotListed).toBe(3);
  });

  it("records the page shift and lists no Visual rows when the page moved", () => {
    const moved = [100, 200, 300].map((y, i) =>
      same(at(`b${i}`, `Line ${i}`, 50, y), at(`a${i}`, `Line ${i}`, 50, y + 20)),
    );
    const out = withVisualChanges(base(moved), changes(region(600, 10, 640, 30)), GEOMETRY);
    expect(out.rows.some((r) => r.status === "visual")).toBe(false);
    expect(out.layoutShift).toBe(20);
  });
});
