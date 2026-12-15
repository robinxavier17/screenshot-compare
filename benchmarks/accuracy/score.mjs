/**
 * Scores a comparison's reported changes against labelled expected changes.
 * Kept separate from the runner so it is unit-tested (tests/unit/accuracy-score.test.ts).
 */
const norm = (text) => (text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const contains = (haystack, needle) => norm(haystack).includes(norm(needle));
const satisfies = (reported, expected) =>
  reported.status === expected.status &&
  (expected.before === undefined || contains(reported.before?.text, expected.before)) &&
  (expected.after === undefined || contains(reported.after?.text, expected.after));

const overlaps = (text, label) => !!text && (contains(text, label) || contains(label, text));

/** Indexes of the reported rows that account for `e` leniently, or null. */
function detectedBy(e, reported) {
  const strict = reported.findIndex((r) => satisfies(r, e));
  if (strict >= 0) return [strict];
  if (e.status !== "changed") return null;
  // A Changed row over part of the label (OCR split it into elements).
  const partial = reported.findIndex(
    (r) =>
      r.status === "changed" &&
      overlaps(r.before?.text, e.before) &&
      overlaps(r.after?.text, e.after),
  );
  if (partial >= 0) return [partial];
  const removed = reported.findIndex(
    (r) => r.status === "removed" && overlaps(r.before?.text, e.before),
  );
  const added = reported.findIndex((r) => r.status === "added" && overlaps(r.after?.text, e.after));
  return removed >= 0 && added >= 0 ? [removed, added] : null;
}

export function score(expected, allReported) {
  // Visual rows (REL-02, REL-03) describe pixels, not text: they are counted
  // separately and kept out of text recall and precision.
  const reported = allReported.filter((r) => r.status !== "visual");
  const visual = allReported.length - reported.length;
  const found = expected.map((e) => reported.some((r) => satisfies(r, e)));
  const correct = reported.map((r) => expected.some((e) => satisfies(r, e)));
  const lenient = expected.map((e) => detectedBy(e, reported));
  const explained = new Set(lenient.flat().filter((i) => i !== null && i !== undefined));
  return {
    visual,
    detected: lenient.filter(Boolean).length,
    explained: explained.size,
    expected: expected.length,
    found: found.filter(Boolean).length,
    reported: reported.length,
    correct: correct.filter(Boolean).length,
    missed: expected.filter((_, i) => !found[i]),
    falseAlarms: reported
      .filter((_, i) => !correct[i])
      .map((r) => ({
        status: r.status,
        before: r.before?.text ?? null,
        after: r.after?.text ?? null,
      })),
  };
}
