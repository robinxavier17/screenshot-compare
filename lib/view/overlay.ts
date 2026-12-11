import { matchType } from "../core/pipeline";
import { wordDiff } from "../core/text";
import {
  SIDE_NAME,
  STATUS_LABEL,
  type Row,
  type Side,
  type Status,
  type TextItem,
} from "../core/types";

interface OverlayMark {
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
  /**
   * Same rows only (UX-01): "exact" when the text is identical on both sides,
   * "equivalent" when it is equal only because of the ignore options or
   * because the pixels were identical.
   */
  match?: SameMatch;
}

type SameMatch = "exact" | "equivalent";

/** How a Same row matched; undefined for every other status. */
function sameMatch(row: Row): SameMatch | undefined {
  if (row.status !== "same") return undefined;
  return row.before && row.after && row.before.text === row.after.text ? "exact" : "equivalent";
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
      row.status === "changed" && row.before && row.after
        ? wordDiff(row.before.text, row.after.text)[side === "before" ? "left" : "right"]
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
      match: sameMatch(row),
    });
  }
  return boxes;
}

/**
 * Groups of item ids that belong together. Normally a group is one row's
 * Before and After item; a regrouped row can join several OCR items, so
 * selecting any of them highlights the whole group in both viewers.
 * Built once per result with union-find, so each lookup is O(1).
 */
export function buildLinkIndex(rows: readonly Row[]): Map<string, ReadonlySet<string>> {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    // Path compression keeps later lookups flat.
    for (let node = id; node !== root;) {
      const next = parent.get(node)!;
      parent.set(node, root);
      node = next;
    }
    return root;
  };
  for (const row of rows) {
    const ids = [row.before?.id, row.after?.id].filter((id): id is string => !!id);
    for (const id of ids) if (!parent.has(id)) parent.set(id, id);
    if (ids.length === 2) parent.set(find(ids[0]), find(ids[1]));
  }
  const groups = new Map<string, Set<string>>();
  for (const id of parent.keys()) {
    const root = find(id);
    if (!groups.has(root)) groups.set(root, new Set());
    groups.get(root)!.add(id);
  }
  const index = new Map<string, ReadonlySet<string>>();
  for (const group of groups.values()) for (const id of group) index.set(id, group);
  return index;
}

const NONE: ReadonlySet<string> = new Set();

/** Every item id linked to `row`, using an index from `buildLinkIndex`. */
export function linkedIds(
  row: Row | null,
  index: Map<string, ReadonlySet<string>>,
): ReadonlySet<string> {
  const id = row?.before?.id ?? row?.after?.id;
  return (id && index.get(id)) || NONE;
}
