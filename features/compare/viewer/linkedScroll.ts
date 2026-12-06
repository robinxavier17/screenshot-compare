import type { Side } from "@/lib/core/types";
import { proportionalScroll } from "@/lib/view/zoom";

/** The scroll containers of both viewers, registered while mounted. */
export const viewports: Record<Side, HTMLDivElement | null> = { old: null, new: null };

let guard = 0;

/** True while a programmatic scroll is settling; linked scrolling ignores it. */
const isGuarded = () => guard !== 0;

/** Runs a programmatic scroll without letting linked scrolling echo it back. */
export function guarded(action: () => void) {
  const token = ++guard;
  action();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (guard === token) guard = 0;
    }),
  );
}

/** Scrolls the other viewer to the same relative position as `side`. */
export function syncFrom(side: Side) {
  const source = viewports[side];
  const target = viewports[side === "old" ? "new" : "old"];
  if (!source || !target || isGuarded()) return;
  guarded(() => {
    target.scrollTop = proportionalScroll(
      source.scrollTop,
      source.scrollHeight - source.clientHeight,
      target.scrollHeight - target.clientHeight,
    );
    target.scrollLeft = proportionalScroll(
      source.scrollLeft,
      source.scrollWidth - source.clientWidth,
      target.scrollWidth - target.clientWidth,
    );
  });
}
