"use client";

import type { ImageWorkerRequest, ImageWorkerResponse } from "@/workers/image.worker";
import { brightMask, maskToRgba } from "./pixels";

type Pending = { resolve: (value: ImageWorkerResponse) => void; reject: (error: Error) => void };
type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/**
 * Promise-based RPC over the image Web Worker. The worker is created on
 * first use; `request` returns null where workers or OffscreenCanvas are
 * unavailable, so callers can fall back to the main thread.
 */
class ImageWorkerClient {
  private worker: Worker | null = null;
  private failed = false;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private get(): Worker | null {
    if (this.worker || this.failed) return this.worker;
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
      this.failed = true;
      return null;
    }
    try {
      this.worker = new Worker(new URL("../../workers/image.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      this.failed = true;
      return null;
    }
    this.worker.onmessage = ({ data }: MessageEvent<ImageWorkerResponse>) => {
      const entry = this.pending.get(data.id);
      this.pending.delete(data.id);
      if (data.type === "error") entry?.reject(new Error(data.message));
      else entry?.resolve(data);
    };
    this.worker.onerror = () => {
      this.failed = true;
      for (const entry of this.pending.values()) entry.reject(new Error("Image worker failed"));
      this.pending.clear();
      this.worker?.terminate();
      this.worker = null;
    };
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

export const imageWorker = new ImageWorkerClient();

/** Light-on-dark text mask for the second OCR pass, built in the worker when possible. */
export async function brightMaskRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number,
): Promise<Uint8ClampedArray> {
  const reply = await imageWorker.request({ type: "mask", rgba, width, height, scale }, [
    rgba.buffer,
  ]);
  if (reply?.type === "mask") return reply.rgba;
  maskToRgba(brightMask(rgba, width, height, scale), rgba);
  return rgba;
}
