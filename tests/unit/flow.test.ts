import { describe, expect, it } from "vitest";
import { compareText, DEFAULT_OPTIONS, matchType } from "@/lib/core/pipeline";
import type { OcrLine, Row, Size, Word } from "@/lib/core/types";

// ACC-08 (ADR-0010): the same text wrapped differently on each side (a narrow
// card against a full-width page, mobile against desktop) is matched as a
// flow of words, so line breaks no longer turn shared text into differences.

const LINE_HEIGHT = 30;
const LINE_PITCH = 50;

/** Lays out `text` like a browser: words left to right, wrapping at `width`. */
function paragraph(text: string, x: number, y: number, width: number, char = 10): OcrLine[] {
  const lines: OcrLine[] = [];
  let line: Word[] = [];
  let cursor = x;
  let top = y;
  for (const t of text.split(" ")) {
    const w = t.length * char;
    if (line.length && cursor + w > x + width) {
      lines.push(line);
      line = [];
      cursor = x;
      top += LINE_PITCH;
    }
    line.push({
      text: t,
      x0: cursor,
      y0: top,
      x1: cursor + w,
      y1: top + LINE_HEIGHT,
      confidence: 95,
    });
    cursor += w + char;
  }
  if (line.length) lines.push(line);
  return lines;
}

/** A page: three fixed labels (header, heading, footer) around one or more paragraphs. */
function layout(
  paragraphs: string[],
  { x, width, char = 10 }: { x: number; width: number; char?: number },
): OcrLine[] {
  const out: OcrLine[] = [
    ...paragraph("Northwind", x, 40, width, char),
    ...paragraph("Membership", x, 120, width, char),
  ];
  let y = 220;
  for (const text of paragraphs) {
    const lines = paragraph(text, x, y, width, char);
    out.push(...lines);
    y += lines.length * LINE_PITCH + 60;
  }
  out.push(...paragraph("Contact us", x, y + 40, width, char));
  return out;
}

const NARROW = { x: 100, width: 420 };
const WIDE = { x: 300, width: 1500, char: 12 };
const SIZES: { before: Size; after: Size } = {
  before: { width: 1400, height: 2400 },
  after: { width: 2600, height: 2400 },
};

const MEMBERSHIP =
  "Your library membership is active from 6 March 2024. Your library membership is active until 2 October 2028, subject to the borrowing rules below.";
const BORROWING =
  "You can also reserve items from any branch which is part of the county network your card is registered in. Reserved items must be collected within seven days.";

const compare = (before: OcrLine[], after: OcrLine[], sizes = SIZES, options = DEFAULT_OPTIONS) =>
  compareText({ lines: { before, after }, sizes, options }).rows;

const differences = (rows: Row[]) =>
  rows
    .filter((row) => row.status !== "same")
    .map((row) => ({
      status: row.status,
      before: row.before?.text ?? null,
      after: row.after?.text ?? null,
    }));

const words = (rows: Row[], side: "before" | "after") =>
  rows.flatMap((row) => row[side]?.words.map((w) => w.text) ?? []);

describe("text that wraps differently (ACC-08)", () => {
  it("matches a reflowed paragraph with no edits as Same, word for word", () => {
    const before = layout([MEMBERSHIP], NARROW);
    const after = layout([MEMBERSHIP], WIDE);
    const rows = compare(before, after);
    expect(differences(rows)).toEqual([]);
    // Every word on both sides is in a Same row: nothing left unexplained.
    expect(words(rows, "before")).toHaveLength(before.flat().length);
    expect(words(rows, "after")).toHaveLength(after.flat().length);
    expect(rows.some((row) => matchType(row) === "Matched in text flow")).toBe(true);
  });

  it("keeps every row on one line per side, so highlights stay word-sized", () => {
    const rows = compare(layout([MEMBERSHIP], NARROW), layout([MEMBERSHIP], WIDE));
    for (const row of rows)
      for (const item of [row.before, row.after])
        expect(new Set(item!.words.map((w) => w.y0)).size).toBe(1);
  });

  it("reports only the words that changed inside reflowed text", () => {
    const edited = MEMBERSHIP.replace("from 6 March", "from 1 March").replace(
      "until 2 October 2028",
      "until 1 January 2028",
    );
    const rows = compare(layout([MEMBERSHIP], NARROW), layout([edited], WIDE));
    expect(differences(rows)).toEqual([
      { status: "changed", before: "6", after: "1" },
      { status: "changed", before: "2 October", after: "1 January" },
    ]);
    expect(rows.filter((row) => row.status === "changed").every((row) => row.numberChanged)).toBe(
      true,
    );
  });

  it("reports a sentence added to reflowed text as Added, and nothing else", () => {
    const rows = compare(
      layout([MEMBERSHIP], NARROW),
      layout([`${MEMBERSHIP} Tell us if your address changes.`], WIDE),
    );
    const diff = differences(rows);
    expect(diff.every((d) => d.status === "added")).toBe(true);
    expect(diff.map((d) => d.after).join(" ")).toBe("Tell us if your address changes.");
  });

  it("reports a sentence missing from reflowed text as Removed, and nothing else", () => {
    const rows = compare(
      layout([`${BORROWING} Ask at the front desk for details.`], NARROW),
      layout([BORROWING], WIDE),
    );
    const diff = differences(rows);
    expect(diff.every((d) => d.status === "removed")).toBe(true);
    expect(diff.map((d) => d.before).join(" ")).toBe("Ask at the front desk for details.");
  });

  it("matches a section that moved, not only the longest common sequence", () => {
    const rows = compare(
      layout([MEMBERSHIP, BORROWING], NARROW),
      layout([BORROWING, MEMBERSHIP], WIDE),
    );
    expect(differences(rows)).toEqual([]);
  });

  it("gives the words that start a moved paragraph to that paragraph", () => {
    // The second and third paragraphs both start with "You can". A run must
    // not grow across a sentence end and take another paragraph's opening.
    const p = [
      "Your membership is active from 6 March 2024 and runs until 2 October 2028, subject to the borrowing rules below.",
      "You can borrow up to 14 items at a time. Items are lent for three weeks and can be renewed twice online or at any branch.",
      "You can also reserve items from any branch in the county network. Reserved items must be collected within seven days of the notice.",
    ];
    const rows = compare(
      layout([p[0], p[1], `${p[2]} Ask staff.`], NARROW),
      layout([p[1], p[0], p[2]], WIDE),
    );
    expect(differences(rows)).toEqual([{ status: "removed", before: "Ask staff.", after: null }]);
  });

  it("keeps a short whole sentence between matched sentences as Same", () => {
    const text = `${MEMBERSHIP} Fees apply. ${BORROWING}`;
    expect(differences(compare(layout([text], NARROW), layout([text], WIDE)))).toEqual([]);
  });

  it("does not match unrelated text on a short coincidence", () => {
    const rows = compare(
      layout(["Your billing address is on file."], NARROW),
      layout(["Add a delivery address before you order."], WIDE),
    );
    expect(rows.some((row) => row.status === "same" && /address/u.test(row.before!.text))).toBe(
      false,
    );
  });
});

describe("text that wraps the same way is unchanged by ACC-08", () => {
  const at = (text: string, x: number, y: number): OcrLine[] => paragraph(text, x, y, 1200);
  const page = (edit: string): OcrLine[] => [
    ...at("Northwind", 100, 40),
    ...at("Plan", 100, 200),
    ...at(edit, 600, 200),
    ...at("Help centre", 100, 400),
    ...at("Contact us", 100, 500),
  ];
  const SAME = { before: { width: 2000, height: 1000 }, after: { width: 2000, height: 1000 } };

  it("keeps an edited line as one Changed row with its whole text", () => {
    const rows = compare(page("Pro, billed monthly"), page("Pro, billed annually"), SAME);
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Pro, billed monthly", after: "Pro, billed annually" },
    ]);
  });

  it("still pairs an edit in place by position (ACC-01)", () => {
    const rows = compare(page("Account settings"), page("Profile settings"), SAME);
    expect(differences(rows)).toEqual([
      { status: "changed", before: "Account settings", after: "Profile settings" },
    ]);
  });
});

describe("position steps on different layouts", () => {
  it("does not pair unrelated text that lands on the same spot after scaling", () => {
    // Before is a narrow card, After a wide page: the anchors disagree on
    // position, so pairing by position (ACC-01) and reordering (REL-07) are off.
    const before = [...layout([MEMBERSHIP], NARROW), ...paragraph("Renew", 100, 900, 400)];
    const after = [...layout([MEMBERSHIP], WIDE), ...paragraph("Print", 186, 900, 400)];
    const rows = compare(before, after);
    expect(differences(rows)).toEqual([
      { status: "removed", before: "Renew", after: null },
      { status: "added", before: null, after: "Print" },
    ]);
  });
});
