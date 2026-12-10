import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkGate } from "../../benchmarks/accuracy/gate-check.mjs";

const root = path.join(__dirname, "..", "..");
const thresholds = JSON.parse(
  readFileSync(path.join(root, "benchmarks", "accuracy", "thresholds.json"), "utf8"),
);

/** A harness result that meets every threshold exactly. */
const atBaseline = () => ({
  repeat: 2,
  deterministic: true,
  summary: {
    cases: thresholds.minCases,
    recall: thresholds.minStrictRecall,
    precision: thresholds.minStrictPrecision,
    controlFalseAlarms: thresholds.maxControlFalseAlarms,
    visualChecks: {
      passed: ["edit-button"],
      failed: [] as string[],
      knownMisses: ["control-colour-only"],
    },
  },
});

// ACC-05: the accuracy gate.
describe("accuracy gate", () => {
  it("passes at the baseline values, known misses included", () => {
    const result = checkGate(atBaseline(), thresholds);
    expect(result.failures).toEqual([]);
    expect(result.passed).toBe(true);
  });

  it.each([
    ["strict recall", (r: ReturnType<typeof atBaseline>) => (r.summary.recall -= 0.1)],
    ["strict precision", (r: ReturnType<typeof atBaseline>) => (r.summary.precision -= 0.1)],
    ["control false alarms", (r: ReturnType<typeof atBaseline>) => r.summary.controlFalseAlarms++],
    ["cases", (r: ReturnType<typeof atBaseline>) => r.summary.cases--],
  ])("fails when %s gets worse on its own", (metric, worsen) => {
    const result = atBaseline();
    worsen(result);
    const gate = checkGate(result, thresholds);
    expect(gate.passed).toBe(false);
    expect(gate.failures).toHaveLength(1);
    expect(gate.failures[0]).toContain(metric);
  });

  it("passes when results get better", () => {
    const result = atBaseline();
    result.summary.recall += 5;
    result.summary.precision += 5;
    result.summary.cases += 3;
    expect(checkGate(result, thresholds).passed).toBe(true);
  });

  it("fails on a failed Visual check, naming the case", () => {
    const result = atBaseline();
    result.summary.visualChecks.failed = ["edit-button"];
    const gate = checkGate(result, thresholds);
    expect(gate.passed).toBe(false);
    expect(gate.failures[0]).toContain("edit-button");
  });

  it("fails when repeated runs disagree, or when the corpus ran only once", () => {
    const flaky = atBaseline();
    flaky.deterministic = false;
    expect(checkGate(flaky, thresholds).passed).toBe(false);
    const once = { ...atBaseline(), repeat: 1, deterministic: null };
    expect(checkGate(once, thresholds).failures[0]).toContain("repeat");
  });

  it("reports each metric with its threshold, for the CI log", () => {
    const { rows } = checkGate(atBaseline(), thresholds);
    expect(rows.map((row: { metric: string }) => row.metric)).toEqual([
      "cases",
      "strict recall",
      "strict precision",
      "control false alarms",
      "failed Visual checks",
      "deterministic",
    ]);
    expect(rows.every((row: { ok: boolean }) => row.ok)).toBe(true);
  });
});

// ACC-05, AC 3: thresholds change only together with a baseline.
describe("accuracy thresholds", () => {
  it("match the baseline they name", () => {
    const baseline = JSON.parse(
      readFileSync(path.join(root, "docs", "baselines", thresholds.baseline), "utf8"),
    );
    expect(thresholds).toMatchObject({
      minCases: baseline.summary.cases,
      minStrictRecall: baseline.summary.recall,
      minStrictPrecision: baseline.summary.precision,
      maxControlFalseAlarms: baseline.summary.controlFalseAlarms,
    });
    expect(baseline.deterministic).toBe(true);
    expect(baseline.summary.visualChecks.failed).toEqual([]);
  });
});
