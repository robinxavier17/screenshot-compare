import { describe, expect, it } from "vitest";
import { compareText, DEFAULT_OPTIONS, matchType } from "@/lib/core/pipeline";
import type { OcrLine } from "@/lib/core/types";
import { word, SIZE } from "./helpers";

// ACC-01 (ADR-0009): an edit in place is reported as one Changed row, even when
// the two texts are too different for the similarity threshold.

/** One OCR line per entry: [text, x, y]. Words are 100 px wide, 90 px apart. */
const lines = (items: [string, number, number][]): OcrLine[] =>
  items.map(([text, x, y]) => text.split(" ").map((w, i) => word(w, x + i * 90, y)));

type Entry = [string, number, number];

const compare = (before: Entry[], after: Entry[], options = DEFAULT_OPTIONS) =>
  compareText({
    lines: { before: lines(before), after: lines(after) },
    sizes: { before: SIZE, after: SIZE },
    options,
  }).rows;

const differences = (rows: ReturnType<typeof compare>) =>
  rows
    .filter((row) => row.status !== "same")
    .map((row) => ({
      status: row.status,
      before: row.before?.text ?? null,
      after: row.after?.text ?? null,
    }));

/** Unchanged text around the edit, so the page has matched anchors. */
const frame = (y: number): Entry[] => [
  ["Northwind", 100, 100],
  ["Help centre", 100, y],
];

describe("position-aware matching (ACC-01)", () => {
  // AC 1 and 5: the corpus case edit-title.
  it("reports an in-place edit below the threshold as one Changed row", () => {
    const rows = compare(
      [...frame(800), ["Account settings", 100, 300]],
      [...frame(800), ["Profile settings", 100, 300]],
    );
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Account settings", after: "Profile settings" },
    ]);
    const changed = rows.find((row) => row.status === "changed")!;
    expect(matchType(changed)).toBe("Matched by position");
  });

  it("pairs a short value replaced in place", () => {
    const rows = compare(
      [...frame(800), ["Plan", 100, 300], ["5", 700, 300]],
      [...frame(800), ["Plan", 100, 300], ["7", 700, 300]],
    );
    expect(differences(rows)).toEqual([{ status: "changed", before: "5", after: "7" }]);
  });

  // AC 3.
  it("keeps a removal and an addition side by side on one line apart", () => {
    const rows = compare(
      [...frame(800), ["Export", 100, 300]],
      [...frame(800), ["Import", 1200, 300]],
    );
    expect(differences(rows)).toEqual([
      { status: "removed", before: "Export", after: null },
      { status: "added", before: null, after: "Import" },
    ]);
  });

  it("keeps text that moved to another line and changed apart", () => {
    const rows = compare(
      [...frame(1200), ["Account settings", 100, 300]],
      [...frame(1200), ["Profile settings", 100, 700]],
    );
    expect(differences(rows).map((d) => d.status)).toEqual(["removed", "added"]);
  });

  // AC 4: an inserted banner pushes the edited title down by 80 px.
  it("compares content below an insertion at its shifted position", () => {
    const rows = compare(
      [
        ["Northwind", 100, 100],
        ["Account settings", 100, 300],
        ["Help centre", 100, 500],
      ],
      [
        ["Northwind", 100, 100],
        ["Maintenance tonight", 100, 300],
        ["Profile settings", 100, 380],
        ["Help centre", 100, 580],
      ],
    );
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Account settings", after: "Profile settings" },
      { status: "added", before: null, after: "Maintenance tonight" },
    ]);
  });

  // AC 2: "Profile" covers more of the old title than "Preferences" does.
  it("pairs each item once, largest overlap first", () => {
    const rows = compare(
      [...frame(800), ["Account settings", 100, 300]],
      [...frame(800), ["Profile", 100, 300], ["Preferences", 240, 300]],
    );
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Account settings", after: "Profile" },
      { status: "added", before: null, after: "Preferences" },
    ]);
  });

  // AC 6.
  it("is off for Exact whole lines", () => {
    const rows = compare(
      [...frame(800), ["Account settings", 100, 300]],
      [...frame(800), ["Profile settings", 100, 300]],
      { ...DEFAULT_OPTIONS, mode: "exact-lines" },
    );
    expect(differences(rows).map((d) => d.status)).toEqual(["removed", "added"]);
  });

  it("leaves text that matched by similarity alone", () => {
    const rows = compare(
      [...frame(800), ["billed monthly", 100, 300]],
      [...frame(800), ["billed monthly!", 100, 300]],
    );
    expect(differences(rows)).toEqual([]);
  });
});
