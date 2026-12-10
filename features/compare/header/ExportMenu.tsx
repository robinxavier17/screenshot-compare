"use client";

import { useShallow } from "zustand/react/shallow";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { ShareIcon } from "@/components/ui/icons";
import type { ComparisonResult } from "@/lib/core/pipeline";
import type { Completeness } from "@/lib/core/types";
import { EXPORTERS, type Exporter } from "@/lib/export";
import { cropToDataUrl } from "@/lib/image/probe";
import { useCompareStore } from "@/store/compare";
import { formatPixelChange, type Summary } from "@/store/selectors";

/** How long the object URL lives after the download starts. */
const REVOKE_DELAY_MS = 1000;
/** Byte order mark, so Excel opens UTF-8 CSV files with the right encoding. */
const BOM = "\uFEFF";

/** Saves text as a file through a temporary link. */
function download(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([mime.startsWith("text/csv") ? BOM + content : content], { type: mime }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/** Builds a report with the chosen exporter and downloads or copies it. */
export function ExportMenu({
  result,
  summary,
  completeness,
}: {
  result: ComparisonResult | null;
  summary: Summary;
  completeness: Completeness | null;
}) {
  const { images, reviews, regions, toast } = useCompareStore(
    useShallow((s) => ({
      images: s.images,
      reviews: s.reviews,
      regions: s.regions,
      toast: s.toast,
    })),
  );
  const run = async (exporter: Exporter) => {
    if (!result || !images.before || !images.after) {
      toast("Compare two screenshots before exporting.", "error");
      return;
    }
    const rows = result.rows.filter((r) => r.status !== "same");
    const content = exporter.build({
      rows,
      reviews,
      names: { before: images.before.name, after: images.after.name },
      summary: {
        matched: `${summary.matched}% matched`,
        // Only a layer for the current inputs is in the result; a stale one would misreport.
        pixelChange: result.pixelLayer
          ? formatPixelChange(result.pixelLayer.ratio, result.pixelLayer.offset)
          : null,
        ignoredRegions: regions.length,
        pixelOffset: result.pixelLayer ? Math.round(result.pixelLayer.offset) : null,
      },
      completeness: completeness ?? undefined,
      crop: (side, box) => cropToDataUrl(images[side]!, box),
    });
    if (exporter.clipboard) {
      try {
        await navigator.clipboard.writeText(content);
        toast("Markdown table copied.", "success");
      } catch {
        download(`screenshot-compare.${exporter.extension}`, exporter.mime, content);
        toast("Clipboard unavailable, so the report was downloaded instead.");
      }
      return;
    }
    download(`screenshot-compare-report.${exporter.extension}`, exporter.mime, content);
    toast(`${exporter.extension.toUpperCase()} report downloaded.`, "success");
  };

  return (
    <Menu
      label={
        <>
          <ShareIcon size={15} /> Export
        </>
      }
      buttonClassName="btn"
    >
      {(close) =>
        EXPORTERS.map((exporter) => (
          <MenuItem
            key={exporter.id}
            title={exporter.label}
            description={exporter.description}
            onClick={() => {
              close();
              void run(exporter);
            }}
          />
        ))
      }
    </Menu>
  );
}
