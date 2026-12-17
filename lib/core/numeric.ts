/**
 * Strict numeric validation (FR-103). Pure and runtime-neutral.
 *
 * "Ignore punctuation" turns every symbol into a space, which also erased
 * the meaning of numbers: -5 and 5, £10 and $10, 1,000 and 1.000, 50% and
 * 50 all compared equal. A text's *numeric signature* keeps exactly the
 * parts that carry a number's meaning, so two texts that normalise to the
 * same words can still be told apart when a number differs.
 */

/** A word is significant if it contains a digit, a currency symbol, or a percent or per-mille sign. */
const SIGNIFICANT = /[\p{N}\p{Sc}%‰]/u;

/** Hyphens, dashes and minus signs that OCR uses interchangeably; all read as "-". */
const DASHES = /[‐-―−﹘﹣－]/gu;

/** Quotes around a word, and sentence punctuation after it, are prose, not part of the number. */
const LEADING_QUOTES = /^["'“”‘’«»]+/u;
const TRAILING_PROSE = /["'“”‘’«».,;:!?]+$/u;

/**
 * The significant words of `text`, in order, joined without spaces (so OCR
 * splitting "£ 10" doesn't count as a change). Compatibility forms are
 * folded (NFKC: full-width digits become ASCII) and dash variants become "-".
 * Letter case is folded only when `ignoreCase` is set, locale-independently
 * so results are the same on every machine (V2-04).
 */
export function numericSignature(text: string, ignoreCase: boolean): string {
  const signature = text
    .normalize("NFKC")
    .replace(DASHES, "-")
    .split(/\s+/u)
    .map((word) => word.replace(LEADING_QUOTES, "").replace(TRAILING_PROSE, ""))
    .filter((word) => SIGNIFICANT.test(word))
    .join("");
  return ignoreCase ? signature.toLowerCase() : signature;
}

/** True when the two texts differ in any number's digits, sign, currency, separators or percent sign. */
export function numbersDiffer(before: string, after: string, ignoreCase: boolean): boolean {
  return numericSignature(before, ignoreCase) !== numericSignature(after, ignoreCase);
}
