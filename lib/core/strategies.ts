import { similarityAtLeast } from "./text";
import type { OcrLine, Side, TextItem, Word } from "./types";

/**
 * Strategy pattern: how OCR lines become comparable items, and how two
 * normalised strings are scored. A comparison mode pairs one of each, so
 * a new mode is one registry entry, not a change to the pipeline.
 */
export interface GroupingStrategy {
  group(lines: OcrLine[], side: Side): TextItem[];
}

export interface MatchStrategy {
  /** Score in [threshold, 1], or null when the pair does not qualify. */
  score(a: string, b: string, threshold: number): number | null;
  /** Whether text OCR split or joined differently may be regrouped. */
  regroup: boolean;
  /** Whether the similarity threshold applies. */
  usesThreshold: boolean;
  /** Whether leftover Removed and Added text in the same place is paired as Changed (ACC-01). */
  pairByPosition: boolean;
  /** Whether leftover text is read as a flow of words, so different line wrapping still matches (ACC-08). */
  readFlow: boolean;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Builds one comparable item from words: joined text, union box, mean confidence. */
export function toItem(words: Word[], id: string): TextItem {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let confidence = 0;
  for (const word of words) {
    x0 = Math.min(x0, word.x0);
    y0 = Math.min(y0, word.y0);
    x1 = Math.max(x1, word.x1);
    y1 = Math.max(y1, word.y1);
    confidence += word.confidence || 0;
  }
  return {
    id,
    text: words.map((w) => w.text).join(" "),
    words,
    x0,
    y0,
    x1,
    y1,
    confidence: confidence / words.length,
  };
}

/** Splits each line wherever `shouldSplit` says the next word starts a new item. */
function splitter(shouldSplit: (gap: number, wordHeight: number) => boolean): GroupingStrategy {
  return {
    group(lines, side) {
      const out: TextItem[] = [];
      for (const line of lines) {
        const words = [...line].sort((a, b) => a.x0 - b.x0);
        if (!words.length) continue;
        const height = median(words.map((w) => w.y1 - w.y0));
        let group: Word[] = [words[0]];
        for (let i = 1; i < words.length; i++) {
          if (shouldSplit(words[i].x0 - words[i - 1].x1, height)) {
            out.push(toItem(group, `${side}-${out.length}`));
            group = [];
          }
          group.push(words[i]);
        }
        out.push(toItem(group, `${side}-${out.length}`));
      }
      return out;
    },
  };
}

export const GROUPING_STRATEGIES = {
  /** Gaps wider than 0.85 × word height separate neighbouring buttons and labels. */
  elements: splitter((gap, height) => gap > 0.85 * height),
  lines: splitter(() => false),
  words: splitter(() => true),
} satisfies Record<string, GroupingStrategy>;

export const MATCH_STRATEGIES = {
  fuzzy: {
    score: similarityAtLeast,
    regroup: true,
    usesThreshold: true,
    pairByPosition: true,
    readFlow: true,
  },
  exact: {
    score: (a, b) => (a === b ? 1 : null),
    regroup: false,
    usesThreshold: false,
    pairByPosition: false,
    readFlow: false,
  },
} satisfies Record<string, MatchStrategy>;

export interface CompareMode {
  label: string;
  description: string;
  grouping: GroupingStrategy;
  matching: MatchStrategy;
}

export const COMPARE_MODES = {
  elements: {
    label: "UI elements",
    description: "Buttons, labels and fields are compared separately",
    grouping: GROUPING_STRATEGIES.elements,
    matching: MATCH_STRATEGIES.fuzzy,
  },
  lines: {
    label: "Whole lines",
    description: "Each line of text is one unit",
    grouping: GROUPING_STRATEGIES.lines,
    matching: MATCH_STRATEGIES.fuzzy,
  },
  "exact-lines": {
    label: "Exact whole lines",
    description: "Lines must match exactly after normalising",
    grouping: GROUPING_STRATEGIES.lines,
    matching: MATCH_STRATEGIES.exact,
  },
  words: {
    label: "Single words",
    description: "Every word is compared on its own",
    grouping: GROUPING_STRATEGIES.words,
    matching: MATCH_STRATEGIES.fuzzy,
  },
} satisfies Record<string, CompareMode>;

export type CompareModeId = keyof typeof COMPARE_MODES;
