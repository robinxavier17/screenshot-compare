#!/usr/bin/env node
/**
 * Accuracy and performance baseline for the comparison, measured end to end
 * on the production build with real OCR.
 *
 *   npm run accuracy -- --render   # (re)draw fixtures/accuracy from cases.mjs
 *   npm run accuracy               # build must exist in out/; scores every case
 *   npm run accuracy -- --repeat 2 # also checks results are identical across runs
 *
 * For each case it chooses the Before and After files in the app, waits for
 * the comparison to finish, downloads the JSON export and scores it against
 * the labelled changes. Nothing in the app is modified or mocked.
 *
 * Scoring
 *   An expected change is FOUND when some reported change has the same
 *   status and contains the expected Before/After text (case and spacing
 *   ignored). A reported change is CORRECT when it accounts for at least one
 *   expected change; otherwise it is a FALSE ALARM.
 *   recall    = found expected / all expected
 *   precision = correct reported / all reported
 *
 *   Lenient ("detected") scoring also accepts an edit reported as a Removed
 *   row plus an Added row instead of one Changed row: the reviewer still
 *   sees the change at that spot, only its label is wrong. Texts may
 *   contain each other in either direction, because OCR grouping can make
 *   the reported text longer or shorter than the label.
 */
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { CASES } from "./cases.mjs";
import { score } from "./score.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const corpus = path.join(root, "fixtures", "accuracy");
const resultsDir = path.join(here, "results");
const args = process.argv.slice(2);
const repeat = Number(args[args.indexOf("--repeat") + 1]) || 1;
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const PORT = 4190;
const DONE =
  /differences? found|changes? found|No text differences|No text found|Could not|Too many/;

const launch = () =>
  chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

async function render() {
  const browser = await launch();
  for (const c of CASES.filter((c) => !only || c.id === only)) {
    const dir = path.join(corpus, c.id);
    await mkdir(dir, { recursive: true });
    for (const side of ["before", "after"]) {
      const page = await browser.newPage({
        viewport: { width: c.width ?? 1280, height: c[`${side}Height`] ?? c.height ?? 800 },
        deviceScaleFactor: c.dpr ?? 1,
      });
      await page.setContent(c[side], { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(dir, `${side}.png`) });
      await page.close();
    }
  }
  await browser.close();
  console.log(
    `Rendered ${CASES.filter((c) => !only || c.id === only).length} cases into ${path.relative(root, corpus)}`,
  );
}

async function serve() {
  if (!existsSync(path.join(root, "out", "index.html")))
    throw new Error("No production build in out/. Run npm run build first.");
  const server = spawn("npx", ["--yes", "serve@14", "out", "-l", String(PORT), "--no-clipboard"], {
    cwd: root,
    stdio: "ignore",
  });
  // A plain TCP check: fetch() may be routed through an HTTP proxy.
  const listening = () =>
    new Promise((resolve) => {
      const socket = connect(PORT, "127.0.0.1", () => resolve(socket.end() && true));
      socket.on("error", () => resolve(false));
    });
  for (let i = 0; i < 120; i++) {
    if (await listening()) return server;
    await new Promise((r) => setTimeout(r, 250));
  }
  server.kill();
  throw new Error("The static server did not start.");
}

async function compareCase(context, c) {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  const dir = path.join(corpus, c.id);
  await page.getByTestId("before-file").setInputFiles(path.join(dir, "before.png"));
  await page.getByText("Choose the other screenshot").waitFor();
  const started = Date.now();
  await page.getByTestId("after-file").setInputFiles(path.join(dir, "after.png"));
  await page.getByTestId("status").filter({ hasText: DONE }).waitFor({ timeout: 180_000 });
  const ms = Date.now() - started;
  // Visual changes (REL-02, REL-03) need the pixel layer, so export again
  // until it has finished; a layer still pending after 10 s is reported as is.
  let json;
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.waitForTimeout(500);
    json = await exportJson(page);
    if (json.completeness?.pixels !== "pending") break;
  }
  const status = (await page.getByTestId("status").textContent())?.trim() ?? "";
  await page.close();
  return { ms, status, json };
}

async function exportJson(page) {
  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download JSON" }).click(),
  ]);
  return JSON.parse(await readFile(await download.path(), "utf8"));
}

async function run() {
  const server = await serve();
  const browser = await launch();
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
  });
  const cases = CASES.filter((c) => !only || c.id === only);
  const runs = [];
  try {
    for (let round = 1; round <= repeat; round++) {
      const results = [];
      for (const c of cases) {
        const { ms, status, json } = await compareCase(context, c);
        const reported = json.changes.map((r) => ({
          status: r.status,
          before: r.before,
          after: r.after,
        }));
        const s = score(c.expected, reported);
        const visualKinds = json.changes
          .filter((r) => r.status === "visual")
          .map((r) => r.visual.kind);
        const visualCheck = checkVisual(c, visualKinds, status);
        results.push({
          id: c.id,
          category: c.category,
          ms,
          status,
          pixelChange: json.summary.pixelChange,
          completeness: json.completeness,
          visualKinds,
          visualCheck,
          ...s,
          raw: reported,
        });
        const mark = s.missed.length || s.falseAlarms.length ? "✗" : "✓";
        console.log(
          `${mark} ${c.id.padEnd(24)} found ${s.found}/${s.expected} (detected ${s.detected})  false alarms ${s.falseAlarms.length}  visual ${visualKinds.length}${VISUAL_MARK.get(visualCheck)}  ${(ms / 1000).toFixed(1)} s`,
        );
      }
      runs.push(results);
    }
  } finally {
    await browser.close();
    server.kill();
  }
  return runs;
}

/**
 * Visual and status expectations (REL-02, REL-03, REL-06): true or false when
 * the case states one, "known miss" when a stated Visual change is missing
 * and the case names the backlog item that will fix it, null otherwise.
 * Controls without expectVisual must report no Visual rows.
 */
const VISUAL_MARK = new Map([
  [null, ""],
  [true, " ✓"],
  [false, " ✗"],
  ["known miss", " (known miss)"],
]);

function checkVisual(c, kinds, status) {
  if (c.expectStatus && !new RegExp(c.expectStatus).test(status)) return false;
  if (c.expectVisual) {
    if (c.expectVisual.every((kind) => kinds.includes(kind))) return true;
    return c.knownVisualMiss ? "known miss" : false;
  }
  if (c.category === "control") return kinds.length === 0;
  return c.expectStatus ? true : null;
}

function summarise(results) {
  const total = (key) => results.reduce((n, r) => n + r[key], 0);
  const byCategory = {};
  for (const r of results) {
    const c = (byCategory[r.category] ??= {
      cases: 0,
      expected: 0,
      found: 0,
      detected: 0,
      reported: 0,
      correct: 0,
      explained: 0,
      falseAlarms: 0,
    });
    c.cases++;
    c.detected += r.detected;
    c.explained += r.explained;
    c.expected += r.expected;
    c.found += r.found;
    c.reported += r.reported;
    c.correct += r.correct;
    c.falseAlarms += r.falseAlarms.length;
  }
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    cases: results.length,
    perfectCases: results.filter((r) => !r.missed.length && !r.falseAlarms.length).length,
    visualChecks: {
      passed: results.filter((r) => r.visualCheck === true).map((r) => r.id),
      failed: results.filter((r) => r.visualCheck === false).map((r) => r.id),
      knownMisses: results.filter((r) => r.visualCheck === "known miss").map((r) => r.id),
      visualRows: total("visual"),
    },
    recall: pct(total("found"), total("expected")),
    precision: pct(total("correct"), total("reported")),
    lenientRecall: pct(total("detected"), total("expected")),
    lenientPrecision: pct(total("explained"), total("reported")),
    expected: total("expected"),
    reported: total("reported"),
    falseAlarms: results.reduce((n, r) => n + r.falseAlarms.length, 0),
    controlFalseAlarms: results
      .filter((r) => r.category === "control")
      .reduce((n, r) => n + r.falseAlarms.length, 0),
    timeMs: {
      median: times[Math.floor(times.length / 2)],
      max: times.at(-1),
      first: results[0]?.ms,
    },
    byCategory: Object.fromEntries(
      Object.entries(byCategory).map(([k, v]) => [
        k,
        {
          ...v,
          recall: pct(v.found, v.expected),
          precision: pct(v.correct, v.reported),
          lenientRecall: pct(v.detected, v.expected),
          lenientPrecision: pct(v.explained, v.reported),
        },
      ]),
    ),
  };
}

if (args.includes("--render")) {
  await render();
} else {
  const runs = await run();
  const results = runs[0];
  const summary = summarise(results);
  const deterministic =
    runs.length > 1
      ? runs.every(
          (r) => JSON.stringify(r.map((x) => x.raw)) === JSON.stringify(results.map((x) => x.raw)),
        )
      : null;
  await mkdir(resultsDir, { recursive: true });
  const out = {
    measuredAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: `${process.platform}-${process.arch}`,
      chromium: chromium.name(),
    },
    repeat,
    deterministic,
    summary,
    // The raw rows are only needed for the determinism check.
    cases: results.map((result) => ({ ...result, raw: undefined })),
  };
  await writeFile(path.join(resultsDir, "latest.json"), JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ ...summary, deterministic }, null, 2));
}
