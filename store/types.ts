import type { StateCreator } from "zustand";
import type { CompareOptions } from "@/lib/core/pipeline";
import type {
  OcrLine,
  PerSide,
  Region,
  ReviewState,
  Row,
  Side,
  Status,
  ViewMode,
} from "@/lib/core/types";
import type { PixelChangeLayer } from "@/lib/image/pixel-changes";
import type { LoadedImage } from "@/lib/image/load";

/** The comparison job as a small state machine. */
export type Phase = "idle" | "loading" | "reading" | "ready" | "error";
export type Tool = "inspect" | "region";
export type ReviewFilter = "all" | "unreviewed" | "expected" | "bug";
export type Theme = "system" | "light" | "dark";

interface Toast {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

/** One-shot commands for the viewers (centre on a change, fit width…). */
export interface ViewerCommand {
  n: number;
  kind: "center" | "fit-width" | "fit-selection";
  side?: Side;
}

/** Screenshots, OCR and everything that feeds the comparison. */
export interface SessionSlice {
  images: PerSide<LoadedImage | null>;
  pending: PerSide<boolean>;
  errors: PerSide<string | null>;
  /** OCR lines by `${imageId}:${language}`. */
  ocr: Record<string, OcrLine[]>;
  phase: Phase;
  message: string;
  progress: PerSide<number | null>;
  options: CompareOptions;
  language: string;
  regions: Region[];
  pixelChanges: { key: string; layer: PixelChangeLayer } | null;
  /** Why the pixel layer failed for the inputs identified by `key` (REL-01); null when it didn't. */
  pixelFailure: { key: string; message: string } | null;

  loadFiles(files: Partial<PerSide<File | null | undefined>>): Promise<void>;
  loadExample(): Promise<void>;
  compare(): Promise<void>;
  swap(): void;
  reset(): void;
  setOptions(patch: Partial<CompareOptions>): void;
  setLanguage(code: string): void;
  addRegion(region: Region): void;
  removeRegion(id: string): void;
  clearRegions(): void;
}

/** Triage: review marks, selection, hover and list filters. */
export interface ReviewSlice {
  reviews: Record<string, ReviewState>;
  selectedKey: string;
  hoveredKey: string;
  statusFilter: Record<Status, boolean>;
  reviewFilter: ReviewFilter;
  search: string;

  setReview(row: Row, state: ReviewState | null): void;
  select(key: string, center?: boolean): void;
  hover(key: string): void;
  toggleStatus(status: Status): void;
  setDifferencesOnly(only: boolean): void;
  setReviewFilter(filter: ReviewFilter): void;
  setSearch(search: string): void;
}

/** How the screenshots are shown: view mode, zoom, tools and viewer commands. */
export interface ViewSlice {
  view: ViewMode;
  /** True once the user picks a view; until then the layout follows the screenshots' shape. */
  layoutChosen: boolean;
  /** Swipe position or Blend amount, 0–100. */
  mix: number;
  showPixelChanges: boolean;
  tool: Tool;
  zoom: PerSide<number>;
  active: Side;
  linkedZoom: boolean;
  linkedScroll: boolean;
  focus: Side | null;
  command: ViewerCommand;

  setView(view: ViewMode): void;
  setMix(mix: number): void;
  setShowPixelChanges(show: boolean): void;
  setTool(tool: Tool): void;
  setZoom(side: Side, zoom: number): void;
  setActive(side: Side): void;
  toggleLinkedZoom(): void;
  toggleLinkedScroll(): void;
  setFocus(side: Side | null): void;
  sendCommand(kind: ViewerCommand["kind"], side?: Side): void;
}

/** App chrome that outlives a comparison: theme, help and toasts. */
export interface UiSlice {
  theme: Theme;
  helpOpen: boolean;
  toasts: Toast[];

  setTheme(theme: Theme): void;
  setHelpOpen(open: boolean): void;
  toast(text: string, tone?: Toast["tone"]): void;
  dismissToast(id: number): void;
}

export type CompareStore = SessionSlice & ReviewSlice & ViewSlice & UiSlice;

/** A slice creator with access to the whole store. */
export type Slice<T> = StateCreator<CompareStore, [], [], T>;

/** Only the data fields of a slice, for initial values and resets. */
export type DataOf<T> = {
  [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K];
};
