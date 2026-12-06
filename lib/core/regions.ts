import type { Box, Region, Size } from "./types";

/** True when the centre of `box` (in image pixels) falls inside any region. */
export function insideAnyRegion(box: Box, size: Size, regions: readonly Region[]): boolean {
  if (!regions.length) return false;
  const cx = (box.x0 + box.x1) / 2 / size.width;
  const cy = (box.y0 + box.y1) / 2 / size.height;
  return regions.some((r) => cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height);
}

/** Builds a normalised region from two drag points (in image pixels), clamped to the image. */
export function regionFromDrag(
  start: { x: number; y: number },
  end: { x: number; y: number },
  size: Size,
  id: string,
): Region | null {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const x0 = clamp(Math.min(start.x, end.x) / size.width);
  const x1 = clamp(Math.max(start.x, end.x) / size.width);
  const y0 = clamp(Math.min(start.y, end.y) / size.height);
  const y1 = clamp(Math.max(start.y, end.y) / size.height);
  // Ignore accidental clicks: a region must be at least 4 px in both directions.
  if ((x1 - x0) * size.width < 4 || (y1 - y0) * size.height < 4) return null;
  return { id, x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
