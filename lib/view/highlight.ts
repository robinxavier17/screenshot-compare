/**
 * The fill of one highlighted word (UX-01, UX-02). Every comparison highlight
 * is a plain colour fill: no underline and no ring over the letters. The fill
 * reaches 2 px beyond the OCR box, which hugs the glyphs, so ascenders and
 * descenders stay inside it. Hover and selection only deepen the fill,
 * mixing in more of the status colour (`--c`) over the status fill (`--hl`).
 */
export function highlightFill(selected: boolean, hovered: boolean) {
  const background = selected
    ? "color-mix(in srgb, var(--c) 30%, var(--hl))"
    : hovered
      ? "color-mix(in srgb, var(--c) 15%, var(--hl))"
      : "var(--hl)";
  return { background, boxShadow: `0 0 0 2px ${background}` };
}
