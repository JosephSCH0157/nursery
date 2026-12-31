import { expect, test, type Page } from "playwright/test";

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" });

const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const episode = "44444444-4444-4444-8444-444444444444";
const user = { id: "33333333-3333-4333-8333-333333333333", email: "creator@example.invalid", user_metadata: {}, app_metadata: {}, role: "authenticated" };

async function fixture(page: Page, baseURL: string, role = "owner", operator = false) {
  const rows = [
    { workspace_id: first, workspace_name: "Solo", source_type: "personal", role },
    { workspace_id: second, workspace_name: "Team", source_type: "shared", org_id: second, org_name: "Studio", role: "editor" },
  ];
  let revoked = false;
  const calls: string[] = [];
  await page.addInitScript(user => {
    localStorage.setItem("forge-auth", JSON.stringify({
      access_token: "fixture", refresh_token: "fixture", expires_at: Math.floor(Date.now()/1000) + 3600, user,
    }));
  }, user);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (value: unknown) => route.fulfill({ json: value });
    calls.push(path);
    if (path.endsWith("/rpc/list_my_workspace_access")) return json(revoked ? rows.slice(0,1) : rows);
    if (path.endsWith("/rpc/read_my_admission_onboarding")) return json({admitted:true,effective_state:"admitted"});
    if (path.endsWith("/rpc/list_beta_invitation_applications")) return operator ? json([]) : route.fulfill({ status: 403, json:{ message:"Forbidden" } });
    if (path.endsWith("/rpc/is_platform_operator")) return json(false);
    if (path === "/auth/v1/user") return json(user);
    if (path.endsWith("/episodes")) {
      const shared = path.includes(second);
      return json({ok:true, data:{ episodes:[{
        workspace_id: shared ? second : first, id:episode, label:shared ? "Team session" : "Harbor stories",
        updated_at:"2026-12-01T12:00:00Z", canonical_recording: {id:episode},
      }]}});
    }
    if (path.endsWith("/ready-scripts")) return json({ok:true,data:{scripts:[]}});
    if (url.origin === new URL(baseURL).origin && route.request().method() === "GET" && !/^\/(api|\.netlify|tongs)\//.test(path)) return route.continue();
    return json([]);
  });
  return { calls, revoke: () => { revoked = true; } };
}

test("Dashboard preserves episode identity and rechecks another workspace on entry", async ({ page, baseURL }) => {
  const state = await fixture(page, baseURL!);
  await page.goto("/app?workspace_id=" + first);
  const edit = page.getByRole("link",{name:"Open edit · Harbor stories"});
  await expect(edit).toHaveAttribute("href", "/app/hammer/editor?workspace_id=" + first + "&workpiece_id=" + episode);
  expect(state.calls.some(path => path.includes(second))).toBe(false);
  await page.getByRole("button",{name:"Show other workspaces"}).click();
  await page.locator(".other-productions summary").click();
  await expect(page.getByText("Team session",{exact:true})).toBeVisible();
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id") === first);
  state.revoke();
  await page.getByRole("button",{name:"Open edit · Team session"}).click();
  await expect(page.getByText(/Couldn’t verify workspace access/)).toBeVisible();
  await expect(page.getByText("Team session",{exact:true})).toHaveCount(0);
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id") === first);
  await expect(edit).toBeVisible();
});

test("Calendar bookmarks survive Back, Forward and reload. Drawer retains keyboard focus", async ({ page, baseURL }) => {
  await fixture(page, baseURL!);
  await page.goto("/app/calendar?date=2026-12-03&workspace_id=" + first + "&workpiece_id=" + episode);
  const mode = (value: string) => expect(page).toHaveURL(url => url.pathname === "/app/tongs"
    && url.searchParams.get("mode") === value && url.searchParams.get("date") === "2026-12-03"
    && url.searchParams.get("workspace_id") === first && url.searchParams.get("workpiece_id") === episode);
  await mode("calendar");
  await page.getByRole("button", { name:"Branding",exact:true }).click();
  await mode("branding");
  await page.goBack();
  await mode("calendar");
  await page.goForward();
  await mode("branding");
  await page.reload();
  await mode("branding");
  const trigger = page.getByRole("button",{name:"Open The Forge menu"});
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog",{name:"The Forge menu"});
  await expect(dialog.getByRole("button",{name:"Close The Forge menu"})).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button",{name:"AI Controls"})).toBeFocused();
  await expect(dialog.getByText(/admin|demo/i)).toHaveCount(0);
  await expect(dialog.getByRole("link",{name:"About Me"})).toHaveAttribute("href",/section=profile.*workpiece_id=/);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Workspace roles never confer operator access and Ledger isolates usage", async ({ page,baseURL }) => {
  const state = await fixture(page, baseURL!, "viewer");
  await page.setViewportSize({width:390,height:844});
  await page.goto("/app?workspace_id=" + first);
  await expect(page.getByText("Harbor stories",{exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Import recording"})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link",{name:"Settings",exact:true}).click();
  await expect(page.getByText("Billing & Usage",{exact:true})).toBeVisible();
  await expect.poll(()=>state.calls.some(path=>path.endsWith("/is_platform_operator"))).toBe(true);
  await expect(page.getByText("Administration",{exact:true})).toHaveCount(0);
  await page.goto("/app/ledger?workspace_id=" + first);
  await expect(page.getByText("Ledger · Analytics",{exact:true})).toBeVisible();
  expect(state.calls.some(path=>/read_owner_purchase_activity|read_workspace_billing_ledger/.test(path))).toBe(false);
  await page.goto("/app/ledger?view=usage&workspace_id=" + first);
  await expect(page.getByText("Highest episode charges",{exact:true})).toBeVisible();
  expect(state.calls.some(path=>path.endsWith("/read_owner_purchase_activity"))).toBe(false);
});

test("Admissions access alone does not expose organization or financial operations",async ({ page,baseURL })=>{
  await fixture(page,baseURL!,"editor",true);
  await page.goto("/app/settings?workspace_id=" + first);
  await expect(page.getByRole("link",{name:"Beta admissions"})).toBeVisible();
  await expect(page.getByText(/Platform finance|Organization administration|Organization teams/)).toHaveCount(0);
});

test("Four device roles survive a reload and a Studio round trip without being retagged", async ({page,baseURL})=>{
  await fixture(page,baseURL!);
  await page.addInitScript(()=>{
    Object.defineProperty(window,"showDirectoryPicker",{configurable:true,value:async ()=>{
      const root=await navigator.storage.getDirectory();
      return root.getDirectoryHandle("personal-fixture",{create:true});
    }});
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("forge_mount_registry_v2", "legacy-fixture");
      sessionStorage.setItem("seeded","yes");
    }
  });
  await page.goto("/app/settings/storage?workspace_id="+first);
  const select=page.getByRole("combobox",{name:"Workspace",exact:true});
  await expect(select).toHaveValue(first);
  const table=page.locator(".settings-storage__table");
  for(const label of [/Scripts/i,/Bar-?Stock/i,/Recordings/i,/Exports/i]){
    const row=table.getByRole("row").filter({hasText:label});
    await row.getByRole("checkbox",{name:"Keep a device copy"}).check();
    await row.getByRole("button",{name:"Choose folder"}).click();
    await expect(row).toContainText("personal-fixture");
  }
  page.once("dialog",dialog=>dialog.accept());
  await select.selectOption(second);
  await expect(select).toHaveValue(first);
  await page.getByRole("button",{name:"Save changes"}).click();
  await expect(page.getByText("Storage preferences saved.",{exact:false})).toBeVisible();
  await page.reload();
  await expect(table.getByText(/personal-fixture/)).toHaveCount(4);
  await select.selectOption(second);
  await expect(page.getByRole("heading",{name:"Device folders · Team"})).toBeVisible();
  await expect(table.getByText(/personal-fixture/)).toHaveCount(0);
  await expect(table.getByRole("button",{name:"Clear",exact:true})).toHaveCount(0);
  await select.selectOption(first);
  await expect(table.getByText(/personal-fixture/)).toHaveCount(4);
  expect(await page.evaluate(()=>localStorage.getItem("forge_mount_registry_v2"))).toBe("legacy-fixture");
});
