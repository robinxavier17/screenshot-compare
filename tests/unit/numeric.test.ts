import { describe, expect, it } from "vitest";
import { numbersDiffer, numericSignature } from "@/lib/core/numeric";

describe("numeric signature (FR-103)", () => {
  it("keeps only significant words: digits, currency or percent", () => {
    expect(numericSignature("Pro, billed monthly", true)).toBe("");
    expect(numericSignature("£9.99 per month", true)).toBe("£9.99");
    expect(numericSignature("Save 50 % today", true)).toBe("50%");
    expect(numericSignature("Order #10045 shipped", true)).toBe("#10045");
    expect(numericSignature("Ref INV-2024-001", true)).toBe("inv-2024-001");
  });

  it("ignores spacing between significant words (OCR splits amounts)", () => {
    expect(numericSignature("£ 10", true)).toBe(numericSignature("£10", true));
    expect(numericSignature("1 000", true)).toBe(numericSignature("1000", true));
  });

  it("folds dash variants and full-width forms, which OCR mixes up", () => {
    expect(numericSignature("−5", true)).toBe("-5");
    expect(numericSignature("–5", true)).toBe("-5");
    expect(numericSignature("１０.５", true)).toBe("10.5");
  });

  it("folds letter case only when asked", () => {
    expect(numericSignature("INV-2024-001", true)).toBe("inv-2024-001");
    expect(numericSignature("INV-2024-001", false)).toBe("INV-2024-001");
  });
});

describe("numbersDiffer", () => {
  const reported: [string, string, string][] = [
    ["sign", "-5", "5"],
    ["negative amount", "-£20.00", "£20.00"],
    ["accounting negative", "(20.00)", "20.00"],
    ["plus sign", "+5%", "5%"],
    ["currency symbol", "£10", "$10"],
    ["currency position", "10€", "€10"],
    ["decimal value", "9.99", "9.98"],
    ["trailing zero", "1.50", "1.5"],
    ["decimal comma", "0,5", "0.5"],
    ["thousands vs decimal", "1,000", "1.000"],
    ["locale format", "€1.234,56", "€1,234.56"],
    ["percent sign", "50%", "50"],
    ["detached percent", "50 %", "50"],
    ["percent value", "12.5%", "12.6%"],
    ["percent magnitude", "0.5%", "5%"],
    ["reference separators", "INV-2024-001", "INV/2024/001"],
    ["reference digit", "INV-2024-001", "INV-2024-002"],
    ["reference hyphen", "SKU-12-345", "SKU-12345"],
    ["order hash", "#10045", "10045"],
    ["time", "10:30", "10.30"],
    ["date", "01/02/2026", "01-02-2026"],
    ["version", "v2.1.0", "v2.10"],
    ["phone plus", "+44 20 7946 0958", "44 20 7946 0958"],
  ];
  it.each(reported)("reports %s: %s → %s", (_, a, b) => {
    expect(numbersDiffer(a, b, true)).toBe(true);
  });

  const notReported: [string, string, string, boolean][] = [
    ["spacing", "£ 10", "£10", true],
    ["grouping by space", "1 000", "1000", true],
    ["detached percent spacing", "50 %", "50%", true],
    ["dash variant", "−5", "-5", true],
    ["full width", "１０.５", "10.5", true],
    ["case when ignoring case", "inv-2024-001", "INV-2024-001", true],
    ["prose punctuation", "Save changes!", "Save changes", true],
    ["full stop after a number", "costs £10.", "costs £10", true],
    ["comma after a number", "Items: 5,", "Items: 5", true],
    ["quotes around a number", '"10"', "10", true],
    ["identical", "£9.99 per month", "£9.99 per month", false],
  ];
  it.each(notReported)("does not report %s: %s → %s", (_, a, b, ignoreCase) => {
    expect(numbersDiffer(a, b, ignoreCase)).toBe(false);
  });

  it("keeps brackets, which mark accounting negatives", () => {
    expect(numericSignature("(20.00)", true)).toBe("(20.00)");
    expect(numericSignature("total (20.00).", true)).toBe("(20.00)");
  });

  it("reports case inside a reference when case matters", () => {
    expect(numbersDiffer("inv-2024-001", "INV-2024-001", false)).toBe(true);
  });

  it("documents the known limitation: numbers that differ only by spacing", () => {
    expect(numbersDiffer("1 2", "12", true)).toBe(false);
  });
});
