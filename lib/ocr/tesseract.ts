"use client";

import type { Worker as TesseractWorker } from "tesseract.js";
import type { OcrLine, Side, Word } from "../core/types";
import { ocrScale, type LoadedImage } from "../image/load";
import { brightMaskRgba } from "../image/worker-client";
import { extractLines, mergeLines, overlap, stripLayout, type TesseractBlocks } from "./extract";
import type { OcrLanguage, OcrProvider, OcrReadOptions } from "./provider";

function assetUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return new URL(`${base}/ocr/${path}`, window.location.href).href;
}

/** Worker options for a language: bundled models are served by the app itself. */
function workerOptions(language: OcrLanguage) {
  return {
    workerPath: assetUrl("worker.min.js"),
    corePath: assetUrl("core"),
    // Non-bundled languages use Tesseract's default model CDN. Only the
    // model is downloaded; screenshots never leave the browser.
    ...(language.bundled ? { langPath: assetUrl("lang") } : {}),
    workerBlobURL: false,
  };
}

interface Slot {
  language: string;
  worker: Promise<TesseractWorker>;
}

/**
 * Tesseract.js adapter. One worker per side, so Before and After are read
 * in parallel. The library itself (~100 KB) is loaded on first use, which
 * keeps it out of the initial page bundle.
 */
export class TesseractProvider implements OcrProvider {
  readonly id = "tesseract";
  private slots = new Map<Side, Slot>();
  private progress = new Map<Side, (fraction: number) => void>();

  private worker(side: Side, language: OcrLanguage): Promise<TesseractWorker> {
    const slot = this.slots.get(side);
    if (slot && slot.language === language.code) return slot.worker;
    if (slot) void this.discard(side);
    const worker = (async () => {
      const { createWorker, PSM } = await import("tesseract.js");
      const created = await createWorker(language.code, 1, {
        ...workerOptions(language),
        logger: (message) => {
          if (message.status === "recognizing text") this.progress.get(side)?.(message.progress);
        },
      });
      try {
        // Sparse-text mode finds scattered UI labels better than page mode.
        await created.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
          preserve_interword_spaces: "1",
        });
        return created;
      } catch (error) {
        await created.terminate();
        throw error;
      }
    })();
    worker.catch(() => {
      if (this.slots.get(side)?.worker === worker) this.slots.delete(side);
    });
    this.slots.set(side, { language: language.code, worker });
    return worker;
  }

  /**
   * Reads an image in overlapping strips, two passes per strip: the image
   * as-is, then a light-on-dark mask that finds text on dark buttons.
   */
  async read(image: LoadedImage, side: Side, options: OcrReadOptions): Promise<OcrLine[] | null> {
    const { onProgress, isStale = () => false, language } = options;
    const worker = await this.worker(side, language);
    if (isStale()) return null;
    const scale = ocrScale(image.width);
    const width = image.width * scale;
    const height = image.height * scale;
    const { stripHeight, starts } = stripLayout(width, height, scale);
    const steps = starts.length * 2;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    const lines: OcrLine[] = [];
    const seen: Word[] = [];
    try {
      for (let index = 0; index < starts.length; index++) {
        const top = starts[index];
        canvas.height = Math.min(stripHeight, height - top);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Could not create an OCR canvas.");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, canvas.height);
        ctx.drawImage(image.bitmap, 0, -top, width, height);

        const pass = async (number: 1 | 2) => {
          const done = index * 2 + number - 1;
          this.progress.set(side, (p) => onProgress?.((done + p) / steps));
          onProgress?.(done / steps);
          const result = await worker.recognize(canvas, {}, { blocks: true });
          return extractLines(result.data as TesseractBlocks, scale);
        };

        const first = await pass(1);
        if (isStale()) return null;
        const pixels = ctx.getImageData(0, 0, width, canvas.height);
        const masked = await brightMaskRgba(pixels.data, width, canvas.height, scale);
        if (isStale()) return null;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(masked), width, canvas.height), 0, 0);
        const second = await pass(2);
        if (isStale()) return null;

        for (const line of mergeLines(first, second)) {
          const shifted = line.map((word) => ({
            ...word,
            y0: word.y0 + top / scale,
            y1: word.y1 + top / scale,
          }));
          // Strips overlap, so skip words already read in the previous strip.
          const unique = shifted.filter((word) => !seen.some((p) => overlap(p, word) > 0.3));
          if (unique.length) {
            lines.push(unique);
            seen.push(...unique);
          }
        }
      }
      onProgress?.(1);
      return lines;
    } finally {
      this.progress.delete(side);
      canvas.width = canvas.height = 0;
    }
  }

  async discard(side: Side) {
    const slot = this.slots.get(side);
    this.slots.delete(side);
    try {
      await (await slot?.worker)?.terminate();
    } catch {
      // Already gone.
    }
  }
}
