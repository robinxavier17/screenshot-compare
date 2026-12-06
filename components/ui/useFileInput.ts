"use client";

import { useRef, type ChangeEvent, type DragEvent, type MouseEvent } from "react";

/**
 * Props that make any element a file drop target. The element gets a
 * `data-drag` attribute while a file is over it, for styling.
 */
export function dropTargetProps(onFile: (file: File | undefined) => void) {
  return {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      event.currentTarget.setAttribute("data-drag", "true");
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node))
        event.currentTarget.removeAttribute("data-drag");
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.removeAttribute("data-drag");
      onFile(event.dataTransfer.files[0]);
    },
  };
}

/**
 * A hidden image file input plus drop handling, for any "choose a
 * screenshot" control. Render `inputProps` on an `<input>`, call `open()`
 * from a button, and spread `dropProps` on the drop area.
 */
export function useFileInput(onFile: (file: File | undefined) => void) {
  const input = useRef<HTMLInputElement>(null);
  return {
    open: () => input.current?.click(),
    dropProps: dropTargetProps(onFile),
    inputProps: {
      ref: input,
      type: "file" as const,
      accept: "image/*",
      hidden: true,
      // Keep clicks on the hidden input from reaching a clickable parent.
      onClick: (event: MouseEvent) => event.stopPropagation(),
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        onFile(event.target.files?.[0]);
        event.target.value = "";
      },
    },
  };
}
