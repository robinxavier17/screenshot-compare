import { incompletenessNotes } from "../core/completeness";
import { VISUAL_DESCRIPTION, VISUAL_KIND_LABEL, matchType, reviewKey } from "../core/pipeline";
import { wordDiff } from "../core/text";
import {
  REVIEW_LABEL,
  STATUS_LABEL,
  type Box,
  type Completeness,
  type ReviewState,
  type Row,
  type Side,
  type TextItem,
} from "../core/types";

export interface ExportContext {
  rows: Row[];
  reviews: Record<string, ReviewState>;
  names: Record<Side, string>;
  summary: {
    matched: string;
    pixelChange: string | null;
    ignoredRegions: number;
    /** Alignment offset of the pixel diff, in After px (REL-06); omitted by older callers. */
    pixelOffset?: number | null;
  };
  /** What the comparison covered (ADR-0007). Optional so older callers keep working. */
  completeness?: Completeness;
  /** Returns a PNG data URL of a padded crop around `box`, used by the HTML report. */
  crop?: (side: Side, box: Box) => string | null;
  generatedAt?: Date;
}

/** Registry pattern: each format is one entry; the UI lists them automatically. */
export interface Exporter {
  id: string;
  label: string;
  description: string;
  extension: string;
  mime: string;
  /** Copy to the clipboard instead of downloading. */
  clipboard?: boolean;
  build(context: ExportContext): string;
}

const review = (ctx: ExportContext, row: Row) => {
  const state = ctx.reviews[reviewKey(row)];
  return state ? REVIEW_LABEL[state] : "";
};

const box = (item: TextItem | null) =>
  item
    ? `${Math.round(item.x0)},${Math.round(item.y0)} ${Math.round(item.x1 - item.x0)}x${Math.round(item.y1 - item.y0)}`
    : "";

const percent = (row: Row) => (row.score === null ? "" : `${Math.round(row.score * 100)}%`);

export const markdownExporter: Exporter = {
  id: "markdown",
  label: "Copy as Markdown",
  description: "A table to paste into a ticket or pull request",
  extension: "md",
  mime: "text/markdown",
  clipboard: true,
  build(ctx) {
    const escape = (value?: string) =>
      String(value || "—")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/([\\|`*_[\]])/g, "\\$1")
        .replace(/[\r\n]+/g, " ");
    const notes = ctx.completeness ? incompletenessNotes(ctx.completeness) : [];
    return [
      ...(notes.length ? [`> **Incomplete comparison.** ${notes.join(" ")}`, ""] : []),
      "| Status | Before | After | Similarity | Review |",
      "| --- | --- | --- | --- | --- |",
      ...ctx.rows.map(
        (r) =>
          `| ${STATUS_LABEL[r.status]}${r.regrouped ? " (regrouped)" : ""}${r.repositioned ? " (matched by position)" : ""}${r.visual ? ` (${VISUAL_KIND_LABEL[r.visual]})` : ""} | ${escape(r.before?.text)} | ${escape(r.after?.text)} | ${percent(r) || "—"} | ${review(ctx, r) || "—"} |`,
      ),
    ].join("\n");
  },
};

export const csvExporter: Exporter = {
  id: "csv",
  label: "Download CSV",
  description: "For spreadsheets, with positions and review status",
  extension: "csv",
  mime: "text/csv;charset=utf-8",
  build(ctx) {
    const cell = (value: unknown) => {
      let text = String(value ?? "");
      // Stop spreadsheets from running OCR text as a formula.
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    return [
      [
        "Status",
        "Before",
        "After",
        "Similarity",
        "Match",
        "Review",
        "Before box (x,y wxh)",
        "After box (x,y wxh)",
      ],
      ...ctx.rows.map((r) => [
        STATUS_LABEL[r.status],
        r.before?.text,
        r.after?.text,
        percent(r),
        matchType(r),
        review(ctx, r),
        box(r.before),
        box(r.after),
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n");
  },
};

export const jsonExporter: Exporter = {
  id: "json",
  label: "Download JSON",
  description: "Machine-readable, for CI scripts and other tools",
  extension: "json",
  mime: "application/json",
  build(ctx) {
    const item = (i: TextItem | null) =>
      i && {
        text: i.text,
        confidence: Math.round(i.confidence),
        box: {
          x: Math.round(i.x0),
          y: Math.round(i.y0),
          width: Math.round(i.x1 - i.x0),
          height: Math.round(i.y1 - i.y0),
        },
      };
    return JSON.stringify(
      {
        generatedAt: (ctx.generatedAt ?? new Date()).toISOString(),
        before: ctx.names.before,
        after: ctx.names.after,
        summary: ctx.summary,
        completeness: ctx.completeness ?? null,
        changes: ctx.rows.map((r) => ({
          status: r.status,
          match: matchType(r),
          similarity: r.score,
          numberChanged: !!r.numberChanged,
          visual: r.visual ? { kind: r.visual } : null,
          review: ctx.reviews[reviewKey(r)] ?? null,
          before: item(r.before),
          after: item(r.after),
        })),
      },
      null,
      2,
    );
  },
};

/** A warning paragraph listing what the comparison did not cover; empty when complete. */
const incompleteBanner = (completeness: Completeness | undefined) => {
  const notes = completeness ? incompletenessNotes(completeness) : [];
  return notes.length
    ? `<p class="incomplete" role="note"><strong>Incomplete comparison.</strong> ${notes.map(html).join(" ")}</p>\n`
    : "";
};

const html = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function diffHtml(row: Row, side: Side): string {
  if (row.visual) return `<span class="none">${VISUAL_DESCRIPTION[row.visual]}</span>`;
  const item = row[side];
  if (!item) return '<span class="none">No matching text</span>';
  if (row.status !== "changed" || !row.before || !row.after) return html(item.text);
  return wordDiff(row.before.text, row.after.text)
    [side === "before" ? "left" : "right"].map((p) =>
      p.changed
        ? `<${side === "before" ? "del" : "ins"}>${html(p.text)}</${side === "before" ? "del" : "ins"}>`
        : html(p.text),
    )
    .join(" ");
}

export const htmlExporter: Exporter = {
  id: "html",
  label: "Download HTML report",
  description: "Self-contained page with image crops, for sharing",
  extension: "html",
  mime: "text/html;charset=utf-8",
  build(ctx) {
    const date = (ctx.generatedAt ?? new Date()).toLocaleString("en-GB");
    const crop = (row: Row, side: Side) => {
      const item = row[side];
      const url = item && ctx.crop?.(side, item);
      return url ? `<img src="${url}" alt="${side === "before" ? "Before" : "After"} crop">` : "";
    };
    const changes = ctx.rows
      .map((r) => {
        const state = ctx.reviews[reviewKey(r)];
        return `<article class="change ${r.status}">
  <header><span class="badge">${STATUS_LABEL[r.status]}</span><span class="meta">${html(matchType(r))}${r.score !== null ? ` · ${Math.round(r.score * 100)}% similar` : ""}</span>${state ? `<span class="review ${state}">${REVIEW_LABEL[state]}</span>` : ""}</header>
  <div class="sides">
    <div><h3>Before</h3><p>${diffHtml(r, "before")}</p>${crop(r, "before")}</div>
    <div><h3>After</h3><p>${diffHtml(r, "after")}</p>${crop(r, "after")}</div>
  </div>
</article>`;
      })
      .join("\n");
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screenshot Compare report – ${html(ctx.names.before)} vs ${html(ctx.names.after)}</title>
<style>
body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#131820;background:#f4f6f9}
main{max-width:1100px;margin:auto;padding:32px 20px}
h1{margin:0 0 4px;font-size:22px}h3{margin:0 0 4px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#586372}
.facts{display:flex;flex-wrap:wrap;gap:8px 20px;margin:16px 0 24px;color:#586372}.facts b{color:#131820}
.incomplete{margin:0 0 24px;padding:12px 16px;border:1px solid #e0a43a;border-radius:8px;background:#fff7e6;color:#5c3b00}
.change{background:#fff;border:1px solid #dde2e9;border-left:4px solid var(--c);border-radius:10px;padding:14px 16px;margin-bottom:12px}
.change header{display:flex;gap:10px;align-items:center;margin-bottom:8px}.badge{font-weight:700;color:var(--c)}.meta{color:#586372;font-size:12px}
.review{margin-left:auto;font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px}.review.bug{background:#fde8ea;color:#be2a35}.review.expected{background:#e3f4ea;color:#18793a}
.sides{display:grid;grid-template-columns:1fr 1fr;gap:16px}.sides p{margin:0 0 8px}
img{max-width:100%;border:1px solid #dde2e9;border-radius:6px;background:#fff}
del{color:#be2a35;background:#be2a3520;text-decoration:line-through}ins{color:#18793a;background:#18793a22;text-decoration:none;font-weight:600}
.none{color:#586372;font-style:italic}
.changed{--c:#1d5fbf}.removed{--c:#be2a35}.added{--c:#7a5800}.visual{--c:#b0105a}.same{--c:#586372}
@media(max-width:700px){.sides{grid-template-columns:1fr}}
</style>
</head>
<body><main>
<h1>Screenshot Compare report</h1>
<div class="facts"><span>Before <b>${html(ctx.names.before)}</b></span><span>After <b>${html(ctx.names.after)}</b></span><span><b>${html(ctx.summary.matched)}</b></span>${ctx.summary.pixelChange ? `<span><b>${html(ctx.summary.pixelChange)}</b></span>` : ""}<span><b>${ctx.rows.length}</b> change${ctx.rows.length === 1 ? "" : "s"}</span>${ctx.summary.ignoredRegions ? `<span><b>${ctx.summary.ignoredRegions}</b> ignored region${ctx.summary.ignoredRegions === 1 ? "" : "s"}</span>` : ""}<span>Generated ${html(date)}</span></div>
${incompleteBanner(ctx.completeness)}${changes || (ctx.completeness?.textCompared === false ? "<p>The text was not compared.</p>" : "<p>No differences found.</p>")}
</main></body></html>`;
  },
};

export const EXPORTERS: readonly Exporter[] = [
  markdownExporter,
  csvExporter,
  jsonExporter,
  htmlExporter,
];
