"use client";

import { useShallow } from "zustand/react/shallow";
import { SearchIcon } from "@/components/ui/icons";
import type { ComparisonResult } from "@/lib/core/pipeline";
import { STATUSES, STATUS_LABEL, type Completeness } from "@/lib/core/types";
import { useCompareStore, type ReviewFilter } from "@/store/compare";
import { formatPixelChange, type Summary } from "@/store/selectors";

const REVIEW_FILTERS: { id: ReviewFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unreviewed", label: "To review" },
  { id: "expected", label: "Expected" },
  { id: "bug", label: "Bugs" },
];

/** Summary line, pixel stat, status chips, review filter, progress and search. */
export function ChangeFilters({
  result,
  summary,
  completeness,
}: {
  result: ComparisonResult | null;
  summary: Summary;
  completeness: Completeness | null;
}) {
  const {
    statusFilter,
    reviewFilter,
    search,
    pixelRatio,
    toggleStatus,
    setDifferencesOnly,
    setReviewFilter,
    setSearch,
  } = useCompareStore(
    useShallow((state) => ({
      statusFilter: state.statusFilter,
      reviewFilter: state.reviewFilter,
      search: state.search,
      pixelRatio: state.pixelChanges?.layer.ratio ?? null,
      toggleStatus: state.toggleStatus,
      setDifferencesOnly: state.setDifferencesOnly,
      setReviewFilter: state.setReviewFilter,
      setSearch: state.setSearch,
    })),
  );
  const reviewCounts: Record<ReviewFilter, number> = {
    all: summary.differences,
    unreviewed: summary.differences - summary.reviewed,
    expected: summary.expected,
    bug: summary.bugs,
  };
  const onlyDifferences =
    !statusFilter.same &&
    statusFilter.changed &&
    statusFilter.removed &&
    statusFilter.added &&
    statusFilter.visual;

  return (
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
      {completeness?.pixels === "failed" ? (
        <span
          data-testid="pixel-stat"
          data-state="failed"
          className="inline-flex items-center gap-1.5 rounded-full bg-changed/10 px-2.5 py-0.5 text-xs font-semibold text-changed before:size-2 before:rounded-sm before:bg-changed"
          title="The pixel comparison could not run, so visual changes were not checked"
        >
          Pixel check failed
        </span>
      ) : (
        // Only a layer for the current inputs is shown; a stale one would misreport.
        pixelRatio !== null &&
        completeness?.pixels === "ok" && (
          <span
            data-testid="pixel-stat"
            className="inline-flex items-center gap-1.5 rounded-full bg-pixel-change/10 px-2.5 py-0.5 text-xs tabular-nums before:size-2 before:rounded-sm before:bg-pixel-change"
            title="Share of pixels that differ, outside ignored areas"
          >
            {formatPixelChange(pixelRatio)}
          </span>
        )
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
            aria-pressed={statusFilter[status]}
            onClick={() => toggleStatus(status)}
            className={`status-${status} inline-flex min-h-7 items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-2 text-xs font-semibold before:size-2 before:rounded-full ${
              statusFilter[status]
                ? "border-[color-mix(in_srgb,var(--c)_35%,transparent)] bg-[color-mix(in_srgb,var(--c)_9%,var(--panel))] text-[var(--c)] before:bg-[var(--c)]"
                : "border-line text-muted before:shadow-[inset_0_0_0_1.5px_var(--muted)]"
            }`}
          >
            <span className="text-[13px] font-extrabold tabular-nums">
              {summary.counts[status]}
            </span>
            <span className={statusFilter[status] ? "" : "line-through"}>
              {STATUS_LABEL[status]}
            </span>
          </button>
        ))}
        <button
          type="button"
          className="btn btn-sm min-h-7 rounded-full text-xs"
          aria-pressed={onlyDifferences}
          onClick={() => setDifferencesOnly(!onlyDifferences)}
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
            aria-pressed={reviewFilter === id}
            onClick={() => setReviewFilter(id)}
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
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter by text…"
          className="min-h-8 w-full rounded-lg border border-line bg-panel pr-2.5 pl-8 text-ink"
        />
      </label>
    </div>
  );
}
