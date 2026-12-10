"use client";

import { memo } from "react";
import { BugIcon, CheckIcon } from "@/components/ui/icons";
import { VISUAL_DESCRIPTION, matchType, rowKey } from "@/lib/core/pipeline";
import { STATUS_LABEL, type ReviewState, type Row } from "@/lib/core/types";
import { useCompareStore } from "@/store/compare";
import { DiffText } from "../DiffText";

/** OCR confidence (percent) below which a card warns the reader to check. */
const LOW_CONFIDENCE = 70;

/**
 * One row of the changes list: status, before and after text with the
 * changed words marked, and the Expected / Bug review buttons.
 */
export const ChangeCard = memo(function ChangeCard({
  row,
  index,
  selected,
  hovered,
  review,
}: {
  row: Row;
  index: number;
  selected: boolean;
  hovered: boolean;
  review: ReviewState | undefined;
}) {
  // Actions are read at call time, so a long list adds no store subscriptions.
  const { select, hover, setReview } = useCompareStore.getState();
  const key = rowKey(row);
  const confidence = Math.min(
    ...[row.before, row.after].filter(Boolean).map((i) => i!.confidence ?? 100),
  );
  const toggle = (state: ReviewState) => setReview(row, review === state ? null : state);

  return (
    <div
      role="listitem"
      data-testid="change"
      data-status={row.status}
      data-review={review ?? "none"}
      aria-current={selected || undefined}
      className={`status-${row.status} group mx-2 mb-1.5 cursor-pointer rounded-[10px] border bg-panel px-3 py-2.5 shadow-[inset_3px_0_var(--c)] transition-colors ${
        selected
          ? "border-accent ring-2 ring-accent/30"
          : hovered
            ? "border-line-strong"
            : "border-line"
      }`}
      onClick={() => select(key)}
      onMouseEnter={() => hover(key)}
      onMouseLeave={() => hover("")}
    >
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--c)] before:size-[7px] before:rounded-full before:bg-[var(--c)]"
          data-index={index}
          onClick={(event) => {
            event.stopPropagation();
            select(key);
          }}
          aria-label={
            row.visual
              ? `${STATUS_LABEL[row.status]}: ${VISUAL_DESCRIPTION[row.visual]}`
              : `${STATUS_LABEL[row.status]}: ${row.before?.text ?? ""} ${row.after ? `to ${row.after.text}` : ""}`
          }
        >
          {STATUS_LABEL[row.status]}
        </button>
        <span className="text-muted">
          {matchType(row)}
          {row.score !== null && row.status !== "same" ? ` · ${Math.round(row.score * 100)}%` : ""}
        </span>
        {row.numberChanged && (
          <span
            data-testid="number-changed"
            className="rounded-full bg-changed/10 px-2 py-px text-[11px] font-semibold text-changed"
            title="A number's digits, sign, currency, separators or % sign changed"
          >
            Number changed
          </span>
        )}
        {review && (
          <span
            className={`ml-auto rounded-full px-2 py-px text-[11px] font-bold ${
              review === "bug" ? "bg-removed/12 text-removed" : "bg-added/12 text-added"
            }`}
          >
            {review === "bug" ? "Bug" : "Expected"}
          </span>
        )}
      </div>
      {row.visual ? (
        <p data-testid="visual-description" className="mt-1.5 leading-snug text-muted">
          {VISUAL_DESCRIPTION[row.visual]} Check the highlighted area.
        </p>
      ) : (
        <div className="mt-1.5 grid grid-cols-[42px_minmax(0,1fr)] gap-x-2 gap-y-0.5 leading-snug">
          <span className="pt-px text-[10.5px] font-bold tracking-wider text-muted">BEFORE</span>
          <span className="break-words">
            <DiffText row={row} side="before" />
          </span>
          <span className="pt-px text-[10.5px] font-bold tracking-wider text-accent">AFTER</span>
          <span className="break-words">
            <DiffText row={row} side="after" />
          </span>
        </div>
      )}
      {confidence < LOW_CONFIDENCE && (
        <p className="mt-1 text-[11.5px] font-semibold text-changed">
          Low OCR confidence ({Math.round(confidence)}%): check the screenshot.
        </p>
      )}
      {row.status !== "same" && (
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            className="btn btn-sm min-h-7 text-xs"
            aria-pressed={review === "expected"}
            onClick={(event) => {
              event.stopPropagation();
              toggle("expected");
            }}
            title="Mark as an intended change (E)"
          >
            <CheckIcon size={13} /> Expected
          </button>
          <button
            type="button"
            className="btn btn-sm min-h-7 text-xs aria-pressed:border-removed/50! aria-pressed:bg-removed/10! aria-pressed:text-removed!"
            aria-pressed={review === "bug"}
            onClick={(event) => {
              event.stopPropagation();
              toggle("bug");
            }}
            title="Mark as a bug (B)"
          >
            <BugIcon size={13} /> Bug
          </button>
        </div>
      )}
    </div>
  );
});
