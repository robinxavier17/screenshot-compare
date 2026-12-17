import type { Box, OcrLine, Word } from "../core/types";

/** The subset of Tesseract's block output that we read. */
/** Words with a smaller share of letters and digits are usually OCR noise. */
const MIN_ALPHANUMERIC_SHARE = 0.5;
/** Words below this confidence (0–100) are dropped. */
const MIN_CONFIDENCE = 30;
/** Short words need more confidence: stray marks often read as one or two letters. */
const MIN_SHORT_WORD_CONFIDENCE = 60;
const SHORT_WORD_LENGTH = 2;

export interface TesseractBlocks {
  blocks?:
    | {
        paragraphs?: {
          lines?: {
            words?: { text?: string; confidence?: number; bbox?: Box }[];
          }[];
        }[];
      }[]
    | null;
}

/**
 * Flattens Tesseract blocks into lines of words, scaled back to source
 * pixels. Drops words that are mostly symbols or that Tesseract itself
 * was unsure about (short, low-confidence words are usually noise).
 */
export function extractLines(data: TesseractBlocks, scale: number): OcrLine[] {
  const lines: OcrLine[] = [];
  for (const block of data.blocks ?? [])
    for (const paragraph of block.paragraphs ?? [])
      for (const line of paragraph.lines ?? []) {
        const words: Word[] = [];
        for (const word of line.words ?? []) {
          const text = (word.text ?? "").trim();
          // Combining marks count as part of the word (V2-04): "में" is one
          // letter and two marks, and must not be dropped as symbol noise.
          const alphanumeric = (text.match(/[\p{L}\p{M}\p{N}]/gu) ?? []).length;
          const confidence = word.confidence ?? 0;
          const box = word.bbox;
          if (
            !text ||
            !box ||
            alphanumeric / [...text].length < MIN_ALPHANUMERIC_SHARE ||
            confidence < MIN_CONFIDENCE ||
            (confidence < MIN_SHORT_WORD_CONFIDENCE && alphanumeric <= SHORT_WORD_LENGTH)
          )
            continue;
          words.push({
            text,
            confidence,
            x0: box.x0 / scale,
            y0: box.y0 / scale,
            x1: box.x1 / scale,
            y1: box.y1 / scale,
          });
        }
        if (words.length) lines.push(words);
      }
  return lines;
}

/** Intersection over the smaller box's area. */
export function overlap(a: Box, b: Box): number {
  const areaA = Math.max(0, a.x1 - a.x0) * Math.max(0, a.y1 - a.y0);
  const areaB = Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
  const intersection =
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
    Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  return Math.min(areaA, areaB) > 0 ? intersection / Math.min(areaA, areaB) : 0;
}

/**
 * Adds confident words from a second OCR pass (light-on-dark text) that the
 * first pass missed, joining them to the line they vertically overlap.
 */
export function mergeLines(first: OcrLine[], second: OcrLine[]): OcrLine[] {
  const result = first.map((line) => line.slice());
  const original = first.flat();
  for (const line of second) {
    const pending = line.filter(
      (w) => w.confidence >= 60 && !original.some((a) => overlap(a, w) > 0.3),
    );
    for (const word of pending) {
      let best: OcrLine | null = null;
      let bestOverlap = 0;
      for (const target of result) {
        const y0 = Math.min(...target.map((w) => w.y0));
        const y1 = Math.max(...target.map((w) => w.y1));
        const ratio =
          Math.max(0, Math.min(y1, word.y1) - Math.max(y0, word.y0)) /
          Math.min(y1 - y0, word.y1 - word.y0);
        if (ratio > 0.5 && ratio > bestOverlap) {
          best = target;
          bestOverlap = ratio;
        }
      }
      if (best) best.push(word);
      else result.push([word]);
    }
  }
  return result;
}

/** Splits a tall image into overlapping strips that Tesseract handles well. */
export function stripLayout(width: number, height: number, scale: number) {
  const stripHeight = Math.min(height, Math.max(128, Math.floor(3_000_000 / width)));
  const overlapHeight = Math.min(96 * scale, Math.floor(stripHeight / 3));
  const step = stripHeight - overlapHeight;
  const starts: number[] = [];
  for (let top = 0; top < height; top += step) {
    starts.push(top);
    if (top + stripHeight >= height) break;
  }
  return { stripHeight, starts };
}
