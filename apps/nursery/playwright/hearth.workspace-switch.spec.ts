import { expect, test } from "playwright/test";

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" });

const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const user = { id: "33333333-3333-4333-8333-333333333333", email: "creator@example.invalid", user_metadata: {}, app_metadata: {}, role: "authenticated" };

test("Hearth checks access, protects edits and synchronizes the Forge workspace", async ({ page, baseURL }) => {
  const rows = [
    { workspace_id: first, workspace_name: "Solo", source_type: "personal", role: "owner" },
    { workspace_id: second, workspace_name: "Team", source_type: "shared", org_id: second, org_name: "Studio", role: "editor" },
  ];
  let revoked = false;
  await page.addInitScript(user => {
    localStorage.setItem("forge-auth", JSON.stringify({
      access_token: "fixture", refresh_token: "fixture", expires_at: Math.floor(Date.now()/1000) + 3600, user,
    }));
  }, user);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/rpc/list_my_workspace_access")) return route.fulfill({ json: revoked ? rows.slice(0, 1) : rows });
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: user });
    if (url.origin === new URL(baseURL!).origin && route.request().method() === "GET" && !/^\/(api|\.netlify|tongs)\//.test(url.pathname)) return route.continue();
    return route.fulfill({ json: [] });
  });
  const selector = page.getByRole("combobox", { name: "Workspace", exact: true });
  const preference = () => page.evaluate(() => ["forge_workspace_id_v1", "barstock_workspace_id"].map(k => localStorage.getItem(k)));
  await page.goto("/apps/hearth?workspace_id=" + first + "&returnTo=old&spark_id=old&draft_id=old");
  await expect(selector).toHaveValue(first);
  await expect(selector.locator("optgroup")).toHaveCount(2);
  await expect.poll(preference).toEqual([first, first]);
  await selector.click();
  await page.evaluate(() => {
    window.addEventListener("beforeunload", event => {
      event.preventDefault();
      event.returnValue = true;
    }, { once: true });
  });
  const cancel = page.waitForEvent("dialog").then(dialog => dialog.dismiss());
  await selector.selectOption(second);
  await cancel;
  await expect(selector).toHaveValue(first);
  await expect.poll(preference).toEqual([first, first]);
  revoked = true;
  await selector.selectOption(second);
  await expect(page.getByText("That workspace is no longer available.")).toBeVisible();
  await expect.poll(preference).toEqual([first, first]);
  revoked = false;
  await page.getByRole("button", { name: "Retry", exact: true }).first().click();
  await selector.selectOption(second);
  await expect(page).toHaveURL("/apps/hearth?workspace_id=" + second);
  await expect(selector).toHaveValue(second);
  await expect.poll(preference).toEqual([second, second]);
  await page.reload();
  await expect(selector).toHaveValue(second);
  await page.getByRole("button", { name: "Open The Forge menu" }).click();
  for (const name of ["Production Dashboard", "Bar-Stock · Ideas"]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", new RegExp("workspace_id=" + second));
  }
  await page.getByRole("link", { name: "Bar-Stock · Ideas", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/bar-?stock\?.*workspace_id=22222222-2222-4222-8222-222222222222/);
  await expect(selector).toHaveValue(second);
  await selector.selectOption(first);
  await expect(page).toHaveURL(url => url.searchParams.get("workspace_id") === first);
  await expect(selector).toHaveValue(first);
  await expect.poll(preference).toEqual([first, first]);
  await page.goto("/app");
  await expect(selector).toHaveValue(first);
  await page.goto("/apps/hearth");
  await expect(selector).toHaveValue(first);
  // An unscoped, clean Hearth tab follows Forge's existing storage notification.
  await page.evaluate(id => {
    localStorage.setItem("forge_workspace_id_v1", id);
    window.dispatchEvent(new StorageEvent("storage", { key: "forge_workspace_id_v1", newValue: id }));
  }, second);
  await expect(selector).toHaveValue(second);
  await expect.poll(preference).toEqual([second, second]);
});
