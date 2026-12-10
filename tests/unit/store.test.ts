import { beforeEach, describe, expect, it } from "vitest";
import { reviewKey } from "@/lib/core/pipeline";
import type { Row } from "@/lib/core/types";
import { DIFFERENCES_ONLY, useCompareStore } from "@/store/compare";
import { item } from "./helpers";

const store = useCompareStore.getState;

describe("compare store", () => {
  beforeEach(() => store().reset());

  it("records, toggles and clears review decisions by stable key", () => {
    const row: Row = {
      before: item("o", "Total £9"),
      after: item("n", "Total £12"),
      status: "changed",
      score: 0.8,
    };
    store().setReview(row, "bug");
    expect(store().reviews[reviewKey(row)]).toBe("bug");
    store().setReview(row, "expected");
    expect(store().reviews[reviewKey(row)]).toBe("expected");
    store().setReview(row, null);
    expect(store().reviews).toEqual({});
  });

  it("switching to a single-viewer mode makes After active and leaves a Before focus", () => {
    store().setFocus("before");
    store().setView("swipe");
    expect(store()).toMatchObject({ view: "swipe", active: "after", focus: null });
    store().setView("side");
    expect(store().active).toBe("after");
  });

  it("linking zoom copies the active viewer's zoom to both", () => {
    store().setZoom("before", 1.5);
    store().setZoom("after", 0.5);
    store().setActive("before");
    store().toggleLinkedZoom();
    expect(store().zoom).toEqual({ before: 1.5, after: 1.5 });
    store().setZoom("after", 2);
    expect(store().zoom).toEqual({ before: 2, after: 2 });
  });

  it("filters toggle and reset to differences only", () => {
    store().toggleStatus("same");
    expect(store().statusFilter.same).toBe(true);
    store().setDifferencesOnly(true);
    expect(store().statusFilter).toEqual(DIFFERENCES_ONLY);
    store().setReviewFilter("bug");
    store().setSearch("price");
    store().reset();
    expect(store()).toMatchObject({
      reviewFilter: "all",
      search: "",
      statusFilter: DIFFERENCES_ONLY,
    });
  });

  it("adds and removes ignore regions", () => {
    store().addRegion({ id: "a", x: 0, y: 0, width: 0.5, height: 0.5 });
    store().addRegion({ id: "b", x: 0.5, y: 0.5, width: 0.5, height: 0.5 });
    store().removeRegion("a");
    expect(store().regions.map((r) => r.id)).toEqual(["b"]);
    store().clearRegions();
    expect(store().regions).toEqual([]);
  });

  it("commands and selection are one-shot counters", () => {
    const before = store().command.n;
    store().select("before-1:after-1");
    expect(store().command).toMatchObject({ n: before + 1, kind: "center" });
    store().select("before-2:after-2", false);
    expect(store().command.n).toBe(before + 1);
    store().sendCommand("fit-width", "after");
    expect(store().command).toMatchObject({ n: before + 2, kind: "fit-width", side: "after" });
  });

  it("compare without both screenshots explains what is missing", async () => {
    await store().compare();
    expect(store()).toMatchObject({
      phase: "error",
      message: "Choose both screenshots to compare.",
    });
  });

  it("unknown languages fall back to English", () => {
    store().setLanguage("xx");
    expect(store().language).toBe("eng");
    store().setLanguage("deu");
    expect(store().language).toBe("deu");
  });
});

describe("strict numbers option (FR-103)", () => {
  it("is on by default, can be turned off, and comes back on reset", () => {
    const store = useCompareStore.getState;
    expect(store().options.strictNumbers).toBe(true);
    store().setOptions({ strictNumbers: false });
    expect(store().options).toMatchObject({ strictNumbers: false, ignorePunctuation: true });
    store().reset();
    expect(store().options.strictNumbers).toBe(true);
  });
});

describe("layout", () => {
  beforeEach(() => store().reset());

  it("prefers stacked for wide screenshots and side by side for tall ones", async () => {
    const { preferredLayout } = await import("@/lib/core/types");
    expect(
      preferredLayout([
        { width: 2560, height: 1600 },
        { width: 2560, height: 1600 },
      ]),
    ).toBe("stacked");
    expect(
      preferredLayout([
        { width: 1170, height: 2532 },
        { width: 1170, height: 2532 },
      ]),
    ).toBe("side");
  });

  it("a view picked by the user is remembered until reset", () => {
    expect(store().layoutChosen).toBe(false);
    store().setView("side");
    expect(store().layoutChosen).toBe(true);
    store().reset();
    expect(store().layoutChosen).toBe(false);
  });
});
