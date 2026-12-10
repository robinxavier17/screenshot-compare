import { expect, test, type Request } from "@playwright/test";
import path from "node:path";

/**
 * Guards the "Processed on this device" promise: during a full session
 * (load, compare, upload, every export) the app may only download its own
 * files. Any upload, any request with a body, or any request to another
 * site fails the test.
 */
test("screenshots and results never leave the browser", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const requests: Request[] = [];
  context.on("request", (request) => requests.push(request));

  await page.goto("/");
  await page.getByRole("button", { name: "Try it with example screenshots" }).click();
  await expect(page.getByTestId("status")).toContainText(/(difference|change)s? found/);
  await page
    .getByTestId("before-file")
    .setInputFiles(path.join(__dirname, "..", "..", "public", "samples", "after.png"));
  await expect(page.getByTestId("status")).toContainText(
    /(difference|change)s? found|No text differences/,
  );

  for (const name of [
    "Download HTML report",
    "Download CSV",
    "Download JSON",
    "Copy as Markdown",
  ]) {
    await page.getByRole("button", { name: "Export" }).click();
    const download = name.startsWith("Copy") ? null : page.waitForEvent("download");
    await page.getByRole("button", { name }).click();
    await download;
  }

  const network = requests.filter((r) => /^https?:/.test(r.url()));
  expect(network.length).toBeGreaterThan(0);
  const offenders = network.filter(
    (r) =>
      r.method() !== "GET" ||
      (r.postDataBuffer()?.length ?? 0) > 0 ||
      !r.url().startsWith(baseURL!),
  );
  expect(offenders.map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  // The OCR engine and English model are served by the app itself.
  expect(network.some((r) => r.url().endsWith("/ocr/lang/eng.traineddata.gz"))).toBe(true);
});
