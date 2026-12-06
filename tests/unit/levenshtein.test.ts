import { expect, it } from "vitest";
import { levenshteinWithin, similarityAtLeast } from "@/lib/core/text";
function naive(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[a.length][b.length];
}
it("banded distance and thresholded similarity agree with the textbook algorithm on 20,000 random cases", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const word = () =>
    Array.from({ length: Math.floor(rnd() * 14) }, () => "abcd"[Math.floor(rnd() * 4)]).join("");
  for (let k = 0; k < 20000; k++) {
    const a = word(),
      b = word(),
      max = Math.floor(rnd() * 10);
    const exact = naive(a, b);
    const got = levenshteinWithin(a, b, max);
    if (exact <= max) expect(got, `${a}|${b}|${max}`).toBe(exact);
    else expect(got, `${a}|${b}|${max}`).toBeGreaterThan(max);
    expect(levenshteinWithin(a, b)).toBe(exact);
    const t = rnd();
    const s = Math.max(a.length, b.length) ? 1 - exact / Math.max(a.length, b.length) : 1;
    const q = similarityAtLeast(a, b, t);
    if (s >= t && ((a.length && b.length) || a === b)) expect(q, `${a}|${b}|${t}`).toBeCloseTo(s);
    else if (s < t) expect(q).toBeNull();
  }
});
