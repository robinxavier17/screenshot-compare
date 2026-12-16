import { describe, expect, it } from "vitest";
import { reviewKey } from "@/lib/core/pipeline";
import { completenessOf, incompletenessNotes } from "@/lib/core/completeness";
import type { Completeness, Row } from "@/lib/core/types";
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

// REL-01, AC 5: exports say when a comparison is incomplete.
// REL-06, AC 1: the alignment offset is recorded next to the pixel figure.
describe("pixel offset in exports", () => {
  it("JSON records summary.pixelOffset when the caller passes it", () => {
    const ctx = context();
    ctx.summary = {
      ...ctx.summary,
      pixelChange: "Pixels identical (aligned by 1 px)",
      pixelOffset: 1,
    };
    const data = JSON.parse(jsonExporter.build(ctx));
    expect(data.summary).toMatchObject({
      pixelChange: "Pixels identical (aligned by 1 px)",
      pixelOffset: 1,
    });
  });
});

describe("completeness in exports", () => {
  const incomplete = completenessOf(["after"], "failed");
  const withCompleteness = (completeness: Completeness | undefined) => ({
    ...context(),
    completeness,
  });

  it("JSON adds a completeness field and keeps every existing field", () => {
    const before = JSON.parse(jsonExporter.build(context()));
    const data = JSON.parse(jsonExporter.build(withCompleteness(incomplete)));
    expect(data.completeness).toEqual({
      complete: false,
      text: { before: "read", after: "empty" },
      pixels: "failed",
      layoutShift: null,
      uncomparedBefore: null,
      visualNotListed: 0,
      layoutsDiffer: false,
      textCompared: true,
    });
    // Every field that existed before is unchanged; only `completeness` differs.
    delete data.completeness;
    delete before.completeness;
    expect(data).toEqual(before);
  });

  it("JSON records null when completeness is unknown (older callers)", () => {
    expect(JSON.parse(jsonExporter.build(context())).completeness).toBeNull();
  });

  it("HTML and Markdown show every note when incomplete", () => {
    const notes = incompletenessNotes(incomplete);
    const page = htmlExporter.build(withCompleteness(incomplete));
    const markdown = markdownExporter.build(withCompleteness(incomplete));
    for (const note of notes) {
      expect(page).toContain(note);
      expect(markdown).toContain(note);
    }
    expect(page).toContain('class="incomplete"');
    expect(markdown).toContain("**Incomplete comparison.**");
  });

  it("HTML and Markdown add nothing when complete", () => {
    const complete = withCompleteness(completenessOf([], "ok"));
    expect(htmlExporter.build(complete)).toBe(htmlExporter.build(context()));
    expect(markdownExporter.build(complete)).toBe(markdownExporter.build(context()));
  });

  it("CSV is unchanged", () => {
    expect(csvExporter.build(withCompleteness(incomplete))).toBe(csvExporter.build(context()));
  });
});

// FR-103: the JSON export says which changes involve a number.
describe("numberChanged in the JSON export", () => {
  it("is true for flagged rows and false otherwise, alongside the existing fields", () => {
    const ctx = context();
    ctx.rows[1] = { ...ctx.rows[1], numberChanged: true };
    const data = JSON.parse(jsonExporter.build(ctx));
    expect(data.changes.map((c: { numberChanged: boolean }) => c.numberChanged)).toEqual([
      false,
      true,
      false,
    ]);
    expect(data.changes[1]).toMatchObject({ status: "changed", match: "Fuzzy", similarity: 0.9 });
  });
});

// REL-02 + REL-03: Visual changes in every export.
describe("Visual changes in exports", () => {
  const visual: Row = {
    before: { ...item("visual-before-1", "", 600, 700), text: "" },
    after: { ...item("visual-after-1", "", 600, 700), text: "" },
    status: "visual",
    score: null,
    visual: "unread",
  };
  const withVisual = () => ({ ...context(), rows: [...context().rows, visual] });

  it("JSON lists them in changes with status visual and their kind; text rows have visual: null", () => {
    const data = JSON.parse(jsonExporter.build(withVisual()));
    expect(data.changes[3]).toMatchObject({
      status: "visual",
      visual: { kind: "unread" },
      before: { text: "", box: { x: 600, y: 700 } },
    });
    expect(data.changes[0].visual).toBeNull();
  });

  it("CSV, Markdown and HTML label them Visual and say which kind", () => {
    const ctx = withVisual();
    // The kind goes where every row says how it was matched, not into the text columns.
    expect(csvExporter.build(ctx)).toContain('"Visual","","","","Unread change",""');
    expect(markdownExporter.build(ctx)).toContain("| Visual (Unread change) | — | — | — | — |");
    const page = htmlExporter.build(ctx);
    expect(page).toContain('<span class="badge">Visual</span>');
    expect(page).toContain("Pixels changed where no text was read");
  });
});

// REL-07, AC 8: rows re-paired by position say so wherever the match type is shown.
describe("rows matched by position in exports", () => {
  const swapped: Row = {
    before: item("b-price", "£10.00", 700, 200),
    after: item("a-price", "£20.00", 700, 200),
    status: "changed",
    score: 0.67,
    numberChanged: true,
    repositioned: true,
  };
  const ctx = () => ({ ...context(), rows: [swapped] });

  it("JSON, CSV, Markdown and HTML show the match type", () => {
    expect(JSON.parse(jsonExporter.build(ctx())).changes[0]).toMatchObject({
      status: "changed",
      match: "Matched by position",
      numberChanged: true,
    });
    expect(csvExporter.build(ctx())).toContain("Matched by position");
    // Markdown has no Match column: like "(regrouped)", it goes in the status cell.
    expect(markdownExporter.build(ctx())).toContain(
      "| Changed (matched by position) | £10.00 | £20.00 |",
    );
    expect(htmlExporter.build(ctx())).toContain("Matched by position");
  });
});
