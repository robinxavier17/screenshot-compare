import { describe, expect, it } from "vitest";
import { completenessOf, incompletenessNotes } from "@/lib/core/completeness";

describe("completeness record (REL-01, AC 1)", () => {
  it("is complete only when both sides were read and the pixel layer is ok", () => {
    expect(completenessOf([], "ok")).toEqual({
      complete: true,
      text: { before: "read", after: "read" },
      pixels: "ok",
      layoutShift: null,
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
    });
    expect(completenessOf([], "ok").layoutShift).toBeNull();
  });

  it("explains that visual changes were not checked, rounding the shift", () => {
    expect(incompletenessNotes(completenessOf([], "ok", -12.6))).toEqual([
      "Content moved by about 13 px, so visual changes outside text were not checked.",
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
