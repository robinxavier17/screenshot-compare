"use client";

import { useEffect, useRef, useState } from "react";
import { reviewKey } from "@/lib/core/pipeline";
import type { Row, Side, ViewMode } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";

const VIEW_ORDER: ViewMode[] = ["side", "stacked", "swipe", "blend"];

const isEditing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * Global keyboard shortcuts, clipboard paste and stray-drop handling.
 * Returns whether Space is held (for panning).
 */
export function useShortcuts(navigate: (direction: 1 | -1) => void, selected: Row | null) {
  const [spaceDown, setSpaceDown] = useState(false);
  const latest = useRef({ navigate, selected });
  useEffect(() => {
    latest.current = { navigate, selected };
  });

  useEffect(() => {
    const store = useCompareStore.getState;
    const onKeyDown = (event: KeyboardEvent) => {
      const state = store();
      if (event.key === "Escape") {
        if (state.helpOpen) return;
        if (state.tool === "region") state.setTool("inspect");
        else state.setFocus(null);
        return;
      }
      if (
        state.helpOpen ||
        isEditing(event.target) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      if (event.code === "Space") {
        const target = event.target as HTMLElement | null;
        if (target?.closest("button, a, [role=listitem]") && target.dataset.testid !== "highlight")
          return;
        event.preventDefault();
        setSpaceDown(true);
        return;
      }
      const key = event.key.toLowerCase();
      const { navigate: go, selected: row } = latest.current;
      const actions: Record<string, () => void> = {
        n: () => go(1),
        p: () => go(-1),
        v: () =>
          state.setView(VIEW_ORDER[(VIEW_ORDER.indexOf(state.view) + 1) % VIEW_ORDER.length]),
        r: () => state.setTool(state.tool === "region" ? "inspect" : "region"),
        e: () =>
          row &&
          row.status !== "same" &&
          state.setReview(row, review(row) === "expected" ? null : "expected"),
        b: () =>
          row &&
          row.status !== "same" &&
          state.setReview(row, review(row) === "bug" ? null : "bug"),
        "?": () => state.setHelpOpen(true),
      };
      const action = actions[event.key === "?" ? "?" : key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    const review = (row: Row) => store().reviews[reviewKey(row)];
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceDown(false);
    };
    const onBlur = () => setSpaceDown(false);
    const onPaste = (event: ClipboardEvent) => {
      const items = [...(event.clipboardData?.items ?? [])];
      const file = items.find((item) => item.type.startsWith("image/"))?.getAsFile();
      if (!file) {
        if (items.some((item) => item.kind === "file"))
          store().toast("The clipboard does not contain a supported image.", "error");
        return;
      }
      event.preventDefault();
      const state = store();
      const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
        "[data-side]",
      );
      const side =
        (focused?.dataset.side as Side | undefined) ??
        (!state.images.before ? "before" : !state.images.after ? "after" : state.active);
      void state.loadFiles({ [side]: file });
    };
    const onStrayDrop = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (event.type === "drop")
        store().toast("Drop the image onto the Before or After area.", "error");
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("paste", onPaste);
    document.addEventListener("dragover", onStrayDrop);
    document.addEventListener("drop", onStrayDrop);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("dragover", onStrayDrop);
      document.removeEventListener("drop", onStrayDrop);
    };
  }, []);

  return spaceDown;
}
