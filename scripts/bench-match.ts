/**
 * Benchmark for the matcher: `npx tsx scripts/bench-match.ts`.
 * Compares the banded, early-exit edit distance with the full table on a
 * synthetic page of UI labels (most pairs are clearly different).
 */
import { matchItems } from "../lib/core/pipeline";
import { MATCH_STRATEGIES } from "../lib/core/strategies";
import type { TextItem } from "../lib/core/types";

const vocabulary =
  "account details update your information full name email address phone number postal submit cancel close save settings profile billing invoice total price discount order shipping delivery checkout privacy terms help support".split(
    " ",
  );
let seed = 42;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const label = () =>
  Array.from(
    { length: 1 + Math.floor(random() * 5) },
    () => vocabulary[Math.floor(random() * vocabulary.length)],
  ).join(" ");
const items = (side: string, n: number): TextItem[] =>
  Array.from({ length: n }, (_, i) => {
    const text = label();
    return {
      id: `${side}-${i}`,
      text,
      words: [],
      x0: (i % 10) * 100,
      y0: i * 20,
      x1: (i % 10) * 100 + 90,
      y1: i * 20 + 16,
      confidence: 90,
    };
  });

function fullSimilarity(a: string, b: string) {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = next;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
const fullStrategy = {
  ...MATCH_STRATEGIES.fuzzy,
  score: (a: string, b: string, t: number) => {
    const s = fullSimilarity(a, b);
    return s >= t ? s : null;
  },
};

const size = { width: 1000, height: 20000 };
const options = { ignoreCase: true, ignorePunctuation: true, threshold: 0.75 };
for (const n of [300, 800]) {
  const before = items("before", n);
  const after = items("after", n);
  const time = (strategy: typeof MATCH_STRATEGIES.fuzzy) => {
    const runs: number[] = [];
    let rows = 0;
    for (let r = 0; r < 5; r++) {
      const t = performance.now();
      rows = matchItems(before, after, { before: size, after: size }, options, strategy).length;
      runs.push(performance.now() - t);
    }
    runs.sort((a, b) => a - b);
    return { ms: runs[2], rows };
  };
  const full = time(fullStrategy);
  const banded = time(MATCH_STRATEGIES.fuzzy);
  console.log(
    `${n}×${n} items: full ${full.ms.toFixed(0)} ms, banded ${banded.ms.toFixed(0)} ms (${(full.ms / banded.ms).toFixed(1)}× faster), same result: ${full.rows === banded.rows}`,
  );
}
