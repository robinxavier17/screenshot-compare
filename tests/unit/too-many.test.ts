import { describe, expect, it } from "vitest";
import { compareText, DEFAULT_OPTIONS } from "@/lib/core/pipeline";
import type { OcrLine } from "@/lib/core/types";
import { htmlExporter, jsonExporter, markdownExporter, type ExportContext } from "@/lib/export";
import { resultCompleteness } from "@/store/derive";

// V2-01 (audit finding, reproduced): a comparison skipped because it is too
// large must never be reported as complete with no differences.

/** 1,001 one-word lines per side: over 1,000,000 candidate pairs. */
const page = (): OcrLine[] =>
  Array.from({ length: 1001 }, (_, i) => [
    { text: `item${i}`, x0: 10, y0: i * 30, x1: 80, y1: i * 30 + 20, confidence: 90 },
  ]);
const SIZE = { width: 1000, height: 31_000 };

describe("a comparison too large to run (V2-01)", () => {
  const result = compareText({
    lines: { before: page(), after: page() },
    sizes: { before: SIZE, after: SIZE },
    options: DEFAULT_OPTIONS,
  });
  const completeness = resultCompleteness(result, "ok");
  const ctx: ExportContext = {
    rows: result.rows,
    reviews: {},
    names: { before: "before.png", after: "after.png" },
    summary: { matched: "0% matched", pixelChange: null, ignoredRegions: 0 },
    completeness,
  };
  const NOTE = "The text was not compared";

  it("is skipped and recorded as incomplete", () => {
    expect(result.tooMany).toBe(true);
    expect(completeness).toMatchObject({ complete: false, textCompared: false });
  });

  it("JSON records that the text was not compared", () => {
    const json = JSON.parse(jsonExporter.build(ctx));
    expect(json.completeness).toMatchObject({ complete: false, textCompared: false });
  });

  it("the HTML report shows the banner and never says no differences were found", () => {
    const page = htmlExporter.build(ctx);
    expect(page).toContain("Incomplete comparison.");
    expect(page).toContain(NOTE);
    expect(page).toContain("<p>The text was not compared.</p>");
    expect(page).not.toContain("No differences found.");
  });

  it("Markdown shows the banner", () => {
    expect(markdownExporter.build(ctx)).toContain(`> **Incomplete comparison.** ${NOTE}`);
  });
});
