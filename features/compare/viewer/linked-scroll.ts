import type { Side } from "@/lib/core/types";
import { proportionalScroll } from "@/lib/view/zoom";

/** The scroll containers of both viewers, registered while mounted. */
export const viewports: Record<Side, HTMLDivElement | null> = { before: null, after: null };

/** Non-zero while a programmatic scroll is settling; identifies the latest one. */
let scrollGuard = 0;

/** True while a programmatic scroll is settling; linked scrolling ignores it. */
const isProgrammaticScroll = () => scrollGuard !== 0;

/** Runs a programmatic scroll without letting linked scrolling echo it back. */
export function withoutScrollSync(action: () => void) {
  const token = ++scrollGuard;
  action();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (scrollGuard === token) scrollGuard = 0;
    }),
  );
}

/** Scrolls the other viewer to the same relative position as `side`. */
export function syncScrollFrom(side: Side) {
  const source = viewports[side];
  const target = viewports[side === "before" ? "after" : "before"];
  if (!source || !target || isProgrammaticScroll()) return;
  withoutScrollSync(() => {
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
