import { describe, expect, it } from "vitest";
import { normalize, similarity, similarityAtLeast, wordDiff } from "@/lib/core/text";

describe("normalize", () => {
  it("folds case, punctuation and whitespace", () => {
    expect(normalize("  HÉLLO, world!  ", { ignoreCase: true, ignorePunctuation: true })).toBe(
      "héllo world",
    );
  });

  it("keeps case and punctuation when asked", () => {
    expect(normalize("Hello, World", { ignoreCase: false, ignorePunctuation: false })).toBe(
      "Hello, World",
    );
  });

  it("treats dates, prices and IDs as equal when ignoring numbers", () => {
    const options = { ignoreCase: true, ignorePunctuation: true, ignoreNumbers: true };
    expect(normalize("Copyright 2019", options)).toBe(normalize("Copyright 2026", options));
    expect(normalize("Total £9.99", options)).toBe(normalize("Total £12.99", options));
    expect(normalize("Order 12/05/2026", { ...options, ignorePunctuation: false })).toBe("order #");
  });
});

describe("similarity", () => {
  it("is Levenshtein-based", () => {
    expect(similarity("kitten", "sitting")).toBe(4 / 7);
  });

  it("handles identical and empty strings", () => {
    expect(similarity("same", "same")).toBe(1);
    expect(similarity("", "x")).toBe(0);
  });
});

describe("wordDiff", () => {
  it("marks only the changed words", () => {
    const diff = wordDiff("Copyright 2019", "Copyright 2026");
    expect(diff.left).toEqual([
      { text: "Copyright", changed: false },
      { text: "2019", changed: true },
    ]);
    expect(diff.right.filter((p) => p.changed).map((p) => p.text)).toEqual(["2026"]);
  });

  it("handles insertions", () => {
    const diff = wordDiff("Start trial", "Start free trial");
    expect(diff.right.filter((p) => p.changed).map((p) => p.text)).toEqual(["free"]);
    expect(diff.left.every((p) => !p.changed)).toBe(true);
  });
});

describe("similarityAtLeast", () => {
  it("returns the score when it reaches the threshold and null otherwise", () => {
    expect(similarityAtLeast("kitten", "sitting", 0.5)).toBe(4 / 7);
    expect(similarityAtLeast("kitten", "sitting", 0.6)).toBeNull();
    expect(similarityAtLeast("same", "same", 1)).toBe(1);
  });
});
