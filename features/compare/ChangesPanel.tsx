"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { BugIcon, CheckIcon, SearchIcon } from "@/components/ui/icons";
import { matchType, reviewKey, rowKey, type ComparisonResult } from "@/lib/core/pipeline";
import { STATUSES, STATUS_LABEL, type ReviewState, type Row } from "@/lib/core/types";
import { useCompareStore, type ReviewFilter } from "@/store/compare";
import type { Summary } from "@/store/selectors";
import { DiffText } from "./DiffText";

const REVIEW_FILTERS: { id: ReviewFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unreviewed", label: "To review" },
  { id: "expected", label: "Expected" },
  { id: "bug", label: "Bugs" },
];

const ChangeCard = memo(function ChangeCard({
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
  const { select, hover, setReview } = useCompareStore(
    useShallow((s) => ({ select: s.select, hover: s.hover, setReview: s.setReview })),
  );
  const key = rowKey(row);
  const confidence = Math.min(
    ...[row.old, row.new].filter(Boolean).map((i) => i!.confidence ?? 100),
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
          onClick={(e) => {
            e.stopPropagation();
            select(key);
          }}
          aria-label={`${STATUS_LABEL[row.status]}: ${row.old?.text ?? ""} ${row.new ? `to ${row.new.text}` : ""}`}
        >
          {STATUS_LABEL[row.status]}
        </button>
        <span className="text-muted">
          {matchType(row)}
          {row.score !== null && row.status !== "same" ? ` · ${Math.round(row.score * 100)}%` : ""}
        </span>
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
      <div className="mt-1.5 grid grid-cols-[42px_minmax(0,1fr)] gap-x-2 gap-y-0.5 leading-snug">
        <span className="pt-px text-[10.5px] font-bold tracking-wider text-muted">BEFORE</span>
        <span className="break-words">
          <DiffText row={row} side="old" />
        </span>
        <span className="pt-px text-[10.5px] font-bold tracking-wider text-accent">AFTER</span>
        <span className="break-words">
          <DiffText row={row} side="new" />
        </span>
      </div>
      {confidence < 70 && (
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
            onClick={(e) => {
              e.stopPropagation();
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
            onClick={(e) => {
              e.stopPropagation();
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

export function ChangesPanel({
  result,
  rows,
  summary,
  selected,
  hoveredIds,
  onNavigate,
}: {
  result: ComparisonResult | null;
  rows: Row[];
  summary: Summary;
  selected: Row | null;
  hoveredIds: Set<string>;
  onNavigate: (direction: 1 | -1) => void;
}) {
  const s = useCompareStore(
    useShallow((state) => ({
      statusFilter: state.statusFilter,
      reviewFilter: state.reviewFilter,
      search: state.search,
      reviews: state.reviews,
      heat: state.heat,
      toggleStatus: state.toggleStatus,
      setDifferencesOnly: state.setDifferencesOnly,
      setReviewFilter: state.setReviewFilter,
      setSearch: state.setSearch,
    })),
  );
  const scroller = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual is not compiler-safe
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 118,
    overscan: 6,
    getItemKey: (index) => rowKey(rows[index]),
  });
  const selectedKey = rowKey(selected);
  const selectedIndex = rows.findIndex((row) => rowKey(row) === selectedKey);
  useEffect(() => {
    if (selectedIndex >= 0) virtualizer.scrollToIndex(selectedIndex, { align: "auto" });
  }, [selectedIndex, virtualizer]);

  const differences = rows.filter((r) => r.status !== "same");
  const position = selected ? differences.findIndex((r) => rowKey(r) === selectedKey) + 1 : 0;
  const reviewCounts: Record<ReviewFilter, number> = {
    all: summary.differences,
    unreviewed: summary.differences - summary.reviewed,
    expected: summary.expected,
    bug: summary.bugs,
  };
  const onlyDifferences =
    !s.statusFilter.same &&
    s.statusFilter.changed &&
    s.statusFilter.removed &&
    s.statusFilter.added;

  return (
    <aside aria-label="Changes" className="flex min-h-0 flex-col border-line bg-bg lg:border-l">
      <div className="space-y-2.5 border-b border-line px-3.5 pt-3 pb-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <strong data-testid="summary" className="text-xl font-bold tracking-tight tabular-nums">
            {result ? `${summary.matched}% matched` : "No comparison yet"}
          </strong>
          {result && (
            <span className="text-xs text-muted tabular-nums">
              {summary.found} of {summary.total} Before elements found in After
            </span>
          )}
        </div>
        {s.heat && (
          <span
            data-testid="pixel-stat"
            className="inline-flex items-center gap-1.5 rounded-full bg-heat/10 px-2.5 py-0.5 text-xs tabular-nums before:size-2 before:rounded-sm before:bg-heat"
            title="Share of pixels that differ, outside ignored areas"
          >
            {s.heat.layer.ratio === 0
              ? "Pixels identical"
              : `${s.heat.layer.ratio < 0.001 ? "<0.1" : (s.heat.layer.ratio * 100).toFixed(s.heat.layer.ratio < 0.1 ? 1 : 0)}% of pixels changed`}
          </span>
        )}
        <div
          className="flex flex-wrap gap-1.5"
          data-testid="chips"
          role="group"
          aria-label="Show statuses"
        >
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={s.statusFilter[status]}
              onClick={() => s.toggleStatus(status)}
              className={`status-${status} inline-flex min-h-7 items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-2 text-xs font-semibold before:size-2 before:rounded-full ${
                s.statusFilter[status]
                  ? "border-[color-mix(in_srgb,var(--c)_35%,transparent)] bg-[color-mix(in_srgb,var(--c)_9%,var(--panel))] text-[var(--c)] before:bg-[var(--c)]"
                  : "border-line text-muted before:shadow-[inset_0_0_0_1.5px_var(--muted)]"
              }`}
            >
              <span className="text-[13px] font-extrabold tabular-nums">
                {summary.counts[status]}
              </span>
              <span className={s.statusFilter[status] ? "" : "line-through"}>
                {STATUS_LABEL[status]}
              </span>
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm min-h-7 rounded-full text-xs"
            aria-pressed={onlyDifferences}
            onClick={() => s.setDifferencesOnly(!onlyDifferences)}
          >
            Differences only
          </button>
        </div>
        <div className="segmented w-full" role="group" aria-label="Review filter">
          {REVIEW_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="btn btn-sm min-h-7 flex-1 px-1.5 text-xs"
              aria-pressed={s.reviewFilter === id}
              onClick={() => s.setReviewFilter(id)}
            >
              {label} <span className="tabular-nums opacity-70">{reviewCounts[id]}</span>
            </button>
          ))}
        </div>
        {summary.differences > 0 && (
          <div
            className="flex items-center gap-2 text-xs text-muted"
            title="Changes marked Expected or Bug"
          >
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-accent transition-[width]"
                style={{ width: `${(summary.reviewed / summary.differences) * 100}%` }}
              />
            </div>
            <span className="tabular-nums" data-testid="review-progress">
              {summary.reviewed} of {summary.differences} reviewed
            </span>
          </div>
        )}
        <label className="relative block">
          <span className="sr-only">Search changes</span>
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted">
            <SearchIcon size={14} />
          </span>
          <input
            type="search"
            value={s.search}
            onChange={(e) => s.setSearch(e.target.value)}
            placeholder="Filter by text…"
            className="min-h-8 w-full rounded-lg border border-line bg-panel pr-2.5 pl-8 text-ink"
          />
        </label>
      </div>

      <div
        ref={scroller}
        role="list"
        aria-label="Changes list"
        data-testid="changes"
        className="min-h-48 flex-1 overflow-auto pt-2"
      >
        {!rows.length && (
          <p className="px-4 py-6 text-center text-muted">
            {result
              ? result.rows.length
                ? "No changes match the current filters."
                : "No recognised text to compare."
              : "Changes will appear here."}
          </p>
        )}
        <div style={{ height: virtualizer.getTotalSize() }} className="relative">
          {virtualizer.getVirtualItems().map((virtual) => {
            const row = rows[virtual.index];
            const key = rowKey(row);
            return (
              <div
                key={virtual.key}
                data-index={virtual.index}
                ref={virtualizer.measureElement}
                className="absolute inset-x-0"
                style={{ transform: `translateY(${virtual.start}px)` }}
              >
                <ChangeCard
                  row={row}
                  index={virtual.index}
                  selected={key === selectedKey}
                  hovered={[row.old?.id, row.new?.id].some((id) => id && hoveredIds.has(id))}
                  review={s.reviews[reviewKey(row)]}
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-line bg-panel px-3 py-2 text-xs text-muted">
        <button
          type="button"
          className="btn btn-sm"
          disabled={!differences.length}
          onClick={() => onNavigate(-1)}
          title="Previous change (P)"
        >
          ← Prev
        </button>
        <span
          className="min-w-14 text-center font-semibold text-ink tabular-nums"
          data-testid="difference-count"
        >
          {position} of {differences.length}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!differences.length}
          onClick={() => onNavigate(1)}
          title="Next change (N)"
        >
          Next →
        </button>
        <span
          className="ml-auto hidden whitespace-nowrap 2xl:inline"
          title="N/P move between changes; E/B mark Expected/Bug"
        >
          <kbd className="kbd">N</kbd> <kbd className="kbd">P</kbd> <kbd className="kbd">E</kbd>{" "}
          <kbd className="kbd">B</kbd>
        </span>
      </div>
    </aside>
  );
}
