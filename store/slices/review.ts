import { reviewKey } from "@/lib/core/pipeline";
import type { Status } from "@/lib/core/types";
import type { DataOf, ReviewFilter, ReviewSlice, Slice } from "../types";

export const DIFFERENCES_ONLY: Record<Status, boolean> = {
  changed: true,
  removed: true,
  added: true,
  visual: true,
  same: false,
};
const EVERYTHING: Record<Status, boolean> = {
  changed: true,
  removed: true,
  added: true,
  visual: true,
  same: true,
};

export const initialReview: DataOf<ReviewSlice> = {
  reviews: {},
  selectedKey: "",
  hoveredKey: "",
  statusFilter: DIFFERENCES_ONLY,
  reviewFilter: "all" as ReviewFilter,
  search: "",
};

export const createReviewSlice: Slice<ReviewSlice> = (set) => ({
  ...initialReview,

  setReview(row, state) {
    const key = reviewKey(row);
    set((s) => {
      const reviews = { ...s.reviews };
      if (state) reviews[key] = state;
      else delete reviews[key];
      return { reviews };
    });
  },
  select(key, center = true) {
    // Selecting also asks the viewers to centre on the change.
    set((s) => ({
      selectedKey: key,
      command: center && key ? { n: s.command.n + 1, kind: "center" } : s.command,
    }));
  },
  hover: (hoveredKey) => set({ hoveredKey }),
  toggleStatus: (status) =>
    set((s) => ({ statusFilter: { ...s.statusFilter, [status]: !s.statusFilter[status] } })),
  setDifferencesOnly: (only) => set({ statusFilter: only ? DIFFERENCES_ONLY : EVERYTHING }),
  setReviewFilter: (reviewFilter) => set({ reviewFilter }),
  setSearch: (search) => set({ search }),
});
