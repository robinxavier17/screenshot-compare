import { wordDiff } from "@/lib/core/text";
import type { Row, Side } from "@/lib/core/types";

/** Row text for one side, with changed words marked as <del> or <ins>. */
export function DiffText({ row, side }: { row: Row; side: Side }) {
  const item = row[side];
  if (!item) return <span className="text-muted italic">No matching text</span>;
  if (row.status !== "changed" || !row.before || !row.after) return <>{item.text}</>;
  const parts = wordDiff(row.before.text, row.after.text)[side === "before" ? "left" : "right"];
  return (
    <>
      {parts.map((part, index) => (
        <span key={index}>
          {index > 0 && " "}
          {part.changed ? (
            side === "before" ? (
              <del className="rounded-[3px] bg-removed/15 px-0.5 text-removed">{part.text}</del>
            ) : (
              <ins className="rounded-[3px] bg-added/15 px-0.5 font-semibold text-added no-underline">
                {part.text}
              </ins>
            )
          ) : (
            part.text
          )}
        </span>
      ))}
    </>
  );
}
