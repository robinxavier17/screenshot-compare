import { afterEach, describe, expect, it, vi } from "vitest";
import { numericSignature } from "@/lib/core/numeric";
import { compareText, DEFAULT_OPTIONS } from "@/lib/core/pipeline";
import { normalize } from "@/lib/core/text";
import type { OcrLine } from "@/lib/core/types";
import { extractLines } from "@/lib/ocr/extract";

// V2-04: combining marks (Hindi and Malayalam vowel signs, accents) are part
// of words, canonically equivalent text is equal, and results do not depend
// on the machine's locale.

const DEFAULTS = { ignoreCase: true, ignorePunctuation: true };

describe("normalisation keeps combining marks (V2-04, AC 1)", () => {
  it("keeps Devanagari and Malayalam words whole", () => {
    expect(normalize("नमस्ते दुनिया!", DEFAULTS)).toBe("नमस्ते दुनिया");
    expect(normalize("മലയാളം.", DEFAULTS)).toBe("മലയാളം");
  });

  it("tells apart words that differ only in a vowel sign", () => {
    expect(normalize("कि", DEFAULTS)).not.toBe(normalize("की", DEFAULTS));
    expect(normalize("കി", DEFAULTS)).not.toBe(normalize("കീ", DEFAULTS));
  });

  it("still treats real punctuation as a separator", () => {
    expect(normalize("Save, now — please.", DEFAULTS)).toBe("save now please");
  });
});

describe("canonically equivalent text is equal (V2-04, AC 2)", () => {
  it("equates composed and decomposed accents, with and without the ignore options", () => {
    const composed = "Café résumé";
    const decomposed = "Café résumé";
    expect(normalize(decomposed, DEFAULTS)).toBe(normalize(composed, DEFAULTS));
    const none = { ignoreCase: false, ignorePunctuation: false };
    expect(normalize(decomposed, none)).toBe(composed);
  });
});

describe("locale-independent case folding (V2-04, AC 3)", () => {
  afterEach(() => vi.restoreAllMocks());

  /** Makes every locale-dependent lower-casing behave as on a Turkish machine. */
  const onTurkishMachine = () => {
    const original = String.prototype.toLocaleLowerCase;
    vi.spyOn(String.prototype, "toLocaleLowerCase").mockImplementation(function (this: string) {
      return original.call(this, "tr");
    });
  };

  it("lower-cases the same way on a Turkish machine", () => {
    onTurkishMachine();
    // With the Turkish locale, "I" would become dotless "ı".
    expect(normalize("TITLE", DEFAULTS)).toBe("title");
  });

  it("uses the same folding in the strict number check", () => {
    onTurkishMachine();
    // An invoice code mixes letters and digits; "I" must fold to "i", not "ı".
    expect(numericSignature("Invoice INV10", true)).toBe("inv10");
  });
});

describe("a change of vowel sign is reported (V2-04)", () => {
  const line = (text: string): OcrLine[] => [
    text.split(" ").map((t, i) => ({
      text: t,
      x0: 100 + i * 120,
      y0: 100,
      x1: 200 + i * 120,
      y1: 140,
      confidence: 90,
    })),
  ];
  const anchors: OcrLine[] = [
    [{ text: "शीर्षक", x0: 100, y0: 20, x1: 200, y1: 60, confidence: 90 }],
  ];
  const SIZE = { width: 1000, height: 400 };

  it("is Changed, not Same", () => {
    const result = compareText({
      lines: {
        before: [...anchors, ...line("यह किताब")],
        after: [...anchors, ...line("यह कीताब")],
      },
      sizes: { before: SIZE, after: SIZE },
      options: DEFAULT_OPTIONS,
    });
    expect(result.rows.filter((row) => row.status !== "same").map((row) => row.status)).toEqual([
      "changed",
    ]);
  });
});

describe("OCR keeps words written with combining marks (V2-04, AC 4)", () => {
  const read = (...texts: string[]) =>
    extractLines(
      {
        blocks: [
          {
            paragraphs: [
              {
                lines: [
                  {
                    words: texts.map((text, i) => ({
                      text,
                      confidence: 90,
                      bbox: { x0: i * 100, y0: 0, x1: i * 100 + 80, y1: 30 },
                    })),
                  },
                ],
              },
            ],
          },
        ],
      },
      1,
    )
      .flat()
      .map((w) => w.text);

  it("keeps Hindi and Malayalam words whose marks outnumber their letters", () => {
    expect(read("में", "कि", "ക്ക്")).toEqual(["में", "कि", "ക്ക്"]);
  });

  it("still drops symbol-only noise", () => {
    expect(read("|", "—~", "ok")).toEqual(["ok"]);
  });
});
