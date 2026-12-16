import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

const samples = path.join(__dirname, "..", "..", "public", "samples");
const status = (page: Page) => page.getByTestId("status");
// A finished comparison: "N differences found.", "N text differences and M visual
// changes found." or "No text differences found. M visual changes found." (REL-03).
const FINISHED = /(difference|change)s? found/;
const changes = (page: Page) => page.getByTestId("change");
const chip = (page: Page, label: string) =>
  page.getByTestId("chips").getByRole("button", { name: new RegExp(`^\\d+\\s*${label}$`) });
const chipCount = async (page: Page, label: string) =>
  Number((await chip(page, label).textContent())?.match(/\d+/)?.[0]);

async function openExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with example screenshots" }).click();
  await expect(status(page)).toContainText(FINISHED);
  // Visual changes (REL-02, REL-03) arrive with the pixel layer, so wait for it
  // (finished or failed) before counting the list.
  await expect(page.getByTestId("pixel-stat")).toBeVisible();
}

test("first visit explains the tool and the example finds every kind of change", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /See exactly what changed/ })).toBeVisible();
  await expect(page.getByTestId("before-zone")).toBeVisible();
  await expect(page.getByTestId("after-zone")).toBeVisible();

  await page.getByRole("button", { name: "Try it with example screenshots" }).click();
  await expect(status(page)).toContainText(FINISHED);
  await expect(changes(page).filter({ hasText: "Alex M." })).toHaveAttribute(
    "data-status",
    "removed",
  );
  await expect(changes(page).filter({ hasText: "New: two-factor" })).toHaveAttribute(
    "data-status",
    "added",
  );
  // A field replaced by another in the same place is one change (ACC-01).
  const replaced = changes(page).filter({ hasText: "Postal address" });
  await expect(replaced).toHaveAttribute("data-status", "changed");
  await expect(replaced).toContainText("Phone number");
  await expect(replaced).toContainText("Matched by position");
  const copyright = changes(page).filter({ hasText: "Copyright" });
  await expect(copyright).toHaveAttribute("data-status", "changed");
  await expect(copyright.locator("del")).toHaveText("2019");
  await expect(copyright.locator("ins")).toHaveText("2026");
  // A price split differently by OCR is still reported as Changed.
  await expect(changes(page).filter({ hasText: "per month" })).toHaveAttribute(
    "data-status",
    "changed",
  );
  // Wide screenshots open stacked and fitted to the viewer.
  await expect(page.getByRole("button", { name: "Stacked" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(Number(await page.getByLabel("After zoom").inputValue())).toBeLessThan(1);
  await expect(page.getByTestId("summary")).toHaveText(/\d+% matched/);
  await expect(page.getByTestId("pixel-stat")).toHaveText(/% of pixels changed/);
  await expect(page.getByTestId("before-pane").getByTestId("highlight").first()).toBeVisible();
  await expect(page.getByTestId("after-pane").getByTestId("highlight").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("keyboard review: N moves, E and B triage, filters show what is left", async ({ page }) => {
  await openExample(page);
  // The list is virtualised, so count differences from the app's own total, not
  // from rendered cards (the example has more cards than fit once Visual
  // changes are listed, REL-02 + REL-03).
  const total = Number(
    (await page.getByTestId("review-progress").textContent())?.match(/of (\d+)/)?.[1],
  );
  expect(total).toBeGreaterThan(2);
  const viewport = page.getByTestId("after-viewport");
  await viewport.press("n");
  await expect(page.getByTestId("difference-count")).toHaveText(`1 of ${total}`);
  await expect(changes(page).first()).toHaveAttribute("aria-current", "true");
  await viewport.press("e");
  await expect(changes(page).first()).toHaveAttribute("data-review", "expected");
  await viewport.press("n");
  await viewport.press("b");
  await expect(page.getByTestId("review-progress")).toHaveText(`2 of ${total} reviewed`);

  await page
    .getByRole("group", { name: "Review filter" })
    .getByRole("button", { name: /^Bugs/ })
    .click();
  await expect(changes(page)).toHaveCount(1);
  await expect(changes(page).first()).toHaveAttribute("data-review", "bug");
  await page
    .getByRole("group", { name: "Review filter" })
    .getByRole("button", { name: /^To review/ })
    .click();
  await expect(
    page.getByRole("group", { name: "Review filter" }).getByRole("button", { name: /^To review/ }),
  ).toHaveText(new RegExp(`\\s${total - 2}$`));
  await expect(changes(page).first()).toBeVisible();
  await expect(page.locator('[data-testid="change"]:not([data-review="none"])')).toHaveCount(0);

  // Pressing E again clears the decision.
  await page
    .getByRole("group", { name: "Review filter" })
    .getByRole("button", { name: /^All/ })
    .click();
  await changes(page).first().click();
  await viewport.press("e");
  await expect(changes(page).first()).toHaveAttribute("data-review", "none");
});

test("settings re-match instantly without reading the text again", async ({ page }) => {
  await openExample(page);
  const changed = await chipCount(page, "Changed");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Ignore numbers").check();
  // The year, price and team size differ only by numbers.
  await expect.poll(() => chipCount(page, "Changed"), { timeout: 2_000 }).toBeLessThan(changed);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await page.getByLabel("Compare by").selectOption("words");
  await expect(page.getByTestId("summary")).toHaveText(/% matched/, { timeout: 2_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Compare by")).toBeHidden();
});

// FR-103: a minus sign removed from a balance is reported, with real OCR.
test("strict numbers report a removed minus sign; turning the check off restores the old result", async ({
  page,
}) => {
  const pair = path.join(__dirname, "..", "..", "fixtures", "accuracy", "strict-negative");
  await page.goto("/");
  await page.getByTestId("before-file").setInputFiles(path.join(pair, "before.png"));
  await expect(status(page)).toContainText("Choose the other screenshot");
  await page.getByTestId("after-file").setInputFiles(path.join(pair, "after.png"));
  await expect(status(page)).toContainText("1 difference found.");
  const card = changes(page).filter({ hasText: "£20.00" });
  await expect(card).toContainText("Changed");
  await expect(card.getByTestId("number-changed")).toHaveText("Number changed");

  await page.getByRole("button", { name: "Settings" }).click();
  const strict = page.getByLabel("Strict numbers");
  await expect(strict).toBeChecked();
  await strict.uncheck();
  await expect(status(page)).toContainText("No text differences found.");
  // Ignore numbers takes over the check.
  await strict.check();
  await page.getByLabel("Ignore numbers").check();
  await expect(strict).toBeDisabled();
  await expect(status(page)).toContainText("No text differences found.");
});

// REL-02 + REL-03: OCR reads neither button label, so only the pixel layer sees "Cancel" → "Discard".
test("a change OCR could not read is listed as a Visual change and can be reviewed", async ({
  page,
}) => {
  const pair = path.join(__dirname, "..", "..", "fixtures", "accuracy", "edit-button");
  await page.goto("/");
  await page.getByTestId("before-file").setInputFiles(path.join(pair, "before.png"));
  await expect(status(page)).toContainText("Choose the other screenshot");
  await page.getByTestId("after-file").setInputFiles(path.join(pair, "after.png"));
  await expect(status(page)).toContainText("No text differences found. 1 visual change found.");
  await expect(status(page)).not.toHaveAttribute("data-tone", "warning");
  expect(await chipCount(page, "Visual")).toBe(1);

  const card = changes(page).filter({ hasText: "Unread change" });
  await expect(card).toHaveAttribute("data-status", "visual");
  await expect(card.getByTestId("visual-description")).toContainText(
    "Pixels changed where no text was read.",
  );
  await card.getByRole("button", { name: "Bug" }).click();
  await expect(card).toHaveAttribute("data-review", "bug");

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download JSON" }).click(),
  ]);
  const json = JSON.parse(await readFile(await download.path(), "utf8"));
  const visual = json.changes.filter((c: { status: string }) => c.status === "visual");
  expect(visual).toHaveLength(1);
  expect(visual[0]).toMatchObject({ visual: { kind: "unread" }, review: "bug" });
  expect(json.completeness).toMatchObject({ complete: true, pixels: "ok", layoutShift: null });
});

// ACC-08: the same text laid out as a narrow card and as a wide page.
test("text that wraps differently is matched word for word; only the edits are listed", async ({
  page,
}) => {
  const pair = path.join(__dirname, "..", "..", "fixtures", "accuracy", "reflow-edits");
  await page.goto("/");
  await page.getByTestId("before-file").setInputFiles(path.join(pair, "before.png"));
  await expect(status(page)).toContainText("Choose the other screenshot");
  await page.getByTestId("after-file").setInputFiles(path.join(pair, "after.png"));
  await expect(status(page)).toContainText(
    "The screenshots have different layouts, so text was compared as a flow of words",
  );
  await expect(status(page)).toContainText("2 differences found.");
  const edited = changes(page).filter({ hasText: "14" });
  await expect(edited).toHaveAttribute("data-status", "changed");
  await expect(edited).toContainText("20");
  await expect(changes(page).filter({ hasText: "Fees apply." })).toHaveAttribute(
    "data-status",
    "added",
  );
  expect(await chipCount(page, "Removed")).toBe(0);
  expect(await chipCount(page, "Visual")).toBe(0);
  expect(await chipCount(page, "Same")).toBeGreaterThan(5);
});

// REL-02 + REL-03: a page that moved as a whole is not listed region by region.
test("a page that moved down is flagged instead of listing every moved pixel", async ({ page }) => {
  const pair = path.join(__dirname, "..", "..", "fixtures", "accuracy", "control-shift-down");
  await page.goto("/");
  await page.getByTestId("before-file").setInputFiles(path.join(pair, "before.png"));
  await expect(status(page)).toContainText("Choose the other screenshot");
  await page.getByTestId("after-file").setInputFiles(path.join(pair, "after.png"));
  await expect(status(page)).toContainText(
    "Content moved by about 40 px, so visual changes outside text were not checked.",
  );
  await expect(status(page)).toHaveAttribute("data-tone", "warning");
  await expect(status(page)).toContainText("No text differences found.");
  expect(await chipCount(page, "Visual")).toBe(0);
});

// REL-06, AC 2: part of a taller Before can't be compared, and the result says so.
test("a taller Before is flagged instead of reading as no differences", async ({ page }) => {
  const pair = path.join(__dirname, "..", "..", "fixtures", "accuracy", "height-before-taller");
  await page.goto("/");
  await page.getByTestId("before-file").setInputFiles(path.join(pair, "before.png"));
  await expect(status(page)).toContainText("Choose the other screenshot");
  await page.getByTestId("after-file").setInputFiles(path.join(pair, "after.png"));
  await expect(status(page)).toContainText(
    "The Before screenshot is 150 px taller than After, so its bottom 150 px were not checked for visual changes.",
  );
  await expect(status(page)).toHaveAttribute("data-tone", "warning");
  await expect(status(page)).not.toContainText("No differences found.");
  expect(await chipCount(page, "Visual")).toBe(0);
});

// REL-06, AC 10: the example's colour changes are listed as same-text Visual changes.
test("the example lists its colour changes as Visual changes with the same text", async ({
  page,
}) => {
  await openExample(page);
  // Same is hidden by default; hide the text statuses to leave only Visual.
  for (const label of ["Changed", "Removed", "Added"]) await chip(page, label).click();
  await expect(changes(page).first()).toHaveAttribute("data-status", "visual");
  await expect(changes(page).filter({ hasText: "Same text, pixels differ" })).toHaveCount(2);
});

test("drawing an ignore area removes the changes inside it from both screenshots", async ({
  page,
}) => {
  await openExample(page);
  const copyright = changes(page).filter({ hasText: "Copyright" });
  await expect(copyright).toHaveCount(1);
  const target = page.getByTestId("after-pane").getByRole("button", { name: /^After: Copyright/ });
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;

  await page.getByRole("button", { name: /Ignore area/ }).click();
  await page.mouse.move(box.x - 12, box.y - 12);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width + 12, box.y + box.height + 12, { steps: 4 });
  await page.mouse.up();

  await expect(page.getByTestId("ignore-region")).toHaveCount(2); // shown on both screenshots
  await expect(copyright).toHaveCount(0);
  await expect(status(page)).toContainText(/in ignored regions/);
  await expect(page.getByRole("button", { name: "Ignore area (1)" })).toBeVisible();

  await page.getByTestId("after-pane").getByRole("button", { name: "Remove ignored area" }).click();
  await expect(copyright).toHaveCount(1);
});

test("swipe and blend overlay Before on After; pixel changes tint the difference", async ({
  page,
}) => {
  await openExample(page);
  await page.getByRole("button", { name: "Swipe" }).click();
  await expect(page.getByTestId("before-pane")).toHaveCount(0);
  await expect(page.getByTestId("ghost-image")).toBeVisible();
  await expect(page.getByTestId("after-pane").getByRole("heading")).toHaveText("BEFORE | AFTER");
  await page.getByLabel("Swipe position between Before and After").fill("30");
  await expect(page.getByTestId("ghost-image")).toHaveCSS("clip-path", "inset(0px 70% 0px 0px)");

  await page.getByTestId("after-viewport").press("v");
  await expect(page.getByTestId("after-pane").getByRole("heading")).toHaveText("BEFORE + AFTER");
  await expect(page.getByTestId("ghost-image")).toHaveCSS("opacity", "0.7");

  await expect(page.getByTestId("pixel-change-layer")).toBeHidden();
  await page.getByLabel("Pixel changes").check();
  await expect(page.getByTestId("pixel-change-layer")).toBeVisible();
  await page.getByTestId("after-viewport").press("v");
  await expect(page.getByTestId("before-pane")).toBeVisible();
});

test("swap reverses removed and added without reading the text again", async ({ page }) => {
  await openExample(page);
  const removed = await chipCount(page, "Removed");
  const added = await chipCount(page, "Added");
  await page.getByRole("button", { name: "Swap Before and After" }).click();
  await expect.poll(() => chipCount(page, "Removed"), { timeout: 2_000 }).toBe(added);
  expect(await chipCount(page, "Added")).toBe(removed);
  await expect(page.getByTestId("before-name")).toHaveText("example-after.png");
});

test("reset returns to the start; files can be chosen one at a time", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByTestId("before-zone")).toBeVisible();
  await page.getByTestId("before-file").setInputFiles(path.join(samples, "before.png"));
  await expect(status(page)).toHaveText("Choose the other screenshot to start comparing.");
  await page.getByTestId("after-file").setInputFiles(path.join(samples, "after.png"));
  await expect(status(page)).toContainText(FINISHED);
});

test("rejects files that are not images", async ({ page }) => {
  await openExample(page);
  await page
    .getByTestId("before-file")
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(status(page)).toHaveText(
    /Could not load the Before screenshot: Choose an image file/,
  );
  await expect(page.getByTestId("before-name")).toHaveText("Could not load");
});

test("exports: CSV with reviews, a self-contained HTML report and Markdown to the clipboard", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openExample(page);
  await changes(page).filter({ hasText: "Alex M." }).getByRole("button", { name: "Bug" }).click();

  const exportAs = async (name: string) => {
    await page.getByRole("button", { name: "Export" }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name }).click(),
    ]);
    return {
      name: download.suggestedFilename(),
      body: await readFile(await download.path(), "utf8"),
    };
  };
  const csv = await exportAs("Download CSV");
  expect(csv.name).toBe("screenshot-compare-report.csv");
  expect(csv.body).toContain('"Status","Before","After","Similarity","Match","Review"');
  expect(csv.body).toContain('"Removed","Alex M.","","","Unmatched","Bug"');

  const report = await exportAs("Download HTML report");
  expect(report.name).toBe("screenshot-compare-report.html");
  expect(report.body).toMatch(/^<!doctype html>/);
  expect(report.body).toContain("<del>2019</del>");
  expect(report.body).toMatch(/src="data:image\/png;base64,/);

  const json = JSON.parse((await exportAs("Download JSON")).body);
  expect(json.changes.find((c: { review: string }) => c.review === "bug").before.text).toBe(
    "Alex M.",
  );

  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("button", { name: "Copy as Markdown" }).click();
  await expect(
    page.getByTestId("toast").filter({ hasText: "Markdown table copied." }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "| Removed | Alex M. | — | — | Bug |",
  );
});

// REL-01: a failed pixel comparison is shown as a warning and recorded in exports,
// never hidden. The stub only affects copying an existing ImageBitmap, which only the
// pixel layer does (loading a file passes a Blob), so OCR and text comparison still run.
test("a failed pixel comparison is shown as a warning and recorded in the JSON export", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((source: ImageBitmapSource, ...rest: unknown[]) =>
      source instanceof ImageBitmap
        ? Promise.reject(new Error("Simulated pixel-layer failure"))
        : (original as (...args: unknown[]) => Promise<ImageBitmap>)(
            source,
            ...rest,
          )) as typeof createImageBitmap;
  });
  await openExample(page);

  await expect(status(page)).toContainText(
    "Pixel comparison failed, so visual changes were not checked.",
  );
  await expect(status(page)).toHaveAttribute("data-tone", "warning");
  // The text result is still there.
  await expect(status(page)).toContainText(/\d+ differences found/);
  await expect(page.getByTestId("pixel-stat")).toHaveText("Pixel check failed");
  // Without a pixel layer there are no Visual changes to list (REL-02 + REL-03).
  expect(await chipCount(page, "Visual")).toBe(0);

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download JSON" }).click(),
  ]);
  const json = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(json.completeness).toEqual({
    complete: false,
    text: { before: "read", after: "read" },
    pixels: "failed",
    layoutShift: null,
    uncomparedBefore: null,
    visualNotListed: 0,
    layoutsDiffer: false,
    textCompared: true,
  });
});

test("help opens with ? and the theme survives a reload", async ({ page }) => {
  await page.goto("/");
  await page.locator("body").press("?");
  await expect(page.getByRole("dialog", { name: "How to use Screenshot Compare" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  const theme = page.getByRole("button", { name: /^Theme:/ });
  await theme.click();
  await theme.click();
  await expect(theme).toHaveText("Theme: dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: /^Theme:/ })).toHaveText("Theme: dark");
});
