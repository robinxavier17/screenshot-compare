import { describe, expect, it } from "vitest";
import { reviewKey, type ComparisonResult } from "@/lib/core/pipeline";
import type { Row } from "@/lib/core/types";
import { filterRows, formatPixelChange, plural, statusLine, summarize } from "@/store/derive";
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

  it("flags oversized and empty results", () => {
    expect(statusLine("ready", "", none, result({ tooMany: true }), summary).tone).toBe("error");
    expect(statusLine("ready", "", none, result({ empty: true }), summary).text).toMatch(
      /No text found/,
    );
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
