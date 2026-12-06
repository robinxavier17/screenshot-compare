import type { TextItem, Word } from "@/lib/core/types";

export function word(text: string, x0 = 100, y0 = 400, confidence = 94): Word {
  return { text, x0, y0, x1: x0 + 100, y1: y0 + 40, confidence };
}

export function item(id: string, text: string, x0 = 100, y0 = 400, width = 100): TextItem {
  const w = { ...word(text, x0, y0), x1: x0 + width };
  return { id, text, words: [w], x0, y0, x1: w.x1, y1: w.y1, confidence: 94 };
}

export const SIZE = { width: 2000, height: 4000 };
export const OPTIONS = { ignoreCase: true, ignorePunctuation: true, threshold: 0.75 };
