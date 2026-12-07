import { describe, expect, it } from "vitest";
import { reviewKey } from "@/lib/core/pipeline";
import type { Row } from "@/lib/core/types";
import {
  EXPORTERS,
  csvExporter,
  htmlExporter,
  jsonExporter,
  markdownExporter,
  type ExportContext,
} from "@/lib/export";
import { item } from "./helpers";

function context(): ExportContext {
  const rows: Row[] = [
    { before: item("o0", "Postal address"), after: null, status: "removed", score: null },
    {
      before: item("o1", "Copyright 2019", 700, 1600),
      after: item("n1", "Copyright 2026", 800, 6000),
      status: "changed",
      score: 0.9,
    },
    { before: null, after: item("n2", "Phone number"), status: "added", score: null },
  ];
  return {
    rows,
    reviews: { [reviewKey(rows[1])]: "expected", [reviewKey(rows[0])]: "bug" },
    names: { before: "before.png", after: "after <v2>.png" },
    summary: { matched: "75% matched", pixelChange: "1.4% of pixels changed", ignoredRegions: 1 },
    crop: (side) => `data:image/png;base64,${side}`,
    generatedAt: new Date("2026-12-06T10:00:00Z"),
  };
}

describe("exporter registry", () => {
  it("has unique ids and a description for every format", () => {
    expect(new Set(EXPORTERS.map((exporter) => exporter.id)).size).toBe(EXPORTERS.length);
    expect(
      EXPORTERS.every(
        (exporter) => exporter.label && exporter.description && exporter.extension && exporter.mime,
      ),
    ).toBe(true);
  });
});

describe("markdown", () => {
  it("escapes HTML and table syntax and includes reviews", () => {
    const ctx = context();
    ctx.rows[2].after!.text = '<img src=x onerror="alert(1)"> | &';
    const md = markdownExporter.build(ctx);
    expect(md).toContain("| Removed | Postal address | — | — | Bug |");
    expect(md).toContain("| Changed | Copyright 2019 | Copyright 2026 | 90% | Expected |");
    expect(md).toContain("&lt;img");
    expect(md).toContain("\\|");
    expect(md).not.toContain("<img");
  });
});

describe("csv", () => {
  it("quotes cells, guards formulas and includes positions and reviews", () => {
    const ctx = context();
    ctx.rows[0].before!.text = '=HYPERLINK("x")';
    ctx.rows[2].after!.text = 'Say "hi", then go';
    const lines = csvExporter.build(ctx).split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      '"Status","Before","After","Similarity","Match","Review","Before box (x,y wxh)","After box (x,y wxh)"',
    );
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(lines[2]).toBe(
      '"Changed","Copyright 2019","Copyright 2026","90%","Fuzzy","Expected","700,1600 100x40","800,6000 100x40"',
    );
    expect(lines[3]).toContain('"Say ""hi"", then go"');
  });
});

describe("json", () => {
  it("is valid JSON with summary, reviews and boxes", () => {
    const data = JSON.parse(jsonExporter.build(context()));
    expect(data.generatedAt).toBe("2026-12-06T10:00:00.000Z");
    expect(data.changes).toHaveLength(3);
    expect(data.changes[1]).toMatchObject({
      status: "changed",
      review: "expected",
      before: { text: "Copyright 2019", box: { x: 700, y: 1600, width: 100, height: 40 } },
    });
    expect(data.changes[2].before).toBeNull();
  });
});

describe("html report", () => {
  it("is self-contained, escapes text and embeds crops and the word diff", () => {
    const ctx = context();
    ctx.rows[0].before!.text = "<script>alert(1)</script>";
    const page = htmlExporter.build(ctx);
    expect(page.startsWith("<!doctype html>")).toBe(true);
    expect(page).not.toMatch(/<script>alert/);
    expect(page).toContain("&lt;script&gt;");
    // A removed row has nothing on the After side.
    expect(page).toContain("No matching text");
    expect(page).toContain("after &lt;v2&gt;.png");
    expect(page).toContain('src="data:image/png;base64,before"');
    expect(page).toContain("<del>2019</del>");
    expect(page).toContain("<ins>2026</ins>");
    expect(page).toContain('class="review expected">Expected');
    expect(page).not.toMatch(/<(link|script)\b/);
  });
});
