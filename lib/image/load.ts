"use client";

import type { Size } from "../core/types";

/** Upload limits: keep memory use and OCR time reasonable in a browser tab. */
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SCALED_PIXELS = 50_000_000;
const MAX_SCALED_WIDTH = 16_384;

export interface LoadedImage extends Size {
  /** Unique per load, used as a cache key. */
  id: string;
  name: string;
  url: string;
  bitmap: ImageBitmap;
}

/** Images narrower than this are upscaled 2× before OCR, for accuracy. */
const UPSCALE_BELOW_WIDTH = 1800;

/** Factor OCR applies to an image of this width. */
export const ocrScale = (width: number) => (width < UPSCALE_BELOW_WIDTH ? 2 : 1);

let nextImageId = 1;

/** Decodes and validates an image file. Throws a readable message on failure. */
export async function loadImage(file: File): Promise<LoadedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > MAX_BYTES) throw new Error("Image exceeds the 20 MB limit.");
  const bitmap = await createImageBitmap(file);
  const scale = ocrScale(bitmap.width);
  if (
    !bitmap.width ||
    !bitmap.height ||
    bitmap.width * bitmap.height * scale * scale > MAX_SCALED_PIXELS ||
    bitmap.width * scale > MAX_SCALED_WIDTH
  ) {
    bitmap.close();
    throw new Error(
      "Image exceeds the 50 million scaled-pixel or 16,384-pixel width limit. Resize it and try again.",
    );
  }
  return {
    id: `img-${nextImageId++}`,
    name: file.name || "Pasted image",
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
    url: URL.createObjectURL(file),
  };
}

export function releaseImage(image: LoadedImage | null) {
  if (!image) return;
  image.bitmap.close();
  URL.revokeObjectURL(image.url);
}
