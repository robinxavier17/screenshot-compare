/**
 * The accuracy gate's decision (ACC-05). Pure: takes a harness result
 * (benchmarks/accuracy/results/latest.json) and the thresholds
 * (benchmarks/accuracy/thresholds.json), and says whether accuracy is at
 * least as good as the committed baseline.
 */

/**
 * @param {{repeat:number, deterministic:boolean|null, summary:{cases:number, recall:number,
 *   precision:number, controlFalseAlarms:number, visualChecks:{failed:string[]}}}} result
 * @param {{minCases:number, minStrictRecall:number, minStrictPrecision:number,
 *   maxControlFalseAlarms:number, maxFailedVisualChecks:number, requireDeterministic:boolean}} thresholds
 */
export function checkGate(result, thresholds) {
  const { summary } = result;
  const failed = summary.visualChecks?.failed ?? [];
  const rows = [
    {
      metric: "cases",
      actual: summary.cases,
      threshold: `≥ ${thresholds.minCases}`,
      ok: summary.cases >= thresholds.minCases,
    },
    {
      metric: "strict recall",
      actual: `${summary.recall} %`,
      threshold: `≥ ${thresholds.minStrictRecall} %`,
      ok: summary.recall >= thresholds.minStrictRecall,
    },
    {
      metric: "strict precision",
      actual: `${summary.precision} %`,
      threshold: `≥ ${thresholds.minStrictPrecision} %`,
      ok: summary.precision >= thresholds.minStrictPrecision,
    },
    {
      metric: "control false alarms",
      actual: summary.controlFalseAlarms,
      threshold: `≤ ${thresholds.maxControlFalseAlarms}`,
      ok: summary.controlFalseAlarms <= thresholds.maxControlFalseAlarms,
    },
    {
      metric: "failed Visual checks",
      actual: failed.length ? `${failed.length} (${failed.join(", ")})` : 0,
      threshold: `≤ ${thresholds.maxFailedVisualChecks}`,
      ok: failed.length <= thresholds.maxFailedVisualChecks,
    },
    {
      metric: "deterministic",
      actual:
        result.repeat < 2 ? `not checked (repeat ${result.repeat})` : String(result.deterministic),
      threshold: thresholds.requireDeterministic ? "identical across ≥ 2 runs" : "not required",
      ok: !thresholds.requireDeterministic || (result.repeat >= 2 && result.deterministic === true),
    },
  ];
  const failures = rows
    .filter((row) => !row.ok)
    .map((row) =>
      row.metric === "deterministic" && result.repeat < 2
        ? "deterministic: the corpus must run at least twice (--repeat 2)"
        : `${row.metric}: ${row.actual}, needs ${row.threshold}`,
    );
  return { passed: failures.length === 0, failures, rows };
}
