/**
 * Labelled accuracy corpus. Each case is a pair of UI pages, rendered by
 * Chromium into Before and After screenshots, with the text changes a
 * correct comparison must report.
 *
 * Expected changes use the app's statuses:
 *   changed  { status, before, after }  text edited in place
 *   removed  { status, before }         text only in Before
 *   added    { status, after }          text only in After
 * Texts are matched by containment after normalising whitespace and case,
 * because the app may group a phrase with its neighbours on the same line.
 *
 * expectVisual (REL-02, REL-03) names the Visual change kinds a case must
 * report, beyond its text changes. Controls without expectVisual must report
 * none. Other cases are not checked for Visual rows. knownVisualMiss names
 * the backlog item that will fix a Visual change the app can't see yet: the
 * case is then reported as a known miss rather than a failure (REL-06).
 * expectStatus is a pattern the status line must match (REL-06).
 * beforeHeight / afterHeight give one side its own viewport height.
 *
 * Categories let the report show where accuracy is weak. Cases are kept
 * small and readable: one idea per case, plus a few dense "realistic" ones.
 */

// ---------- page building blocks ----------

const FONTS = {
  sans: '"Inter", "Liberation Sans", sans-serif',
  serif: '"Liberation Serif", "DejaVu Serif", serif',
  mono: '"DejaVu Sans Mono", "Liberation Mono", monospace',
};

/** A settings-style page: header, nav, and a card of label/value rows. */
function page({
  title = "Account settings",
  rows = [],
  nav = ["Dashboard", "Orders", "Customers", "Settings"],
  banner = null,
  buttons = ["Save changes", "Cancel"],
  footer = "Copyright 2025 Northwind Ltd",
  font = "sans",
  size = 15,
  ink = "#111827",
  muted = "#4b5563",
  background = "#ffffff",
  topPad = 0,
  extra = "",
}) {
  const row = ([label, value]) =>
    `<div class="row"><span class="label">${label}</span><span class="value">${value}</span></div>`;
  const button = (text, i) => `<button class="${i === 0 ? "primary" : ""}">${text}</button>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { font-family: ${FONTS[font]}; font-size: ${size}px; color: ${ink}; background: ${background}; padding-top: ${topPad}px; }
    header { display: flex; gap: 32px; align-items: center; padding: 18px 40px; border-bottom: 1px solid #e5e7eb; }
    header strong { font-size: 18px; margin-right: 24px; }
    header span { color: ${muted}; }
    main { padding: 32px 40px; max-width: 900px; }
    h1 { font-size: 26px; margin-bottom: 20px; }
    .banner { background: #1e3a8a; color: #ffffff; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; }
    .card { border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 24px; }
    .row { display: flex; padding: 12px 0; border-bottom: 1px solid #f3f4f6; }
    .label { width: 260px; color: ${muted}; }
    .actions { display: flex; gap: 12px; margin-top: 24px; }
    button { font: inherit; padding: 9px 18px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: ${ink}; }
    button.primary { background: #3730a3; color: #fff; border-color: #3730a3; }
    footer { padding: 32px 40px; color: ${muted}; font-size: 13px; }
  </style></head><body>
    <header><strong>Northwind</strong>${nav.map((n) => `<span>${n}</span>`).join("")}</header>
    <main>
      <h1>${title}</h1>
      ${banner ? `<div class="banner">${banner}</div>` : ""}
      <div class="card">${rows.map(row).join("")}</div>
      <div class="actions">${buttons.map(button).join("")}</div>
      ${extra}
    </main>
    <footer>${footer}</footer>
  </body></html>`;
}

const BASE_ROWS = [
  ["Full name", "Alex Morgan"],
  ["Email address", "alex@northwind.co"],
  ["Plan", "Pro, billed monthly"],
  ["Price", "£9.99 per month"],
  ["Team members", "5 of 10 seats used"],
  ["Renewal date", "14 March 2026"],
];

/** BASE_ROWS with some values replaced, keyed by label. */
const withRows = (changes, rows = BASE_ROWS) =>
  rows.map(([label, value]) => [label, label in changes ? changes[label] : value]);

/**
 * An article page (ACC-08): the same content laid out as a narrow card
 * (mobile-like) or across a wide page, so the text wraps at different words.
 */
function article({ paragraphs, narrow, title = "Library membership" }) {
  const width = narrow ? 420 : 1080;
  const size = narrow ? 15 : 18;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { font-family: ${FONTS.sans}; font-size: ${size}px; line-height: 1.5; color: #111827; background: #ffffff; }
    header { padding: 18px 40px; border-bottom: 1px solid #e5e7eb; font-weight: 700; }
    main { padding: 32px 40px; max-width: ${width + 80}px; ${narrow ? "" : "margin-left: 120px;"} }
    h1 { font-size: ${size + 9}px; margin-bottom: 18px; }
    p { margin-bottom: 14px; }
    footer { padding: 24px 40px; color: #4b5563; font-size: 13px; }
  </style></head><body>
    <header>Northwind Libraries</header>
    <main><h1>${title}</h1>${paragraphs.map((text) => `<p>${text}</p>`).join("")}</main>
    <footer>Contact your branch</footer>
  </body></html>`;
}

const MEMBERSHIP = [
  "Your membership is active from 6 March 2024 and runs until 2 October 2028, subject to the borrowing rules below.",
  "You can borrow up to 14 items at a time. Items are lent for three weeks and can be renewed twice online or at any branch.",
  "You can also reserve items from any branch in the county network. Reserved items must be collected within seven days of the notice.",
];

// ---------- the corpus ----------

/** @type {Array<{id:string, category:string, note:string, width?:number, height?:number, dpr?:number, before:string, after:string, expected:Array<{status:string, before?:string, after?:string}>, expectVisual?:Array<"unread"|"same-text">, knownVisualMiss?:string, expectStatus?:string, beforeHeight?:number, afterHeight?:number}>} */
export const CASES = [
  // Controls: nothing changed in the text. Any reported change is a false alarm.
  {
    id: "control-identical",
    category: "control",
    note: "Identical pages",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS }),
    expected: [],
  },
  {
    id: "control-colour-only",
    category: "control",
    note: "Button and text colours change, words do not",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, ink: "#1f2937", muted: "#6b7280" }),
    expected: [],
    // The colours did change; the pixel tolerance can't see it yet (REL-06, AC 6).
    expectVisual: ["same-text"],
    knownVisualMiss: "REL-04",
  },
  {
    id: "control-shift-down",
    category: "control",
    note: "Whole page moves down 40 px, no text changes",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, topPad: 40 }),
    expected: [],
  },

  // REL-06, AC 1: a capture offset of 1 or 2 px is not a change.
  {
    id: "control-nudge-1",
    category: "control",
    note: "Whole page moves down 1 px, nothing else changes",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, topPad: 1 }),
    expected: [],
  },
  {
    id: "control-nudge-2",
    category: "control",
    note: "Whole page moves down 2 px, nothing else changes",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, topPad: 2 }),
    expected: [],
  },

  // Ordinary text edits at a normal size.
  {
    id: "edit-word",
    category: "word edit",
    note: "One word in a value",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ Plan: "Pro, billed annually" }) }),
    expected: [{ status: "changed", before: "billed monthly", after: "billed annually" }],
  },
  {
    id: "edit-title",
    category: "word edit",
    note: "Heading text",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, title: "Profile settings" }),
    expected: [{ status: "changed", before: "Account settings", after: "Profile settings" }],
  },
  {
    id: "edit-button",
    category: "word edit",
    note: "Button label",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, buttons: ["Save changes", "Discard"] }),
    expected: [{ status: "changed", before: "Cancel", after: "Discard" }],
    // OCR reads neither button label, so only the pixel layer sees the edit.
    expectVisual: ["unread"],
  },

  // Numbers: prices, dates, counts.
  {
    id: "number-price",
    category: "numbers",
    note: "Price",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ Price: "£12.99 per month" }) }),
    expected: [{ status: "changed", before: "9.99", after: "12.99" }],
  },
  {
    id: "number-date-year",
    category: "numbers",
    note: "Year in a date and the footer",
    before: page({ rows: BASE_ROWS }),
    after: page({
      rows: withRows({ "Renewal date": "14 March 2027" }),
      footer: "Copyright 2026 Northwind Ltd",
    }),
    expected: [
      { status: "changed", before: "2026", after: "2027" },
      { status: "changed", before: "2025", after: "2026" },
    ],
  },
  {
    id: "number-count",
    category: "numbers",
    note: "Seat count",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ "Team members": "6 of 10 seats used" }) }),
    expected: [{ status: "changed", before: "5 of 10", after: "6 of 10" }],
  },

  // Subtle edits a reviewer would care about.
  {
    id: "subtle-one-letter",
    category: "subtle",
    note: "Single letter (typo introduced)",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ "Full name": "Alex Morgen" }) }),
    expected: [{ status: "changed", before: "Morgan", after: "Morgen" }],
  },
  {
    id: "subtle-punctuation",
    category: "subtle",
    note: "Comma removed",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ Plan: "Pro billed monthly" }) }),
    expected: [{ status: "changed", before: "Pro, billed", after: "Pro billed" }],
    expectVisual: ["same-text"],
  },
  {
    id: "subtle-case",
    category: "subtle",
    note: "Capitalisation only",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, buttons: ["Save Changes", "Cancel"] }),
    expected: [{ status: "changed", before: "Save changes", after: "Save Changes" }],
    expectVisual: ["same-text"],
  },
  {
    id: "subtle-email",
    category: "subtle",
    note: "Email domain",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ "Email address": "alex@northwind.com" }) }),
    expected: [{ status: "changed", before: "northwind.co", after: "northwind.com" }],
  },

  // Structure: removed and added text.
  {
    id: "struct-removed-row",
    category: "added/removed",
    note: "A field row is removed (rows below move up)",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS.filter(([label]) => label !== "Email address") }),
    expected: [
      { status: "removed", before: "Email address" },
      { status: "removed", before: "alex@northwind.co" },
    ],
  },
  // REL-07 (ADR-0008): values swapped between rows, the implementation audit's finding A1.
  {
    id: "struct-swapped-values",
    category: "added/removed",
    note: "Two prices swap rows in a pricing table",
    before: page({
      rows: [
        ["Basic plan", "£10.00 per month"],
        ["Pro plan", "£20.00 per month"],
        ["Team plan", "£30.00 per month"],
      ],
    }),
    after: page({
      rows: [
        ["Basic plan", "£20.00 per month"],
        ["Pro plan", "£10.00 per month"],
        ["Team plan", "£30.00 per month"],
      ],
    }),
    expected: [
      { status: "changed", before: "£10.00 per month", after: "£20.00 per month" },
      { status: "changed", before: "£20.00 per month", after: "£10.00 per month" },
    ],
  },
  {
    id: "struct-added-row",
    category: "added/removed",
    note: "A field row is added (rows below move down)",
    before: page({ rows: BASE_ROWS }),
    after: page({
      rows: [...BASE_ROWS.slice(0, 2), ["Phone number", "+44 20 7946 0958"], ...BASE_ROWS.slice(2)],
    }),
    expected: [
      { status: "added", after: "Phone number" },
      { status: "added", after: "7946 0958" },
    ],
  },
  {
    id: "struct-nav-item",
    category: "added/removed",
    note: "A navigation item is added",
    before: page({ rows: BASE_ROWS }),
    after: page({
      rows: BASE_ROWS,
      nav: ["Dashboard", "Orders", "Customers", "Reports", "Settings"],
    }),
    expected: [{ status: "added", after: "Reports" }],
  },

  // Harder rendering conditions.
  {
    id: "render-small-text",
    category: "small text",
    note: "11 px text, one value changed",
    before: page({ rows: BASE_ROWS, size: 11 }),
    after: page({ rows: withRows({ Price: "£12.99 per month" }), size: 11 }),
    expected: [{ status: "changed", before: "9.99", after: "12.99" }],
  },
  {
    id: "render-light-on-dark",
    category: "light on dark",
    note: "Text in a dark banner changes",
    before: page({ rows: BASE_ROWS, banner: "Your trial ends in 5 days" }),
    after: page({ rows: BASE_ROWS, banner: "Your trial ends in 2 days" }),
    expected: [{ status: "changed", before: "5 days", after: "2 days" }],
  },
  {
    id: "render-button-on-dark",
    category: "light on dark",
    note: "Label on the dark primary button changes",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: BASE_ROWS, buttons: ["Update profile", "Cancel"] }),
    expected: [{ status: "changed", before: "Save changes", after: "Update profile" }],
  },
  {
    id: "render-low-contrast",
    category: "low contrast",
    note: "Light grey footer text changes",
    before: page({ rows: BASE_ROWS, muted: "#a3a8b0" }),
    after: page({ rows: BASE_ROWS, muted: "#a3a8b0", footer: "Copyright 2026 Northwind Ltd" }),
    expected: [{ status: "changed", before: "2025", after: "2026" }],
  },
  {
    id: "render-serif",
    category: "fonts",
    note: "Serif font, one value changed",
    before: page({ rows: BASE_ROWS, font: "serif" }),
    after: page({ rows: withRows({ Plan: "Team, billed monthly" }), font: "serif" }),
    expected: [{ status: "changed", before: "Pro,", after: "Team," }],
  },
  {
    id: "render-mono",
    category: "fonts",
    note: "Monospace font, one value changed",
    before: page({ rows: BASE_ROWS, font: "mono" }),
    after: page({ rows: withRows({ "Team members": "7 of 10 seats used" }), font: "mono" }),
    expected: [{ status: "changed", before: "5 of 10", after: "7 of 10" }],
  },
  {
    id: "render-hidpi",
    category: "hidpi",
    note: "Rendered at 2× device pixel ratio",
    dpr: 2,
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ Price: "£12.99 per month" }) }),
    expected: [{ status: "changed", before: "9.99", after: "12.99" }],
  },

  // Layout shift combined with a change: matching must not be thrown by movement.
  {
    id: "shift-with-edit",
    category: "layout shift",
    note: "Page moves down 60 px and one value changes",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ "Renewal date": "21 March 2026" }), topPad: 60 }),
    expected: [{ status: "changed", before: "14 March", after: "21 March" }],
  },

  // REL-06, AC 2 and 3: Before is taller, with a block only in the extra strip.
  {
    id: "height-before-taller",
    category: "layout shift",
    note: "Before is 950 px tall with a block below 800 px; After is 800 px",
    beforeHeight: 950,
    before: page({
      rows: BASE_ROWS,
      extra:
        '<div style="position:absolute;top:870px;left:100px;width:300px;height:60px;background:#2a5ad0"></div>',
    }),
    after: page({ rows: BASE_ROWS }),
    expected: [],
    expectStatus: "Before screenshot is 150 px taller than After",
  },

  // FR-103: numeric edits that "Ignore punctuation" used to hide.
  {
    id: "strict-currency",
    category: "strict numbers",
    note: "Currency symbol swapped, amount unchanged",
    before: page({ rows: BASE_ROWS }),
    after: page({ rows: withRows({ Price: "$9.99 per month" }) }),
    expected: [{ status: "changed", before: "£9.99", after: "$9.99" }],
  },
  {
    id: "strict-negative",
    category: "strict numbers",
    note: "Minus sign removed from a balance",
    before: page({ rows: [...BASE_ROWS, ["Balance", "-£20.00"]] }),
    after: page({ rows: [...BASE_ROWS, ["Balance", "£20.00"]] }),
    expected: [{ status: "changed", before: "-£20.00", after: "£20.00" }],
  },
  {
    id: "strict-percent",
    category: "strict numbers",
    note: "Percent sign dropped",
    before: page({ rows: [...BASE_ROWS, ["Discount", "15% off"]] }),
    after: page({ rows: [...BASE_ROWS, ["Discount", "15 off"]] }),
    expected: [{ status: "changed", before: "15%", after: "15 off" }],
  },
  {
    id: "strict-thousands",
    category: "strict numbers",
    note: "Thousands separator becomes a decimal point",
    before: page({ rows: [...BASE_ROWS, ["Storage", "1,000 GB"]] }),
    after: page({ rows: [...BASE_ROWS, ["Storage", "1.000 GB"]] }),
    expected: [{ status: "changed", before: "1,000", after: "1.000" }],
  },
  {
    id: "strict-reference",
    category: "strict numbers",
    note: "Separators inside an invoice reference change",
    before: page({ rows: [...BASE_ROWS, ["Invoice", "INV-2024-001"]] }),
    after: page({ rows: [...BASE_ROWS, ["Invoice", "INV/2024/001"]] }),
    expected: [{ status: "changed", before: "INV-2024-001", after: "INV/2024/001" }],
  },

  // Dense, realistic pages with several kinds of change at once.
  {
    id: "dense-release",
    category: "dense",
    note: "Several edits, one removal and one addition",
    before: page({ rows: BASE_ROWS, banner: "Two-factor sign-in is now available" }),
    after: page({
      title: "Account",
      rows: [
        ["Full name", "Alex Morgan"],
        ["Email address", "alex@northwind.co"],
        ["Plan", "Business, billed monthly"],
        ["Price", "£24.00 per month"],
        ["Renewal date", "14 March 2026"],
        ["Support", "Priority, 24 hours"],
      ],
      banner: "Two-factor sign-in is now required",
      buttons: ["Save changes", "Discard"],
    }),
    expected: [
      { status: "changed", before: "Account settings", after: "Account" },
      { status: "changed", before: "Pro,", after: "Business," },
      { status: "changed", before: "9.99", after: "24.00" },
      { status: "removed", before: "Team members" },
      { status: "removed", before: "5 of 10 seats used" },
      { status: "added", after: "Support" },
      { status: "added", after: "Priority, 24 hours" },
      { status: "changed", before: "available", after: "required" },
      { status: "changed", before: "Cancel", after: "Discard" },
    ],
  },
  {
    id: "dense-tall",
    category: "dense",
    note: "Tall scrolling page (1280 × 3200) with three edits far apart",
    height: 3200,
    before: page({
      rows: Array.from({ length: 60 }, (_, i) => [`Setting ${i + 1}`, `Value ${i + 1} enabled`]),
    }),
    after: page({
      rows: Array.from({ length: 60 }, (_, i) => [
        `Setting ${i + 1}`,
        i === 4
          ? "Value 5 disabled"
          : i === 31
            ? "Value 32 disabled"
            : i === 57
              ? "Value 58 disabled"
              : `Value ${i + 1} enabled`,
      ]),
    }),
    expected: [
      { status: "changed", before: "Value 5 enabled", after: "Value 5 disabled" },
      { status: "changed", before: "Value 32 enabled", after: "Value 32 disabled" },
      { status: "changed", before: "Value 58 enabled", after: "Value 58 disabled" },
    ],
  },
  {
    id: "control-reflow",
    category: "control",
    note: "Same text, laid out as a narrow card and as a wide page (ACC-08)",
    before: article({ paragraphs: MEMBERSHIP, narrow: true }),
    after: article({ paragraphs: MEMBERSHIP, narrow: false }),
    expected: [],
    expectStatus: "different layouts",
  },
  {
    id: "reflow-edits",
    category: "reflow",
    note: "Narrow card against wide page, with a number edited and a sentence added (ACC-08)",
    before: article({ paragraphs: MEMBERSHIP, narrow: true }),
    after: article({
      paragraphs: [
        MEMBERSHIP[0],
        MEMBERSHIP[1].replace("up to 14 items", "up to 20 items"),
        `${MEMBERSHIP[2]} Fees apply.`,
      ],
      narrow: false,
    }),
    expected: [
      { status: "changed", before: "14", after: "20" },
      { status: "added", after: "Fees apply." },
    ],
    expectStatus: "different layouts",
  },
  {
    id: "reflow-moved",
    category: "reflow",
    note: "Narrow card against wide page, with two paragraphs swapped and a sentence removed (ACC-08)",
    before: article({
      paragraphs: [...MEMBERSHIP.slice(0, 2), `${MEMBERSHIP[2]} Ask staff.`],
      narrow: true,
    }),
    after: article({ paragraphs: [MEMBERSHIP[1], MEMBERSHIP[0], MEMBERSHIP[2]], narrow: false }),
    expected: [{ status: "removed", before: "Ask staff." }],
    expectStatus: "different layouts",
  },
];
