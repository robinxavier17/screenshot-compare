import { describe, expect, it } from "vitest";
import type { Row, TextItem } from "@/lib/core/types";
import { buildLinkIndex, buildOverlay, linkedIds } from "@/lib/view/overlay";
import {
  ZOOMS,
  anchoredScroll,
  clampZoom,
  fitBoxZoom,
  fitWidthZoom,
  nextZoom,
  proportionalScroll,
} from "@/lib/view/zoom";
import { item } from "./helpers";

const row = (
  beforeItem: TextItem | null,
  afterItem: TextItem | null,
  status: Row["status"] = "changed",
): Row => ({
  before: beforeItem,
  after: afterItem,
  status,
  score: beforeItem && afterItem ? 0.8 : null,
});

describe("zoom", () => {
  it("steps through presets and clamps at the ends", () => {
    expect(nextZoom(1, 1)).toBe(1.25);
    expect(nextZoom(1, -1)).toBe(0.9);
    // From a non-preset zoom (after Fit), step to the neighbouring preset.
    expect(nextZoom(0.8, 1)).toBe(0.9);
    expect(nextZoom(0.8, -1)).toBe(0.75);
    expect(nextZoom(3, 1)).toBe(3);
    expect(nextZoom(0.1, -1)).toBe(0.1);
    expect(clampZoom(10)).toBe(ZOOMS.at(-1));
    expect(clampZoom(0)).toBeGreaterThan(0);
  });

  it("keeps the point under the pointer fixed when zooming", () => {
    // Pointer 100px into a viewport scrolled 300px: image point 400 at 1×
    // is image point 800 at 2×, so scroll must become 700.
    expect(anchoredScroll(300, 100, 1, 2)).toBe(700);
  });

  it("maps scroll positions proportionally and safely", () => {
    expect(proportionalScroll(50, 100, 400)).toBe(200);
    expect(proportionalScroll(500, 100, 400)).toBe(400);
    expect(proportionalScroll(10, 0, 400)).toBe(0);
  });

  it("fits width, leaving room for a scrollbar on tall images", () => {
    expect(fitWidthZoom(1000, 2000, { width: 2000, height: 1000 })).toBe(0.5);
    expect(fitWidthZoom(1000, 400, { width: 2000, height: 1000 })).toBeCloseTo(984 / 2000);
    // Capped on first open: a small screenshot is not blown up.
    expect(fitWidthZoom(1000, 1000, { width: 500, height: 200 })).toBe(2);
    expect(fitWidthZoom(1000, 1000, { width: 500, height: 200 }, { cap: true })).toBe(1);
  });

  it("fits a selection to 80% of the tighter dimension", () => {
    expect(fitBoxZoom(1000, 500, { x0: 0, y0: 0, x1: 400, y1: 100 })).toBe(2);
    expect(fitBoxZoom(1000, 500, { x0: 0, y0: 0, x1: 0, y1: 0 })).toBe(3);
  });
});

describe("overlay", () => {
  const before = item("o1", "Price £9.99", 200, 400, 400);
  const after = item("n1", "Price £12.99", 300, 800, 400);

  it("positions boxes as percentages of the image", () => {
    const [box] = buildOverlay([row(before, after)], "after", { width: 2000, height: 4000 });
    expect(box).toMatchObject({
      id: "n1",
      status: "changed",
      left: 15,
      top: 20,
      width: 20,
      height: 1,
    });
    expect(box.label).toMatch(/^After: Price £12.99, Changed/);
  });

  it("marks only the changed words of a changed row", () => {
    const words = (base: TextItem, texts: string[]): TextItem => ({
      ...base,
      words: texts.map((text, i) => ({
        text,
        x0: base.x0 + i * 200,
        x1: base.x0 + i * 200 + 150,
        y0: base.y0,
        y1: base.y1,
        confidence: 90,
      })),
    });
    const [box] = buildOverlay(
      [row(words(before, ["Price", "£9.99"]), words(after, ["Price", "£12.99"]))],
      "before",
      {
        width: 2000,
        height: 4000,
      },
    );
    expect(box.marks).toHaveLength(1);
    expect(box.marks[0].left).toBe(50);
  });

  it("emits each item once even when several rows share it", () => {
    const boxes = buildOverlay([row(before, after), row(before, item("n2", "Extra"))], "before", {
      width: 1000,
      height: 1000,
    });
    expect(boxes.map((b) => b.id)).toEqual(["o1"]);
  });
});

// UX-01: matching text is highlighted by how exactly it matched.
describe("match kind of Same highlights", () => {
  const same = (before: TextItem, after: TextItem, patch: Partial<Row> = {}): Row => ({
    before,
    after,
    status: "same",
    score: 1,
    ...patch,
  });
  const matchOf = (r: Row) =>
    buildOverlay([r], "after", { width: 1000, height: 1000 }).map((box) => box.match);

  it("marks identical text on both sides as an exact match", () => {
    expect(matchOf(same(item("b", "Save changes"), item("a", "Save changes")))).toEqual(["exact"]);
  });

  it("marks text equal only after the ignore options as equivalent", () => {
    // Letter case and punctuation differ; the options made them equal.
    expect(matchOf(same(item("b", "Log in"), item("a", "LOG IN!")))).toEqual(["equivalent"]);
  });

  it("marks a pair made Same by identical pixels as equivalent", () => {
    const verified = same(item("b", "£9.99"), item("a", "£9 .99"), { pixelVerified: true });
    expect(matchOf(verified)).toEqual(["equivalent"]);
  });

  it("gives differences no match kind", () => {
    const changed: Row = { ...row(item("b", "£9.99"), item("a", "£12.99")) };
    expect(matchOf(changed)).toEqual([undefined]);
  });
});

describe("link index", () => {
  it("joins items transitively across rows", () => {
    // o1 merged with n1 and n2; o3 is on its own.
    const rows = [
      row(item("o1", "a"), item("n1", "a")),
      row(item("o1", "a"), item("n2", "b")),
      row(item("o3", "c"), null, "removed"),
    ];
    const index = buildLinkIndex(rows);
    expect([...linkedIds(rows[1], index)].sort()).toEqual(["n1", "n2", "o1"]);
    expect([...linkedIds(rows[2], index)]).toEqual(["o3"]);
    expect(linkedIds(null, index).size).toBe(0);
  });

  it("handles long chains without deep recursion", () => {
    const rows = Array.from({ length: 50_000 }, (_, i) =>
      row(item(`o${i}`, "x"), item(`o${i + 1}`, "x")),
    );
    const index = buildLinkIndex(rows);
    expect(linkedIds(rows[0], index).size).toBe(50_001);
  });
});
