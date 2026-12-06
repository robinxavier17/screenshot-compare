import type { ComponentProps } from "react";

/** A small toolbar button that shows an on/off state through aria-pressed. */
export function ToggleButton({
  pressed,
  className = "",
  ...props
}: { pressed: boolean } & Omit<ComponentProps<"button">, "type" | "aria-pressed">) {
  return (
    <button type="button" className={`btn btn-sm ${className}`} aria-pressed={pressed} {...props} />
  );
}
