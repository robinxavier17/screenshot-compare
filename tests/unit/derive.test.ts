import { describe, expect, it } from "vitest";
import { reviewKey, type ComparisonResult } from "@/lib/core/pipeline";
import type { Row } from "@/lib/core/types";
import { completenessOf } from "@/lib/core/completeness";
import { buildGrid } from "@/lib/core/grid";
import {
  applyPixelLayer,
  filterRows,
  formatPixelChange,
  pixelLayerState,
  plural,
  statusLine,
  summarize,
} from "@/store/derive";
import { DIFFERENCES_ONLY } from "@/store/compare";
import { item } from "./helpers";

const same: Row = {
  before: item("o1", "Settings", 0, 0),
  after: item("n1", "Settings", 0, 0),
  status: "same",
  score: 1,
};
const changed: Row = {
  before: item("o2", "£9.99", 0, 50),
  after: item("n2", "£12.99", 0, 50),
  status: "changed",
  score: 0.7,
};
const removed: Row = {
  before: item("o3", "Beta", 0, 100),
  after: null,
  status: "removed",
  score: null,
};
const added: Row = {
  before: null,
  after: item("n4", "New badge", 0, 150),
  status: "added",
  score: null,
};
const rows = [same, changed, removed, added];
const result = (patch: Partial<ComparisonResult> = {}): ComparisonResult => ({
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
  ...patch,
});

describe("summarize", () => {
  it("counts statuses, distinct Before matches and review progress", () => {
    const summary = summarize(rows, {
      [reviewKey(changed)]: "bug",
      [reviewKey(added)]: "expected",
    });
    expect(summary).toEqual({
      // REL-02 + REL-03 added counts.visual and textDifferences; every other value is unchanged.
      counts: { same: 1, changed: 1, removed: 1, added: 1, visual: 0 },
      total: 3,
      found: 2,
      matched: 67,
      differences: 3,
      textDifferences: 3,
      reviewed: 2,
      expected: 1,
      bugs: 1,
    });
  });

  it("ignores review marks on Same rows and handles an empty result", () => {
    expect(summarize([same], { [reviewKey(same)]: "bug" }).bugs).toBe(0);
    expect(summarize([], {}).matched).toBe(0);
  });
});

// REL-02 + REL-03: Visual changes are reviewable but don't change the text metrics.
const visualRow: Row = {
  before: { ...item("visual-before-1", "", 600, 700), text: "" },
  after: { ...item("visual-after-1", "", 600, 700), text: "" },
  status: "visual",
  score: null,
  visual: "unread",
};

describe("summarize with Visual changes", () => {
  it("counts them as reviewable differences without touching the text match rate", () => {
    const base = summarize(rows, {});
    const withVisual = summarize([...rows, visualRow], { [reviewKey(visualRow)]: "bug" });
    expect(withVisual.counts.visual).toBe(1);
    expect(withVisual).toMatchObject({
      total: base.total,
      found: base.found,
      matched: base.matched,
      differences: base.differences + 1,
      textDifferences: base.differences,
      bugs: 1,
    });
  });
});

describe("filterRows", () => {
  const all = { changed: true, removed: true, added: true, visual: true, same: true };
  it("applies status, review and case-insensitive search filters together", () => {
    const reviews = { [reviewKey(changed)]: "bug" as const };
    expect(
      filterRows(rows, { statusFilter: DIFFERENCES_ONLY, reviewFilter: "all", search: "" }, {}),
    ).toEqual([changed, removed, added]);
    expect(
      filterRows(rows, { statusFilter: all, reviewFilter: "bug", search: "" }, reviews),
    ).toEqual([changed]);
    expect(
      filterRows(rows, { statusFilter: all, reviewFilter: "unreviewed", search: "" }, reviews),
    ).not.toContain(changed);
    expect(
      filterRows(rows, { statusFilter: all, reviewFilter: "all", search: "  BADGE " }, {}),
    ).toEqual([added]);
    // Search covers both sides of a changed pair.
    expect(
      filterRows(rows, { statusFilter: all, reviewFilter: "all", search: "12.99" }, {}),
    ).toEqual([changed]);
  });

  // REL-06, AC 9 (L3): Visual rows have no text, so search matches their label and kind.
  it("finds Visual changes by their label and kind", () => {
    const withVisual = [...rows, visualRow];
    const find = (search: string) =>
      filterRows(withVisual, { statusFilter: all, reviewFilter: "all", search }, {});
    expect(find("visual")).toEqual([visualRow]);
    expect(find("UNREAD")).toEqual([visualRow]);
    expect(find("same text")).toEqual([]);
    expect(find("badge")).toEqual([added]);
  });
});

describe("statusLine", () => {
  const summary = summarize(rows, {});
  const none = { before: null, after: null };

  it("reports progress per side while reading", () => {
    expect(statusLine("reading", "", { before: 0.5, after: null }, null, summary)).toEqual({
      text: "Reading text… Before 50%",
      tone: "info",
      busy: true,
    });
  });

  it("passes loading and error messages through", () => {
    expect(statusLine("loading", "Loading…", none, null, summary)).toMatchObject({ busy: true });
    expect(statusLine("error", "Boom", none, null, summary)).toEqual({
      text: "Boom",
      tone: "error",
      busy: false,
    });
  });

  it("summarises a ready result with correct plurals", () => {
    const text = statusLine("ready", "", none, result({ verified: 1, ignored: 2 }), summary).text;
    expect(text).toBe(
      "3 differences found. 1 OCR misread ignored (pixels identical). 2 text items in ignored regions.",
    );
    expect(
      statusLine("ready", "", none, result({ rows: [same] }), summarize([same], {})).text,
    ).toBe("No text differences found.");
  });

  it("flags oversized results as an error", () => {
    expect(statusLine("ready", "", none, result({ tooMany: true }), summary).tone).toBe("error");
  });

  // REL-01, AC 3. Replaces the old "No text found in one or both screenshots." info line,
  // which also hid the differences count.
  it("warns when a side had no text, naming it, and keeps the differences count", () => {
    const line = statusLine(
      "ready",
      "",
      none,
      result({ empty: true, emptySides: ["after"] }),
      summary,
      completenessOf(["after"], "ok"),
    );
    expect(line).toEqual({
      text: "3 differences found. No text was read from the After screenshot, so the text comparison is incomplete.",
      tone: "warning",
      busy: false,
    });
  });

  it("still warns about an empty side when no completeness record is passed", () => {
    const line = statusLine(
      "ready",
      "",
      none,
      result({ empty: true, emptySides: ["before", "after"] }),
      summary,
    );
    expect(line.tone).toBe("warning");
    expect(line.text).toContain("No text was read from either screenshot");
  });

  it("warns when the pixel comparison failed", () => {
    const line = statusLine("ready", "", none, result(), summary, completenessOf([], "failed"));
    expect(line.tone).toBe("warning");
    expect(line.text).toBe(
      "3 differences found. Pixel comparison failed, so visual changes were not checked.",
    );
  });

  it("never reads as a clean result when nothing differs but pixels were not checked", () => {
    const clean = result({ rows: [same] });
    const line = statusLine(
      "ready",
      "",
      none,
      clean,
      summarize([same], {}),
      completenessOf([], "failed"),
    );
    expect(line.text).toMatch(/^No text differences found\. Pixel comparison failed/);
    expect(line.tone).toBe("warning");
  });

  it("stays quiet while the pixel layer is still running, and when complete", () => {
    for (const pixels of ["pending", "ok"] as const) {
      const line = statusLine("ready", "", none, result(), summary, completenessOf([], pixels));
      expect(line).toEqual({ text: "3 differences found.", tone: "info", busy: false });
    }
  });

  // REL-03, AC 5: the headline separates text differences from visual changes.
  it("names text differences and visual changes separately", () => {
    const both = [...rows, visualRow];
    const line = statusLine(
      "ready",
      "",
      none,
      result({ rows: both }),
      summarize(both, {}),
      completenessOf([], "ok"),
    );
    expect(line.text).toBe("3 text differences and 1 visual change found.");
  });

  it("says when only visual changes were found", () => {
    const onlyVisual = [same, visualRow];
    const line = statusLine(
      "ready",
      "",
      none,
      result({ rows: onlyVisual }),
      summarize(onlyVisual, {}),
      completenessOf([], "ok"),
    );
    expect(line).toEqual({
      text: "No text differences found. 1 visual change found.",
      tone: "info",
      busy: false,
    });
  });

  it("says No differences only when the pixel layer finished and found nothing", () => {
    // REL-06, AC 4: "found nothing" now means a pixel share of exactly 0.
    const clean = result({
      rows: [same],
      pixelLayer: { ratio: 0, offset: 0, uncomparedBefore: null },
    });
    const cleanSummary = summarize([same], {});
    expect(statusLine("ready", "", none, clean, cleanSummary, completenessOf([], "ok")).text).toBe(
      "No differences found.",
    );
    // Still running: the text verdict only.
    expect(
      statusLine("ready", "", none, clean, cleanSummary, completenessOf([], "pending")).text,
    ).toBe("No text differences found.");
  });

  // REL-06, AC 4 (M2): changed pixels too small to list are not "No differences".
  it("never says No differences while any pixel changed", () => {
    const tiny = result({
      rows: [same],
      pixelLayer: { ratio: 0.00001, offset: 0, uncomparedBefore: null },
    });
    const line = statusLine(
      "ready",
      "",
      none,
      tiny,
      summarize([same], {}),
      completenessOf([], "ok"),
    );
    expect(line).toEqual({ text: "No text differences found.", tone: "info", busy: false });
  });

  // REL-06, AC 2 (H2): part of a taller Before was not compared.
  it("warns, and never says No differences, when part of Before was not compared", () => {
    const cropped = result({
      rows: [same],
      pixelLayer: { ratio: 0, offset: 0, uncomparedBefore: 150 },
    });
    const line = statusLine(
      "ready",
      "",
      none,
      cropped,
      summarize([same], {}),
      completenessOf([], "ok", null, 150),
    );
    expect(line).toEqual({
      text: "No text differences found. The Before screenshot is 150 px taller than After, so its bottom 150 px were not checked for visual changes.",
      tone: "warning",
      busy: false,
    });
  });

  it("warns when a shifted page meant visual changes were not checked", () => {
    const line = statusLine(
      "ready",
      "",
      none,
      result({ rows: [same], layoutShift: 40 }),
      summarize([same], {}),
      completenessOf([], "ok", 40),
    );
    expect(line).toEqual({
      text: "No text differences found. Content moved by about 40 px, so visual changes outside text were not checked.",
      tone: "warning",
      busy: false,
    });
  });

  it("falls back to the idle hint", () => {
    expect(statusLine("idle", "", none, null, summary).text).toBe(
      "Choose two screenshots, or try the example.",
    );
  });
});

describe("formatting", () => {
  it.each([
    [0, "Pixels identical"],
    [0.0004, "<0.1% of pixels changed"],
    [0.024, "2.4% of pixels changed"],
    [0.35, "35% of pixels changed"],
  ])("formatPixelChange(%s)", (ratio, text) => expect(formatPixelChange(ratio)).toBe(text));

  // REL-06, AC 1: an applied alignment is said, not hidden.
  it("formatPixelChange names an alignment offset", () => {
    expect(formatPixelChange(0, 1)).toBe("Pixels identical (aligned by 1 px)");
    expect(formatPixelChange(0.024, -2)).toBe("2.4% of pixels changed (aligned by 2 px)");
    expect(formatPixelChange(0.024, 0)).toBe("2.4% of pixels changed");
  });

  it("plural", () => {
    expect(plural(1, "bug")).toBe("1 bug");
    expect(plural(0, "bug")).toBe("0 bugs");
  });
});

describe("pixel layer state (REL-01, AC 2)", () => {
  const layer = {
    width: 1,
    height: 1,
    tint: new Uint8ClampedArray(4),
    ratio: 0,
    grid: buildGrid(new Uint8Array(1), 1, 1),
    offset: 0,
    croppedBefore: 0,
  };
  it("is ok for the current inputs, failed for a failure on them, pending otherwise", () => {
    expect(pixelLayerState("k1", { key: "k1", layer }, null)).toBe("ok");
    expect(pixelLayerState("k1", null, { key: "k1", message: "boom" })).toBe("failed");
    expect(pixelLayerState("k1", null, null)).toBe("pending");
    // Results or failures for older inputs don't count.
    expect(pixelLayerState("k2", { key: "k1", layer }, null)).toBe("pending");
    expect(pixelLayerState("k2", null, { key: "k1", message: "boom" })).toBe("pending");
  });
});

// REL-06, AC 10: the merge of the pixel layer into the result, formerly inside the
// useResult hook, is a pure function.
describe("applyPixelLayer", () => {
  /** A 500 × 500 layer for a 1000 px wide After and a 2000 px wide Before. */
  const layer = (patch: Record<string, unknown> = {}) => {
    const mask = new Uint8Array(500 * 500);
    for (let y = 50; y < 60; y++) mask.fill(1, y * 500 + 100, y * 500 + 150);
    return {
      width: 500,
      height: 500,
      tint: new Uint8ClampedArray(4),
      ratio: 0.01,
      grid: buildGrid(mask, 500, 500),
      offset: 0,
      croppedBefore: 0,
      ...patch,
    };
  };
  const sizes = { before: { width: 2000, height: 2000 }, after: { width: 1000, height: 1000 } };

  it("adds Visual rows mapped onto each screenshot and records the layer summary", () => {
    const out = applyPixelLayer(result({ rows: [same] }), layer(), sizes);
    const visual = out.rows.filter((row) => row.status === "visual");
    expect(visual).toHaveLength(1);
    expect(visual[0].after).toMatchObject({ x0: 200, y0: 100, x1: 300, y1: 120 });
    expect(visual[0].before).toMatchObject({ x0: 400, y0: 200, x1: 600, y1: 240 });
    expect(out.pixelLayer).toEqual({ ratio: 0.01, offset: 0, uncomparedBefore: null });
    expect(out.layoutShift).toBeNull();
  });

  it("converts the offset to After px and the cropped strip to Before px", () => {
    const out = applyPixelLayer(
      result({ rows: [same] }),
      layer({ offset: 2, croppedBefore: 10 }),
      sizes,
    );
    expect(out.pixelLayer).toEqual({ ratio: 0.01, offset: 4, uncomparedBefore: 40 });
    // The Before box is moved back by the offset (2 layer px = 8 Before px).
    expect(out.rows.find((row) => row.status === "visual")!.before).toMatchObject({ y0: 192 });
  });
});
