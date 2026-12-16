/**
 * Completeness of a comparison (ADR-0007, backlog REL-01). Pure and
 * runtime-neutral, so the status line, the exporters and a future CLI all
 * describe an incomplete result the same way.
 */
import { SIDE_NAME, SIDES, type Completeness, type PixelLayerState, type Side } from "./types";

/**
 * Builds the completeness record from the sides without text, the pixel layer
 * state, and what the pixel layer could not cover or list.
 */
export function completenessOf(
  emptySides: readonly Side[],
  pixels: PixelLayerState,
  layoutShift: number | null = null,
  uncomparedBefore: number | null = null,
  visualNotListed = 0,
  layoutsDiffer = false,
  textCompared = true,
): Completeness {
  const text = {
    before: emptySides.includes("before") ? "empty" : "read",
    after: emptySides.includes("after") ? "empty" : "read",
  } as const;
  return {
    complete:
      !emptySides.length &&
      pixels === "ok" &&
      layoutShift === null &&
      uncomparedBefore === null &&
      !visualNotListed &&
      !layoutsDiffer &&
      textCompared,
    text,
    pixels,
    layoutShift,
    uncomparedBefore,
    visualNotListed,
    layoutsDiffer,
    textCompared,
  };
}

/**
 * One sentence per gap, text before pixels; empty for a complete result.
 * These sentences are shown to reviewers and written into reports.
 */
export function incompletenessNotes(completeness: Completeness): string[] {
  const notes: string[] = [];
  if (!completeness.textCompared)
    notes.push(
      "The text was not compared: there were too many text elements (over one million pairs). Try Whole lines or a smaller screenshot.",
    );
  const empty = SIDES.filter((side) => completeness.text[side] === "empty");
  if (empty.length) {
    const where =
      empty.length === SIDES.length ? "either screenshot" : `the ${SIDE_NAME[empty[0]]} screenshot`;
    notes.push(`No text was read from ${where}, so the text comparison is incomplete.`);
  }
  if (completeness.pixels === "failed")
    notes.push("Pixel comparison failed, so visual changes were not checked.");
  if (completeness.pixels === "pending")
    notes.push("The pixel comparison had not finished, so visual changes were not checked.");
  if (completeness.layoutsDiffer)
    notes.push(
      "The screenshots have different layouts, so text was compared as a flow of words and visual changes outside text were not checked.",
    );
  if (completeness.layoutShift !== null)
    notes.push(
      `Content moved by about ${Math.abs(Math.round(completeness.layoutShift))} px, so visual changes outside text were not checked.`,
    );
  if (completeness.uncomparedBefore !== null) {
    const px = Math.round(completeness.uncomparedBefore);
    notes.push(
      `The Before screenshot is ${px} px taller than After, so its bottom ${px} px were not checked for visual changes.`,
    );
  }
  if (completeness.visualNotListed)
    notes.push(
      completeness.visualNotListed === 1
        ? "1 more visual change was not listed."
        : `${completeness.visualNotListed} more visual changes were not listed.`,
    );
  return notes;
}
