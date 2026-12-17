export interface NormalizeOptions {
  ignoreCase: boolean;
  ignorePunctuation: boolean;
  ignoreNumbers?: boolean;
}

export interface DiffPart {
  text: string;
  changed: boolean;
}

/**
 * Normalises OCR text so cosmetic differences do not count as changes (V2-04):
 *
 * - Canonical form (NFC) always, so composed and decomposed spellings of the
 *   same letters ("é" and "e" + U+0301) are the same text.
 * - Case is folded with Unicode's locale-independent mapping, so results do
 *   not depend on the browser's locale (Turkish "I" stays "i").
 * - "Ignore punctuation" keeps letters, combining marks and digits. Marks
 *   (Unicode category M) are part of words: Hindi and Malayalam vowel signs,
 *   accents. Dropping them would make "कि" and "की" the same word.
 */
export function normalize(text: string, options: NormalizeOptions): string {
  let out = text.normalize("NFC");
  if (options.ignoreCase) out = out.toLowerCase();
  if (options.ignorePunctuation) out = out.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ");
  if (options.ignoreNumbers) out = out.replace(/\p{N}+(?:[.,:/-]\p{N}+)*/gu, "#");
  return out.replace(/\s+/gu, " ").trim();
}

/**
 * Levenshtein distance, giving up once it must exceed `max`.
 * Only a diagonal band of width 2·max+1 is computed (Ukkonen), and the
 * loop stops as soon as every cell in a row is over the limit, so
 * clearly different strings cost far less than the full O(n·m) table.
 * Returns the exact distance, or `max + 1` when it is larger than `max`.
 */
export function levenshteinWithin(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (a.length > b.length) [a, b] = [b, a];
  const n = a.length;
  const m = b.length;
  const limit = Math.min(max, m);
  if (m - n > limit) return limit + 1;
  if (!n) return m;
  const big = limit + 1;
  let previous = new Array<number>(m + 1);
  let current = new Array<number>(m + 1);
  for (let j = 0; j <= m; j++) previous[j] = j <= limit ? j : big;
  for (let i = 1; i <= n; i++) {
    const from = Math.max(1, i - limit);
    const to = Math.min(m, i + limit);
    current[0] = i <= limit ? i : big;
    if (from > 1) current[from - 1] = big;
    let rowMin = current[0];
    for (let j = from; j <= to; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current[j] = value > big ? big : value;
      if (current[j] < rowMin) rowMin = current[j];
    }
    if (to < m) current[to + 1] = big;
    if (rowMin > limit) return big;
    [previous, current] = [current, previous];
  }
  return previous[m] > limit ? big : previous[m];
}

/** Levenshtein similarity in [0, 1]. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  return 1 - levenshteinWithin(a, b) / Math.max(a.length, b.length);
}

/**
 * Similarity if it is at least `threshold`, otherwise null. Uses the
 * banded distance, so pairs that cannot qualify are rejected early.
 */
export function similarityAtLeast(a: string, b: string, threshold: number): number | null {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (!longest || !a.length || !b.length) return threshold <= 0 ? 0 : null;
  const maxEdits = Math.floor((1 - threshold) * longest + 1e-9);
  const distance = levenshteinWithin(a, b, maxEdits);
  if (distance > maxEdits) return null;
  const score = 1 - distance / longest;
  return score >= threshold ? score : null;
}

/** Word-level diff via longest common subsequence. */
export function wordDiff(a: string, b: string): { left: DiffPart[]; right: DiffPart[] } {
  const x = a.trim().split(/\s+/u).filter(Boolean);
  const y = b.trim().split(/\s+/u).filter(Boolean);
  const dp = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      dp[i][j] = x[i] === y[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0;
  let j = 0;
  const left: DiffPart[] = [];
  const right: DiffPart[] = [];
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      left.push({ text: x[i++], changed: false });
      right.push({ text: y[j++], changed: false });
    } else if (j < y.length && (i === x.length || dp[i][j + 1] > dp[i + 1][j])) {
      right.push({ text: y[j++], changed: true });
    } else {
      left.push({ text: x[i++], changed: true });
    }
  }
  return { left, right };
}
