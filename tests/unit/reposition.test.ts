import { describe, expect, it } from "vitest";
import { compareText, DEFAULT_OPTIONS, matchType } from "@/lib/core/pipeline";
import type { OcrLine } from "@/lib/core/types";
import { word, SIZE } from "./helpers";

// REL-07 (ADR-0008): content reordered between rows is reported by position.

/** One OCR line per entry: [text, x, y]. */
const lines = (items: [string, number, number][]): OcrLine[] =>
  items.map(([text, x, y]) => text.split(" ").map((w, i) => word(w, x + i * 90, y)));

const compare = (before: [string, number, number][], after: [string, number, number][]) =>
  compareText({
    lines: { before: lines(before), after: lines(after) },
    sizes: { before: SIZE, after: SIZE },
    options: DEFAULT_OPTIONS,
  }).rows;

const differences = (rows: ReturnType<typeof compare>) =>
  rows
    .filter((row) => row.status !== "same")
    .map((row) => ({
      status: row.status,
      before: row.before?.text ?? null,
      after: row.after?.text ?? null,
      y: row.before?.y0 ?? row.after?.y0,
    }));

/** A pricing table: plan names in one column, prices in another, 80 px apart. */
const table = (prices: string[]): [string, number, number][] =>
  ["Basic", "Pro", "Team"].flatMap((plan, i): [string, number, number][] => [
    [plan, 100, 200 + i * 80],
    [prices[i], 700, 200 + i * 80],
  ]);

describe("reordered content (REL-07)", () => {
  // AC 4: the audit's finding A1.
  it("reports two prices swapped between rows as two changes, each at its row", () => {
    const rows = compare(
      table(["£10.00", "£20.00", "£30.00"]),
      table(["£20.00", "£10.00", "£30.00"]),
    );
    expect(differences(rows)).toEqual([
      { status: "changed", before: "£10.00", after: "£20.00", y: 200 },
      { status: "changed", before: "£20.00", after: "£10.00", y: 280 },
    ]);
    const changed = rows.filter((row) => row.status === "changed");
    expect(changed.every((row) => row.numberChanged)).toBe(true);
    expect(changed.map(matchType)).toEqual(["Matched by position", "Matched by position"]);
  });

  // AC 5.
  it("reports a single-column reorder per position", () => {
    const list = (names: string[]): [string, number, number][] =>
      names.map((name, i) => [name, 100, 200 + i * 80]);
    const rows = compare(list(["Alice", "Bruno", "Chandra"]), list(["Bruno", "Alice", "Chandra"]));
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Alice", after: "Bruno", y: 200 },
      { status: "changed", before: "Bruno", after: "Alice", y: 280 },
    ]);
  });

  it("handles a three-way rotation", () => {
    const rows = compare(
      table(["£10.00", "£20.00", "£30.00"]),
      table(["£30.00", "£10.00", "£20.00"]),
    );
    expect(differences(rows).map((d) => `${d.before} → ${d.after} @${d.y}`)).toEqual([
      "£10.00 → £30.00 @200",
      "£20.00 → £10.00 @280",
      "£30.00 → £20.00 @360",
    ]);
  });

  // AC 6: block moves keep today's results.
  it("leaves a removed row alone: rows below move up in order", () => {
    const before = table(["£10.00", "£20.00", "£30.00"]);
    const after = before
      .filter(([text]) => text !== "Pro" && text !== "£20.00")
      .map(([text, x, y]): [string, number, number] => [text, x, y > 280 ? y - 80 : y]);
    expect(differences(compare(before, after))).toEqual([
      { status: "removed", before: "Pro", after: null, y: 280 },
      { status: "removed", before: "£20.00", after: null, y: 280 },
    ]);
  });

  it("leaves an inserted row and a whole-page shift alone", () => {
    const before = table(["£10.00", "£20.00", "£30.00"]);
    const shifted = before.map(([text, x, y]): [string, number, number] => [text, x, y + 40]);
    expect(differences(compare(before, shifted))).toEqual([]);
    const inserted: [string, number, number][] = [
      ...before.map(([text, x, y]): [string, number, number] => [text, x, y >= 280 ? y + 80 : y]),
      ["Plus", 100, 280],
      ["£15.00", 700, 280],
    ];
    expect(differences(compare(before, inserted))).toEqual([
      { status: "added", before: null, after: "Plus", y: 280 },
      { status: "added", before: null, after: "£15.00", y: 280 },
    ]);
  });

  it("treats items in different columns as unordered: no inversion across columns", () => {
    // The label column moves down a little, the price column doesn't: no reorder.
    const before: [string, number, number][] = [
      ["Total", 100, 200],
      ["£10.00", 700, 210],
    ];
    const after: [string, number, number][] = [
      ["Total", 100, 230],
      ["£10.00", 700, 210],
    ];
    expect(differences(compare(before, after))).toEqual([]);
  });

  it("keeps an identical pair of values that swapped places as Same: the page looks the same", () => {
    const rows = compare(
      table(["£10.00", "£10.00", "£30.00"]),
      table(["£10.00", "£10.00", "£30.00"]),
    );
    expect(differences(rows)).toEqual([]);
  });

  // AC 2: a reordered item with no counterpart keeps its match and is marked.
  it("marks a reordered item with nothing at its old position", () => {
    // "£10.00" moves from row 1 to below row 3; row 1's price cell is now empty.
    const before = table(["£10.00", "£20.00", "£30.00"]);
    const after: [string, number, number][] = [
      ["Basic", 100, 200],
      ["Pro", 100, 280],
      ["£20.00", 700, 280],
      ["Team", 100, 360],
      ["£30.00", 700, 360],
      ["£10.00", 700, 440],
    ];
    const rows = compare(before, after);
    const moved = rows.find((row) => row.before?.text === "£10.00")!;
    expect(moved).toMatchObject({ status: "same", reordered: true });
    expect(moved.after?.y0).toBe(440);
  });
});
