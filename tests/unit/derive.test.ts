import { describe, expect, it } from "vitest";
import { reviewKey, type ComparisonResult } from "@/lib/core/pipeline";
import type { Row } from "@/lib/core/types";
import { completenessOf } from "@/lib/core/completeness";
import {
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
  ...patch,
});

describe("summarize", () => {
  it("counts statuses, distinct Before matches and review progress", () => {
    const summary = summarize(rows, {
      [reviewKey(changed)]: "bug",
      [reviewKey(added)]: "expected",
    });
    expect(summary).toEqual({
      counts: { same: 1, changed: 1, removed: 1, added: 1 },
      total: 3,
      found: 2,
      matched: 67,
      differences: 3,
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

describe("filterRows", () => {
  const all = { changed: true, removed: true, added: true, same: true };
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

  it("plural", () => {
    expect(plural(1, "bug")).toBe("1 bug");
    expect(plural(0, "bug")).toBe("0 bugs");
  });
});

describe("pixel layer state (REL-01, AC 2)", () => {
  const layer = { width: 1, height: 1, tint: new Uint8ClampedArray(4), ratio: 0 };
  it("is ok for the current inputs, failed for a failure on them, pending otherwise", () => {
    expect(pixelLayerState("k1", { key: "k1", layer }, null)).toBe("ok");
    expect(pixelLayerState("k1", null, { key: "k1", message: "boom" })).toBe("failed");
    expect(pixelLayerState("k1", null, null)).toBe("pending");
    // Results or failures for older inputs don't count.
    expect(pixelLayerState("k2", { key: "k1", layer }, null)).toBe("pending");
    expect(pixelLayerState("k2", null, { key: "k1", message: "boom" })).toBe("pending");
  });
});
