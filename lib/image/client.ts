"use client";

import type { ImageWorkerRequest, ImageWorkerResponse } from "@/workers/image.worker";
import type { Box, Region, Size, TextItem } from "../core/types";
import { brightMask, diffPixels, maskToRgba, regionDifference } from "./pixels";

export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_PIXELS = 50_000_000;
export const MAX_WIDTH = 16_384;

export interface LoadedImage extends Size {
  /** Unique per load, used as a cache key. */
  id: string;
  name: string;
  url: string;
  bitmap: ImageBitmap;
}

type Pending = { resolve: (value: ImageWorkerResponse) => void; reject: (error: Error) => void };
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/** Promise wrapper around the image worker. Returns null where workers are unavailable. */
class ImageWorkerClient {
  private worker: Worker | null = null;
  private failed = false;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private get(): Worker | null {
    if (this.worker || this.failed) return this.worker;
    try {
      if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
        throw new Error("unsupported");
      this.worker = new Worker(new URL("../../workers/image.worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
        const entry = this.pending.get(event.data.id);
        this.pending.delete(event.data.id);
        if (!entry) return;
        if (event.data.type === "error") entry.reject(new Error(event.data.message));
        else entry.resolve(event.data);
      };
      this.worker.onerror = () => {
        this.failed = true;
        for (const entry of this.pending.values()) entry.reject(new Error("Image worker failed"));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    } catch {
      this.failed = true;
    }
    return this.worker;
  }

  request(message: WithoutId<ImageWorkerRequest>, transfer: Transferable[]) {
    const worker = this.get();
    if (!worker) return null;
    const id = this.nextId++;
    return new Promise<ImageWorkerResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ ...message, id }, transfer);
    });
  }
}

const client = new ImageWorkerClient();

/** Light-on-dark text mask for the second OCR pass, built in the worker when possible. */
export async function brightMaskRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number,
): Promise<Uint8ClampedArray> {
  const request = client.request({ type: "mask", rgba, width, height, scale }, [rgba.buffer]);
  if (request) {
    const reply = await request;
    if (reply.type === "mask") return reply.rgba;
  }
  maskToRgba(brightMask(rgba, width, height, scale), rgba);
  return rgba;
}

export interface HeatLayer {
  width: number;
  height: number;
  tint: Uint8ClampedArray;
  ratio: number;
}

/**
 * Tints every pixel that differs, outside ignore regions. Before is scaled
 * to After's width so same-layout screenshots line up; the work happens at
 * up to 1200 px wide in the image worker.
 */
export async function computeHeat(
  before: LoadedImage,
  after: LoadedImage,
  ignore: readonly Region[],
): Promise<HeatLayer> {
  let scale = Math.min(1, 1200 / after.width);
  if (after.height * scale > 8000) scale = 8000 / after.height;
  const width = Math.max(1, Math.round(after.width * scale));
  const height = Math.max(1, Math.round(after.height * scale));
  const beforeHeight = Math.round((before.height * width) / before.width);
  const rects = ignore.map(({ x, y, width: w, height: h }) => ({ x, y, width: w, height: h }));
  const [b, a] = await Promise.all([
    createImageBitmap(before.bitmap),
    createImageBitmap(after.bitmap),
  ]);
  const request = client.request(
    { type: "diff", before: b, after: a, width, height, beforeHeight, ignore: rects },
    [b, a],
  );
  if (request) {
    const reply = await request;
    if (reply.type === "diff") return { width, height, tint: reply.tint, ratio: reply.ratio };
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const read = (bitmap: ImageBitmap, drawHeight: number) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, drawHeight);
    return ctx.getImageData(0, 0, width, height).data;
  };
  const afterPixels = read(a, height);
  const result = diffPixels(read(b, beforeHeight), afterPixels, width, height, beforeHeight, rects);
  return { width, height, ...result };
}

let probe: HTMLCanvasElement | null = null;
const deltaCache = new Map<string, number | null>();

/**
 * Share of differing pixels behind two OCR boxes, or null if unreadable.
 * Cached, because the pipeline re-runs on every settings change.
 */
export function regionDelta(before: LoadedImage, after: LoadedImage, a: TextItem, b: TextItem) {
  const key = `${before.id}:${after.id}:${a.x0},${a.y0},${a.x1},${a.y1}:${b.x0},${b.y0},${b.x1},${b.y1}`;
  if (deltaCache.has(key)) return deltaCache.get(key)!;
  const boxWidth = Math.max(a.x1 - a.x0, b.x1 - b.x0);
  const boxHeight = Math.max(a.y1 - a.y0, b.y1 - b.y0);
  let value: number | null = null;
  if (boxWidth > 0 && boxHeight > 0) {
    const scale = Math.min(1, 240 / boxWidth, 60 / boxHeight);
    const width = Math.max(4, Math.round(boxWidth * scale));
    const height = Math.max(4, Math.round(boxHeight * scale));
    try {
      probe ??= document.createElement("canvas");
      probe.width = width;
      probe.height = height;
      const ctx = probe.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const read = (image: LoadedImage, box: TextItem) => {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(
            image.bitmap,
            box.x0,
            box.y0,
            Math.max(1, box.x1 - box.x0),
            Math.max(1, box.y1 - box.y0),
            0,
            0,
            width,
            height,
          );
          return ctx.getImageData(0, 0, width, height).data;
        };
        value = regionDifference(read(before, a), read(after, b));
      }
    } catch {
      value = null;
    }
  }
  if (deltaCache.size > 5000) deltaCache.clear();
  deltaCache.set(key, value);
  return value;
}

/** PNG data URL of a padded crop around `box`, at most 480 px wide. Used by the HTML report. */
export function cropToDataUrl(image: LoadedImage, box: Box): string | null {
  const pad = Math.max(8, (box.y1 - box.y0) * 0.6);
  const x0 = Math.max(0, box.x0 - pad);
  const y0 = Math.max(0, box.y0 - pad);
  const x1 = Math.min(image.width, box.x1 + pad);
  const y1 = Math.min(image.height, box.y1 + pad);
  const scale = Math.min(1, 480 / (x1 - x0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((x1 - x0) * scale));
  canvas.height = Math.max(1, Math.round((y1 - y0) * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image.bitmap, x0, y0, x1 - x0, y1 - y0, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

let nextImageId = 1;

/** Decodes and validates an image file. Throws a readable message on failure. */
export async function loadImage(file: File): Promise<LoadedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > MAX_BYTES) throw new Error("Image exceeds the 20 MB limit.");
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width < 1800 ? 2 : 1;
  if (
    !bitmap.width ||
    !bitmap.height ||
    bitmap.width * bitmap.height * scale * scale > MAX_PIXELS ||
    bitmap.width * scale > MAX_WIDTH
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

export function isLarge(image: LoadedImage | null) {
  if (!image) return false;
  const factor = image.width < 1800 ? 2 : 1;
  return image.width * image.height * factor * factor > 20_000_000;
}
