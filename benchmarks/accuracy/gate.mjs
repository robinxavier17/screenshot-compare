/**
 * Accuracy gate (ACC-05): fails when the last harness run is worse than the
 * committed baseline. Run `npm run accuracy -- --repeat 2` first.
 *
 *   npm run accuracy:gate
 *
 * Thresholds: benchmarks/accuracy/thresholds.json. They equal the baseline
 * they name and change only together with a new baseline in docs/baselines/.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkGate } from "./gate-check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const resultsFile = path.join(here, "results", "latest.json");
const thresholds = JSON.parse(readFileSync(path.join(here, "thresholds.json"), "utf8"));

if (!existsSync(resultsFile)) {
  console.error(
    `No results at ${path.relative(process.cwd(), resultsFile)}. Run: npm run accuracy -- --repeat 2`,
  );
  process.exit(1);
}
const result = JSON.parse(readFileSync(resultsFile, "utf8"));
const { passed, failures, rows } = checkGate(result, thresholds);

console.log(`Accuracy gate against ${thresholds.baseline}\n`);
const width = Math.max(...rows.map((row) => row.metric.length));
for (const row of rows)
  console.log(
    `${row.ok ? "✓" : "✗"} ${row.metric.padEnd(width)}  ${String(row.actual).padEnd(28)} ${row.threshold}`,
  );
if (!passed) {
  console.error(`\nAccuracy gate failed:\n${failures.map((f) => `- ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("\nAccuracy gate passed.");
