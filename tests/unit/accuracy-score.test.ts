import { describe, expect, it } from "vitest";
import { score } from "../../benchmarks/accuracy/score.mjs";

const row = (status: string, before?: string, after?: string) => ({
  status,
  before: before === undefined ? null : { text: before },
  after: after === undefined ? null : { text: after },
});

describe("accuracy scoring", () => {
  it("counts an exact match by status and contained text, ignoring case and spacing", () => {
    const result = score(
      [{ status: "changed", before: "9.99", after: "12.99" }],
      [row("changed", "£9.99  per month", "£12.99 Per Month")],
    );
    expect(result).toMatchObject({
      expected: 1,
      found: 1,
      detected: 1,
      reported: 1,
      correct: 1,
      explained: 1,
    });
    expect(result.missed).toEqual([]);
    expect(result.falseAlarms).toEqual([]);
  });

  it("treats a Removed + Added pair as detected (lenient) but not found (strict)", () => {
    const result = score(
      [{ status: "changed", before: "Account settings", after: "Profile settings" }],
      [row("removed", "Account settings"), row("added", undefined, "Profile settings")],
    );
    expect(result).toMatchObject({ found: 0, detected: 1, correct: 0, explained: 2 });
    expect(result.falseAlarms).toHaveLength(2);
  });

  // ACC-01: a Changed row covering part of the labelled text gets the same
  // lenient credit as a Removed + Added pair covering the same parts.
  it("treats a Changed row over part of the label as detected (lenient) but not found (strict)", () => {
    const result = score(
      [{ status: "changed", before: "5 of 10", after: "7 of 10" }],
      [row("changed", "5", "7")],
    );
    expect(result).toMatchObject({ found: 0, detected: 1, correct: 0, explained: 1 });
    expect(result.falseAlarms).toHaveLength(1);
  });

  it("does not accept a Changed row whose sides are unrelated to the label", () => {
    const result = score(
      [{ status: "changed", before: "5 of 10", after: "7 of 10" }],
      [row("changed", "Pro", "Team")],
    );
    expect(result.detected).toBe(0);
  });

  it("does not accept a pair whose sides are unrelated to the label", () => {
    const result = score(
      [{ status: "changed", before: "Cancel", after: "Discard" }],
      [row("removed", "Cancel"), row("added", undefined, "Settings")],
    );
    expect(result.detected).toBe(0);
  });

  it("reports every unexplained row as a false alarm, including on a no-change control", () => {
    const result = score([], [row("added", undefined, "Cancel")]);
    expect(result).toMatchObject({ expected: 0, reported: 1, correct: 0, explained: 0 });
    expect(result.falseAlarms).toEqual([{ status: "added", before: null, after: "Cancel" }]);
  });

  it("lets one grouped row account for several labelled changes", () => {
    const result = score(
      [
        { status: "removed", before: "Email address" },
        { status: "removed", before: "alex@northwind.co" },
      ],
      [row("removed", "Email address alex@northwind.co")],
    );
    expect(result).toMatchObject({ found: 2, correct: 1 });
  });
});

// REL-02 + REL-03: Visual rows are scored separately from text changes.
describe("Visual rows in scoring", () => {
  it("are left out of text recall and precision", () => {
    const result = score(
      [{ status: "changed", before: "9.99", after: "12.99" }],
      [row("changed", "£9.99", "£12.99"), row("visual", "", "")],
    );
    expect(result).toMatchObject({ found: 1, reported: 1, correct: 1, visual: 1 });
    expect(result.falseAlarms).toEqual([]);
  });

  it("count Visual rows so cases can expect them, or expect none", () => {
    expect(score([], [row("visual", "", ""), row("visual", "", "")]).visual).toBe(2);
    expect(score([], []).visual).toBe(0);
  });
});
