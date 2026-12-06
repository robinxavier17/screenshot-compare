"use client";

import type { Box, TextItem } from "../core/types";
import { readPixels } from "./canvas";
import type { LoadedImage } from "./load";
import { regionDifference } from "./pixels";

/** Text boxes are compared at most this size; enough to tell glyphs apart. */
const PROBE_MAX_WIDTH = 240;
const PROBE_MAX_HEIGHT = 60;
const MAX_CACHE_ENTRIES = 5000;
/** Crops in the HTML report are at most this wide. */
const CROP_MAX_WIDTH = 480;

let probe: HTMLCanvasElement | null = null;
const cache = new Map<string, number | null>();

/**
 * Share of pixels that differ behind two OCR boxes, or null when they cannot
 * be read. Cached, because the pipeline re-runs on every settings change.
 */
export function regionDelta(
  before: LoadedImage,
  after: LoadedImage,
  a: TextItem,
  b: TextItem,
): number | null {
  const key = `${before.id}:${after.id}:${a.x0},${a.y0},${a.x1},${a.y1}:${b.x0},${b.y0},${b.x1},${b.y1}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  let value: number | null = null;
  const boxWidth = Math.max(a.x1 - a.x0, b.x1 - b.x0);
  const boxHeight = Math.max(a.y1 - a.y0, b.y1 - b.y0);
  if (boxWidth > 0 && boxHeight > 0) {
    const scale = Math.min(1, PROBE_MAX_WIDTH / boxWidth, PROBE_MAX_HEIGHT / boxHeight);
    const width = Math.max(4, Math.round(boxWidth * scale));
    const height = Math.max(4, Math.round(boxHeight * scale));
    try {
      probe ??= document.createElement("canvas");
      probe.width = width;
      probe.height = height;
      const ctx = probe.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const first = readPixels(ctx, before.bitmap, width, height, { crop: a });
        const second = readPixels(ctx, after.bitmap, width, height, { crop: b });
        value = regionDifference(first, second);
      }
    } catch {
      value = null;
    }
  }
  if (cache.size >= MAX_CACHE_ENTRIES) cache.clear();
  cache.set(key, value);
  return value;
}

/** PNG data URL of a padded crop around `box`. Used by the HTML report. */
export function cropToDataUrl(image: LoadedImage, box: Box): string | null {
  const pad = Math.max(8, (box.y1 - box.y0) * 0.6);
  const crop = {
    x0: Math.max(0, box.x0 - pad),
    y0: Math.max(0, box.y0 - pad),
    x1: Math.min(image.width, box.x1 + pad),
    y1: Math.min(image.height, box.y1 + pad),
  };
  const scale = Math.min(1, CROP_MAX_WIDTH / (crop.x1 - crop.x0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((crop.x1 - crop.x0) * scale));
  canvas.height = Math.max(1, Math.round((crop.y1 - crop.y0) * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  readPixels(ctx, image.bitmap, canvas.width, canvas.height, { crop });
  return canvas.toDataURL("image/png");
}
