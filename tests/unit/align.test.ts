import { describe, expect, it } from "vitest";
import { alignSequences } from "@/lib/core/align";

const words = (text: string) => text.split(" ");
const matched = (a: string, b: string) =>
  alignSequences(words(a), words(b))
    .map(([i]) => words(a)[i])
    .join(" ");

describe("word alignment (ACC-08)", () => {
  it("aligns identical sequences completely", () => {
    expect(matched("a b c d", "a b c d")).toBe("a b c d");
  });

  it("returns nothing for empty or unrelated sequences", () => {
    expect(alignSequences([], ["a"])).toEqual([]);
    expect(alignSequences(["a", "b"], ["c", "d"])).toEqual([]);
  });

  it("finds the longest common subsequence around edits", () => {
    expect(
      matched("from 6 september 2020 until 2 november", "from 1 september 2020 until 1 january"),
    ).toBe("from september 2020 until");
  });

  it("aligns repeated common words without crossing pairs", () => {
    const pairs = alignSequences(
      words("the cat and the dog and the bird"),
      words("the dog and the bird"),
    );
    expect(pairs.map(([, j]) => j)).toEqual([0, 1, 2, 3, 4]);
    for (let k = 1; k < pairs.length; k++) {
      expect(pairs[k][0]).toBeGreaterThan(pairs[k - 1][0]);
      expect(pairs[k][1]).toBeGreaterThan(pairs[k - 1][1]);
    }
  });

  it("aligns a long page with scattered edits quickly", () => {
    // 3,000 words: common words and a 1,500-word vocabulary; 3 % edited.
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const common = ["the", "to", "of", "and", "you", "a", "in", "your"];
    const text = Array.from({ length: 3000 }, () =>
      random() < 0.4 ? common[Math.floor(random() * 8)] : `w${Math.floor(random() * 1500)}`,
    );
    const edited = text.map((t) => (random() < 0.03 ? `x${t}` : t));
    const start = performance.now();
    const pairs = alignSequences(text, edited);
    expect(performance.now() - start).toBeLessThan(500);
    const unchanged = edited.filter((t) => !t.startsWith("x")).length;
    expect(pairs.length).toBeGreaterThanOrEqual(unchanged * 0.99);
  });
});
