/**
 * Reflow recovery (ACC-08, ADR-0010). Pure and runtime-neutral.
 *
 * Matching compares UI elements or lines. When the same text wraps at
 * different words on each side (a narrow card against a full-width page,
 * mobile against desktop), no line equals another, and shared text is
 * reported as Removed, Added or Changed. This step reads the text left over
 * by matching as a flow of words in reading order (OCR order), aligns the
 * two flows like a document diff, and rebuilds rows from the result:
 *
 * - Runs of shared words are Same, split at every line break on either
 *   side, so each row and its highlight stays on one line.
 * - The words between shared runs are Changed (when both sides have some,
 *   on at most two lines each), Removed or Added.
 * - A run that moved (a section placed elsewhere) is found after the main
 *   alignment and is Same too.
 *
 * Short coincidences ("the", "address") never count: a run must have at
 * least MIN_RUN_WORDS words or MIN_RUN_CHARS letters. Items that share no
 * accepted run keep their rows untouched, so same-layout results, where
 * leftovers are genuine differences, do not change.
 */
import { alignSequences, type Pair } from "./align";
import type { Layout } from "./layout";
import { toItem } from "./strategies";
import { normalize, similarity, type NormalizeOptions } from "./text";
import type { PerSide, Row, TextItem } from "./types";

/** A shared run needs this many words… */
const MIN_RUN_WORDS = 3;
/** …or this many letters (one long phrase such as "full-time during"). */
const MIN_RUN_CHARS = 15;
/** A moved run needs this many words in the same order. */
const MIN_MOVE_WORDS = 4;
/** A gap becomes one Changed row only when each side spans at most this many lines. */
const MAX_CHANGED_LINES = 2;

interface Token {
  text: string;
  item: TextItem;
  /** Index of the word in its item. */
  word: number;
  /** The word ends a sentence or clause ("below.", "Note:"). */
  end: boolean;
}

/** Punctuation that ends a sentence or clause; runs are not extended across it. */
const SENTENCE_END = /[.!?:;]["')\]]*$/u;

/** The items whose text is read as a flow, in OCR reading order. */
function leftovers(rows: Row[], items: TextItem[], side: "before" | "after", layout: Layout) {
  const order = new Map(items.map((item, i) => [item, i]));
  const lone = side === "before" ? "removed" : "added";
  const picked = rows
    .filter(
      (row) =>
        row.status === lone ||
        // On a reflowed layout, fuzzy pairs of partial lines are leftovers too.
        (layout === "reflowed" && row.status === "changed" && !row.regrouped),
    )
    .map((row) => row[side])
    .filter((item): item is TextItem => !!item && order.has(item));
  return [...new Set(picked)].sort((a, b) => order.get(a)! - order.get(b)!);
}

function tokens(items: TextItem[], options: NormalizeOptions): Token[] {
  const out: Token[] = [];
  for (const item of items)
    item.words.forEach((word, i) => {
      const text = normalize(word.text, options);
      if (text) out.push({ text, item, word: i, end: SENTENCE_END.test(word.text) });
    });
  return out;
}

/**
 * Consecutive pairs (i+1, j+1) form a run. Runs are judged sentence by
 * sentence: alignment can join the end of one paragraph to the opening words
 * of another ("…rules below." + "You can"), and that tail must not count.
 * A sentence piece is kept when it is long enough on its own, or when it is
 * a whole short sentence ("Fees apply.") next to a kept piece.
 */
function acceptedRuns(pairs: Pair[], a: Token[], b: Token[]): Pair[][] {
  const runs: Pair[][] = [];
  let run: Pair[] = [];
  const longEnough = (piece: Pair[]) =>
    piece.length >= MIN_RUN_WORDS ||
    piece.reduce((sum, [k]) => sum + a[k].text.length, 0) >= MIN_RUN_CHARS;
  const close = () => {
    const pieces: Pair[][] = [[]];
    for (const pair of run) {
      pieces[pieces.length - 1].push(pair);
      if (a[pair[0]].end || b[pair[1]].end) pieces.push([]);
    }
    if (!pieces[pieces.length - 1].length) pieces.pop();
    const long = pieces.map(longEnough);
    const whole = (k: number) => {
      const [i, j] = pieces[k][pieces[k].length - 1];
      return a[i].end && b[j].end;
    };
    const keep = pieces.map((_, k) => long[k] || (whole(k) && (!!long[k - 1] || !!long[k + 1])));
    let current: Pair[] = [];
    pieces.forEach((piece, k) => {
      if (keep[k]) current.push(...piece);
      else if (current.length) {
        runs.push(current);
        current = [];
      }
    });
    if (current.length) runs.push(current);
  };
  for (const pair of pairs) {
    const last = run[run.length - 1];
    if (last && pair[0] === last[0] + 1 && pair[1] === last[1] + 1) run.push(pair);
    else {
      if (run.length) close();
      run = [pair];
    }
  }
  if (run.length) close();
  return runs;
}

/** Runs of at least MIN_MOVE_WORDS identical words among the tokens not yet matched. */
function movedRuns(a: Token[], b: Token[], usedA: boolean[], usedB: boolean[]): Pair[][] {
  const key = (tokensOf: Token[], start: number) =>
    tokensOf
      .slice(start, start + MIN_MOVE_WORDS)
      .map((t) => t.text)
      .join("\u0000");
  const free = (used: boolean[], start: number) => {
    for (let k = start; k < start + MIN_MOVE_WORDS; k++)
      if (k >= used.length || used[k]) return false;
    return true;
  };
  const starts = new Map<string, number[]>();
  for (let i = 0; i + MIN_MOVE_WORDS <= a.length; i++)
    if (free(usedA, i)) starts.set(key(a, i), [...(starts.get(key(a, i)) ?? []), i]);
  const runs: Pair[][] = [];
  for (let j = 0; j + MIN_MOVE_WORDS <= b.length; j++) {
    if (!free(usedB, j)) continue;
    const i = starts.get(key(b, j))?.find((start) => free(usedA, start));
    if (i === undefined) continue;
    const run: Pair[] = [];
    for (let k = 0; i + k < a.length && j + k < b.length; k++) {
      if (usedA[i + k] || usedB[j + k] || a[i + k].text !== b[j + k].text) break;
      usedA[i + k] = usedB[j + k] = true;
      run.push([i + k, j + k]);
    }
    runs.push(run);
    j += run.length - 1;
  }
  return runs;
}

/**
 * Grows a run over equal neighbouring words that are still free. Alignment
 * can pair a common word ("you") with the wrong occurrence, leaving the true
 * run one word short; extending repairs that. It never crosses a sentence
 * end on either side, so a run cannot take the opening words of the next
 * paragraph ("…rules below." + "You can…").
 */
function extend(run: Pair[], a: Token[], b: Token[], usedA: boolean[], usedB: boolean[]): Pair[] {
  const out = [...run];
  for (let [i, j] = out[0]; i > 0 && j > 0;) {
    i--;
    j--;
    if (usedA[i] || usedB[j] || a[i].text !== b[j].text || a[i].end || b[j].end) break;
    usedA[i] = usedB[j] = true;
    out.unshift([i, j]);
  }
  for (let [i, j] = out[out.length - 1]; i + 1 < a.length && j + 1 < b.length;) {
    if (a[i].end || b[j].end) break;
    i++;
    j++;
    if (usedA[i] || usedB[j] || a[i].text !== b[j].text) break;
    usedA[i] = usedB[j] = true;
    out.push([i, j]);
  }
  return out;
}

/** Splits tokens wherever the item (one element or line) changes. */
function pieces(list: Token[]): Token[][] {
  const out: Token[][] = [];
  for (const token of list) {
    const last = out[out.length - 1];
    if (last && last[last.length - 1].item === token.item) last.push(token);
    else out.push([token]);
  }
  return out;
}

/** One item made of some of an item's words; the id stays unique and stable. */
function itemOf(list: Token[]): TextItem {
  const first = list[0];
  return toItem(
    list.map((t) => t.item.words[t.word]),
    `${first.item.id}.${first.word}`,
  );
}

/**
 * Rebuilds the rows of leftover text that shares runs of words with the
 * other side. Returns the rows unchanged when no run is found.
 */
export function recoverReflow(
  rows: Row[],
  items: PerSide<TextItem[]>,
  options: NormalizeOptions,
  layout: Layout,
): Row[] {
  const a = tokens(leftovers(rows, items.before, "before", layout), options);
  const b = tokens(leftovers(rows, items.after, "after", layout), options);
  if (!a.length || !b.length) return rows;

  const usedA = new Array<boolean>(a.length).fill(false);
  const usedB = new Array<boolean>(b.length).fill(false);
  const ordered = acceptedRuns(
    alignSequences(
      a.map((t) => t.text),
      b.map((t) => t.text),
    ),
    a,
    b,
  );
  for (const run of ordered) for (const [i, j] of run) usedA[i] = usedB[j] = true;
  ordered.forEach((run, k) => (ordered[k] = extend(run, a, b, usedA, usedB)));
  const moved = movedRuns(a, b, usedA, usedB).map((run) => extend(run, a, b, usedA, usedB));
  const runs = [...ordered, ...moved];
  if (!runs.length) return rows;

  const affected = new Set<TextItem>();
  for (const run of runs)
    for (const [i, j] of run) {
      affected.add(a[i].item);
      affected.add(b[j].item);
    }

  const rebuilt: Row[] = [];
  // Shared runs: Same, one row per line on each side.
  for (const run of runs) {
    let piece: Pair[] = [];
    const flush = () => {
      if (!piece.length) return;
      rebuilt.push({
        before: itemOf(piece.map(([i]) => a[i])),
        after: itemOf(piece.map(([, j]) => b[j])),
        status: "same",
        score: 1,
        flow: true,
      });
      piece = [];
    };
    for (const pair of run) {
      const last = piece[piece.length - 1];
      if (last && (a[last[0]].item !== a[pair[0]].item || b[last[1]].item !== b[pair[1]].item))
        flush();
      piece.push(pair);
    }
    flush();
  }

  // The words between the ordered runs, of affected items only.
  const gap = (gapA: Token[], gapB: Token[]) => {
    const linesA = pieces(gapA.filter((t) => affected.has(t.item)));
    const linesB = pieces(gapB.filter((t) => affected.has(t.item)));
    if (
      linesA.length &&
      linesB.length &&
      linesA.length <= MAX_CHANGED_LINES &&
      linesB.length <= MAX_CHANGED_LINES
    ) {
      const before = itemOf(linesA.flat());
      const after = itemOf(linesB.flat());
      rebuilt.push({
        before,
        after,
        status: "changed",
        score: similarity(normalize(before.text, options), normalize(after.text, options)),
        flow: true,
      });
      return;
    }
    for (const line of linesA)
      rebuilt.push({
        before: itemOf(line),
        after: null,
        status: "removed",
        score: null,
        flow: true,
      });
    for (const line of linesB)
      rebuilt.push({ before: null, after: itemOf(line), status: "added", score: null, flow: true });
  };
  let pa = 0;
  let pb = 0;
  for (const [i, j] of [...ordered.flat(), [a.length, b.length] as Pair]) {
    if (i > pa || j > pb)
      gap(
        a.slice(pa, i).filter((_, k) => !usedA[pa + k]),
        b.slice(pb, j).filter((_, k) => !usedB[pb + k]),
      );
    pa = i + 1;
    pb = j + 1;
  }

  // Rows of affected items are replaced; their unaffected partners stay, alone.
  const kept: Row[] = [];
  for (const row of rows) {
    const hitBefore = !!row.before && affected.has(row.before);
    const hitAfter = !!row.after && affected.has(row.after);
    if (!hitBefore && !hitAfter) kept.push(row);
    else if (row.before && row.after) {
      if (!hitBefore)
        kept.push({ before: row.before, after: null, status: "removed", score: null });
      if (!hitAfter) kept.push({ before: null, after: row.after, status: "added", score: null });
    }
  }
  return [...kept, ...rebuilt];
}
