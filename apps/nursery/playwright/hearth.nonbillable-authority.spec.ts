import { expect, test } from "playwright/test";

test("deterministic Hearth authority remains usable with paid AI unavailable", async ({ page }) => {
  const providerRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      /(^|\.)openai\.com$|(^|\.)runwayml\.com$/i.test(url.hostname)
      || /\/api\/hearth\/chat|\/ai\/provider/i.test(url.pathname)
    ) providerRequests.push(request.url());
  });

  await page.goto("/playwright/fixtures/hearth-authority-offline.html");
  await expect(page.getByRole("status")).toContainText("Paid AI unavailable");
  const approve = page.getByRole("button", { name: "Approve Script" });
  const publicationBlock = page.getByRole("checkbox", { name: "Fixture publication block" });
  // Claims are advisory. A publication block must still win, even after review.
  await expect(approve).toBeDisabled();
  await expect(page.getByRole("button", { name: "Mark Ready" })).toHaveCount(0);
  await page.getByRole("button", { name: "Check claims (optional)" }).click();
  await expect(page.getByText(/They never block script approval/)).toBeVisible();
  await publicationBlock.uncheck();
  await expect(approve).toBeEnabled();
  await publicationBlock.check();
  await page.getByRole("button", { name: "Note reviewed" }).click();
  await expect(page.getByText("Handled: acknowledge")).toBeVisible();
  await page.getByRole("button", { name: "Save optional review status" }).click();
  await expect(page.getByText(/Optional review notes were saved/)).toBeVisible();
  await expect(approve).toBeDisabled();
  await expect(page.getByText("Not approved", { exact: true })).toBeVisible();
  await publicationBlock.uncheck();
  await expect(approve).toBeEnabled();
  await approve.click();
  await expect(page.getByText("Approved for Production", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Current revision approved for recording.");
  await expect(page.getByRole("button", { name: "Mark Ready" })).toHaveCount(0);
  expect(providerRequests).toEqual([]);
});
