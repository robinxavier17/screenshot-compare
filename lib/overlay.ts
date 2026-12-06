import { matchType } from "./core/pipeline";
import { wordDiff } from "./core/text";
import {
  SIDE_NAME,
  STATUS_LABEL,
  type Row,
  type Side,
  type Status,
  type TextItem,
} from "./core/types";

export interface OverlayMark {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OverlayBox {
  id: string;
  row: Row;
  item: TextItem;
  status: Status;
  label: string;
  /** Box position as percentages of the image. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Word highlights as percentages of the box. Only changed words for changed rows. */
  marks: OverlayMark[];
}

/** Builds the clickable highlight boxes for one viewer. */
export function buildOverlay(
  rows: Row[],
  side: Side,
  size: { width: number; height: number },
): OverlayBox[] {
  const seen = new Set<string>();
  const boxes: OverlayBox[] = [];
  for (const row of rows) {
    const item = row[side];
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    const words = item.words.length ? item.words : [item];
    const changes =
      row.status === "changed" && row.old && row.new
        ? wordDiff(row.old.text, row.new.text)[side === "old" ? "left" : "right"]
        : null;
    const boxWidth = item.x1 - item.x0 || 1;
    const boxHeight = item.y1 - item.y0 || 1;
    const marks: OverlayMark[] = [];
    let token = 0;
    for (const word of words) {
      const count = word.text.trim().split(/\s+/u).filter(Boolean).length;
      const highlight = !changes || changes.slice(token, token + count).some((p) => p.changed);
      token += count;
      if (!highlight) continue;
      marks.push({
        left: ((word.x0 - item.x0) / boxWidth) * 100,
        top: ((word.y0 - item.y0) / boxHeight) * 100,
        width: ((word.x1 - word.x0) / boxWidth) * 100,
        height: ((word.y1 - word.y0) / boxHeight) * 100,
      });
    }
    boxes.push({
      id: item.id,
      row,
      item,
      status: row.status,
      label: `${SIDE_NAME[side]}: ${item.text}, ${STATUS_LABEL[row.status]}, ${matchType(row)}`,
      left: (item.x0 / size.width) * 100,
      top: (item.y0 / size.height) * 100,
      width: (boxWidth / size.width) * 100,
      height: (boxHeight / size.height) * 100,
      marks,
    });
  }
  return boxes;
}

/**
 * Ids of every item linked to a row. Regrouped rows can share an item, so
 * selecting one highlights the whole group in both viewers.
 */
export function linkedIds(row: Row | null, rows: Row[]): Set<string> {
  const linked = new Set([row?.old?.id, row?.new?.id].filter(Boolean) as string[]);
  if (!linked.size) return linked;
  let changed = true;
  while (changed) {
    changed = false;
    for (const other of rows) {
      const pair = [other.old?.id, other.new?.id].filter(Boolean) as string[];
      if (pair.some((id) => linked.has(id)))
        for (const id of pair)
          if (!linked.has(id)) {
            linked.add(id);
            changed = true;
          }
    }
  }
  return linked;
}

export const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export function clampZoom(value: number) {
  return Math.max(0.01, Math.min(3, value));
}

export function nextZoom(value: number, direction: 1 | -1) {
  return direction > 0
    ? (ZOOMS.find((z) => z > value + 0.001) ?? 3)
    : ([...ZOOMS].reverse().find((z) => z < value - 0.001) ?? Math.min(0.25, value));
}

/** Scroll offset that keeps the point under the pointer fixed while zooming. */
export function anchoredScroll(scroll: number, pointer: number, previous: number, next: number) {
  return ((scroll + pointer) * next) / previous - pointer;
}

export function proportionalScroll(position: number, sourceRange: number, targetRange: number) {
  return sourceRange > 0
    ? Math.max(0, Math.min(1, position / sourceRange)) * Math.max(0, targetRange)
    : 0;
}
