/**
 * Sequence alignment for word flows (ACC-08). Pure and runtime-neutral.
 *
 * Returns the index pairs of a longest common subsequence of two token
 * arrays, in increasing order. Built the way text diff tools are:
 *
 * 1. Common prefix and suffix are matched directly.
 * 2. Patience anchoring: tokens that occur exactly once in both ranges are
 *    aligned by their longest increasing subsequence, and the gaps between
 *    anchors are aligned recursively. This keeps long documents fast and
 *    aligns on distinctive words rather than on "the" and "to".
 * 3. Ranges without unique anchors are aligned by dynamic programming when
 *    small enough (CELL_LIMIT), otherwise left unaligned.
 *
 * Deterministic: equal inputs always give equal pairs.
 */

/** Largest DP table (cells) aligned exactly; bigger ranges without anchors stay unaligned. */
const CELL_LIMIT = 250_000;

export type Pair = [number, number];

export function alignSequences(a: readonly string[], b: readonly string[]): Pair[] {
  const out: Pair[] = [];
  alignRange(a, b, 0, a.length, 0, b.length, out);
  return out;
}

function alignRange(
  a: readonly string[],
  b: readonly string[],
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  out: Pair[],
): void {
  // Common prefix.
  while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) out.push([a0++, b0++]);
  // Common suffix, emitted after the middle so pairs stay in order.
  const suffix: Pair[] = [];
  while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) suffix.unshift([--a1, --b1]);
  if (a0 < a1 && b0 < b1) {
    const anchors = uniqueAnchors(a, b, a0, a1, b0, b1);
    if (anchors.length) {
      let pa = a0;
      let pb = b0;
      for (const [i, j] of anchors) {
        alignRange(a, b, pa, i, pb, j, out);
        out.push([i, j]);
        pa = i + 1;
        pb = j + 1;
      }
      alignRange(a, b, pa, a1, pb, b1, out);
    } else if ((a1 - a0) * (b1 - b0) <= CELL_LIMIT) {
      out.push(...lcsTable(a, b, a0, a1, b0, b1));
    }
  }
  out.push(...suffix);
}

/** Tokens unique in both ranges, aligned by their longest increasing subsequence. */
function uniqueAnchors(
  a: readonly string[],
  b: readonly string[],
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): Pair[] {
  const countA = new Map<string, number>();
  const where = new Map<string, number>();
  for (let i = a0; i < a1; i++) countA.set(a[i], (countA.get(a[i]) ?? 0) + 1);
  const countB = new Map<string, number>();
  for (let j = b0; j < b1; j++) {
    countB.set(b[j], (countB.get(b[j]) ?? 0) + 1);
    where.set(b[j], j);
  }
  const candidates: Pair[] = [];
  for (let i = a0; i < a1; i++)
    if (countA.get(a[i]) === 1 && countB.get(a[i]) === 1) candidates.push([i, where.get(a[i])!]);
  return longestIncreasing(candidates);
}

/** Longest subsequence of pairs (already sorted by i) whose j also increases. */
function longestIncreasing(pairs: Pair[]): Pair[] {
  const tails: number[] = [];
  const previous = new Array<number>(pairs.length).fill(-1);
  pairs.forEach(([, j], k) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pairs[tails[mid]][1] < j) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) previous[k] = tails[lo - 1];
    tails[lo] = k;
  });
  const result: Pair[] = [];
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = previous[k])
    result.unshift(pairs[k]);
  return result;
}

/** Classic LCS by dynamic programming over one range. */
function lcsTable(
  a: readonly string[],
  b: readonly string[],
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): Pair[] {
  const n = a1 - a0;
  const m = b1 - b0;
  const table = new Uint32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[at(i, j)] =
        a[a0 + i] === b[b0 + j]
          ? table[at(i + 1, j + 1)] + 1
          : Math.max(table[at(i + 1, j)], table[at(i, j + 1)]);
  const pairs: Pair[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[a0 + i] === b[b0 + j]) {
      pairs.push([a0 + i, b0 + j]);
      i++;
      j++;
    } else if (table[at(i + 1, j)] >= table[at(i, j + 1)]) i++;
    else j++;
  }
  return pairs;
}
