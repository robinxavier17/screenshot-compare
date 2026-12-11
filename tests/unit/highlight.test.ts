import { describe, expect, it } from "vitest";
import { highlightFill } from "@/lib/view/highlight";

// UX-02: every comparison highlight is a plain colour fill.
describe("highlight fill", () => {
  const states = [
    [false, false],
    [false, true],
    [true, false],
  ] as const;

  it.each(states)("draws no underline or ring (selected %s, hovered %s)", (selected, hovered) => {
    const { background, boxShadow } = highlightFill(selected, hovered);
    expect(boxShadow).not.toMatch(/inset/u);
    // The only shadow is padding in the fill's own colour.
    expect(boxShadow).toBe(`0 0 0 2px ${background}`);
  });

  it("uses the status fill at rest", () => {
    expect(highlightFill(false, false).background).toBe("var(--hl)");
  });

  it("deepens the fill on hover and more when selected", () => {
    const strength = (s: string) => Number(/(\d+)%/u.exec(s)?.[1]);
    const hovered = strength(highlightFill(false, true).background);
    const selected = strength(highlightFill(true, false).background);
    expect(hovered).toBeGreaterThan(0);
    expect(selected).toBeGreaterThan(hovered);
  });
});
