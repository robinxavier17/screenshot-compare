import { describe, expect, it } from "vitest";
import { completenessOf, incompletenessNotes } from "@/lib/core/completeness";

describe("completeness record (REL-01, AC 1)", () => {
  it("is complete only when both sides were read and the pixel layer is ok", () => {
    expect(completenessOf([], "ok")).toEqual({
      complete: true,
      text: { before: "read", after: "read" },
      pixels: "ok",
      layoutShift: null,
      uncomparedBefore: null,
      visualNotListed: 0,
      layoutsDiffer: false,
      textCompared: true,
    });
    expect(completenessOf([], "pending").complete).toBe(false);
    expect(completenessOf([], "failed").complete).toBe(false);
    expect(completenessOf(["before"], "ok")).toMatchObject({
      complete: false,
      text: { before: "empty", after: "read" },
    });
    expect(completenessOf(["before", "after"], "ok").text).toEqual({
      before: "empty",
      after: "empty",
    });
  });
});

describe("layout shift (REL-02 + REL-03, AC 3)", () => {
  it("makes the result incomplete and is recorded in pixels", () => {
    expect(completenessOf([], "ok", 40)).toEqual({
      complete: false,
      text: { before: "read", after: "read" },
      pixels: "ok",
      layoutShift: 40,
      uncomparedBefore: null,
      visualNotListed: 0,
      layoutsDiffer: false,
      textCompared: true,
    });
    expect(completenessOf([], "ok").layoutShift).toBeNull();
  });

  it("explains that visual changes were not checked, rounding the shift", () => {
    expect(incompletenessNotes(completenessOf([], "ok", -12.6))).toEqual([
      "Content moved by about 13 px, so visual changes outside text were not checked.",
    ]);
  });
});

// REL-06, AC 2 and AC 8.
describe("uncompared Before strip and unlisted Visual changes (REL-06)", () => {
  it("make the result incomplete", () => {
    expect(completenessOf([], "ok", null, 150)).toMatchObject({
      complete: false,
      uncomparedBefore: 150,
    });
    expect(completenessOf([], "ok", null, null, 12)).toMatchObject({
      complete: false,
      visualNotListed: 12,
    });
  });

  it("explain what was not checked or not listed", () => {
    expect(incompletenessNotes(completenessOf([], "ok", null, 149.6))).toEqual([
      "The Before screenshot is 150 px taller than After, so its bottom 150 px were not checked for visual changes.",
    ]);
    expect(incompletenessNotes(completenessOf([], "ok", null, null, 1))).toEqual([
      "1 more visual change was not listed.",
    ]);
    expect(incompletenessNotes(completenessOf([], "ok", null, null, 12))).toEqual([
      "12 more visual changes were not listed.",
    ]);
  });
});

describe("incompleteness notes", () => {
  it("say nothing for a complete result", () => {
    expect(incompletenessNotes(completenessOf([], "ok"))).toEqual([]);
  });

  it("name the empty side, or both", () => {
    expect(incompletenessNotes(completenessOf(["before"], "ok"))).toEqual([
      "No text was read from the Before screenshot, so the text comparison is incomplete.",
    ]);
    expect(incompletenessNotes(completenessOf(["after"], "ok"))).toEqual([
      "No text was read from the After screenshot, so the text comparison is incomplete.",
    ]);
    expect(incompletenessNotes(completenessOf(["before", "after"], "ok"))).toEqual([
      "No text was read from either screenshot, so the text comparison is incomplete.",
    ]);
  });

  it("report a failed or unfinished pixel layer", () => {
    expect(incompletenessNotes(completenessOf([], "failed"))).toEqual([
      "Pixel comparison failed, so visual changes were not checked.",
    ]);
    expect(incompletenessNotes(completenessOf([], "pending"))).toEqual([
      "The pixel comparison had not finished, so visual changes were not checked.",
    ]);
  });

  it("list text problems before pixel problems", () => {
    expect(incompletenessNotes(completenessOf(["after"], "failed"))).toHaveLength(2);
    expect(incompletenessNotes(completenessOf(["after"], "failed"))[1]).toMatch(/^Pixel/);
  });
});

describe("different layouts (ACC-08)", () => {
  it("makes the result incomplete and explains how the text was compared", () => {
    const record = completenessOf([], "ok", null, null, 0, true);
    expect(record).toMatchObject({ complete: false, layoutsDiffer: true });
    expect(incompletenessNotes(record)).toEqual([
      "The screenshots have different layouts, so text was compared as a flow of words and visual changes outside text were not checked.",
    ]);
    expect(completenessOf([], "ok").layoutsDiffer).toBe(false);
  });
});

describe("comparison too large to run (V2-01)", () => {
  it("makes the result incomplete and says the text was not compared", () => {
    const record = completenessOf([], "ok", null, null, 0, false, false);
    expect(record).toMatchObject({ complete: false, textCompared: false });
    expect(incompletenessNotes(record)).toEqual([
      "The text was not compared: there were too many text elements (over one million pairs). Try Whole lines or a smaller screenshot.",
    ]);
  });
});
