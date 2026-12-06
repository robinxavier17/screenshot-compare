import type { OcrLine, Side } from "../core/types";
import type { LoadedImage } from "../image/client";

/**
 * Adapter interface for OCR engines. The app only talks to this, so a
 * different engine (a native or cloud OCR, a WebGPU model) can be added
 * without touching the comparison or the UI.
 */
export interface OcrProvider {
  readonly id: string;
  read(image: LoadedImage, side: Side, options: OcrReadOptions): Promise<OcrLine[] | null>;
  /** Drops a failed or unneeded worker so the next read starts fresh. */
  discard(side: Side): Promise<void>;
}

export interface OcrReadOptions {
  language: OcrLanguage;
  /** Progress for this image, 0–1. */
  onProgress?: (fraction: number) => void;
  /** Returns true when the read should be abandoned (for example after Reset). */
  isStale?: () => boolean;
}

export interface OcrLanguage {
  /** Tesseract language code. */
  code: string;
  label: string;
  /** English ships with the app; other models are fetched once, then cached by the browser. */
  bundled: boolean;
}

export const OCR_LANGUAGES: readonly OcrLanguage[] = [
  { code: "eng", label: "English", bundled: true },
  { code: "deu", label: "German", bundled: false },
  { code: "fra", label: "French", bundled: false },
  { code: "spa", label: "Spanish", bundled: false },
  { code: "ita", label: "Italian", bundled: false },
  { code: "por", label: "Portuguese", bundled: false },
  { code: "nld", label: "Dutch", bundled: false },
  { code: "pol", label: "Polish", bundled: false },
  { code: "hin", label: "Hindi", bundled: false },
  { code: "mal", label: "Malayalam", bundled: false },
  { code: "jpn", label: "Japanese", bundled: false },
  { code: "chi_sim", label: "Chinese (Simplified)", bundled: false },
];

export function languageByCode(code: string): OcrLanguage {
  return OCR_LANGUAGES.find((l) => l.code === code) ?? OCR_LANGUAGES[0];
}
