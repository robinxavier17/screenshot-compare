/** Zoom presets offered in the viewers, as scale factors. */
export const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const MIN_ZOOM = 0.01;
const MAX_ZOOM = 3;
const EPSILON = 0.001;

export function clampZoom(value: number) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

/** The next preset above or below `value`. */
export function nextZoom(value: number, direction: 1 | -1) {
  return direction > 0
    ? (ZOOMS.find((z) => z > value + EPSILON) ?? MAX_ZOOM)
    : ([...ZOOMS].reverse().find((z) => z < value - EPSILON) ?? Math.min(ZOOMS[0], value));
}

/** Scroll offset that keeps the point under the pointer fixed while zooming. */
export function anchoredScroll(scroll: number, pointer: number, previous: number, next: number) {
  return ((scroll + pointer) * next) / previous - pointer;
}

/** Maps a scroll position to the same relative position in another viewer. */
export function proportionalScroll(position: number, sourceRange: number, targetRange: number) {
  return sourceRange > 0
    ? Math.max(0, Math.min(1, position / sourceRange)) * Math.max(0, targetRange)
    : 0;
}

/** Width a vertical scrollbar can take. */
const SCROLLBAR = 16;

/**
 * Zoom that fits the image's width into a viewport, leaving room for a
 * vertical scrollbar when the image will be taller than the viewport.
 * `cap` keeps it at or below 100% (used when a screenshot first opens).
 */
export function fitWidthZoom(
  viewportWidth: number,
  viewportHeight: number,
  image: { width: number; height: number },
  { cap = false }: { cap?: boolean } = {},
) {
  let fit = viewportWidth / image.width;
  if (image.height * fit > viewportHeight) fit = (viewportWidth - SCROLLBAR) / image.width;
  return clampZoom(cap ? Math.min(1, fit) : fit);
}

/** Share of the viewport a fitted selection fills, leaving context around it. */
const FIT_BOX_FILL = 0.8;

/** Zoom that shows `box` at FIT_BOX_FILL of the viewport. */
export function fitBoxZoom(
  viewportWidth: number,
  viewportHeight: number,
  box: { x0: number; y0: number; x1: number; y1: number },
) {
  return clampZoom(
    Math.min(
      (viewportWidth * FIT_BOX_FILL) / Math.max(1, box.x1 - box.x0),
      (viewportHeight * FIT_BOX_FILL) / Math.max(1, box.y1 - box.y0),
    ),
  );
}
