import { expect, test, type Page } from "playwright/test";

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" });

const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const episode = "44444444-4444-4444-8444-444444444444";
const user = { id: "33333333-3333-4333-8333-333333333333", email: "creator@example.invalid", user_metadata: {}, app_metadata: {}, role: "authenticated" };

async function fixture(page: Page, baseURL: string, role = "owner", operator = false, teamRole = "editor") {
  const rows = [
    { workspace_id: first, workspace_name: "Solo", source_type: "personal", role },
    { workspace_id: second, workspace_name: "Team", source_type: "shared", org_id: second, org_name: "Studio", role: teamRole },
  ];
  let revoked = false;
  const calls: string[] = [];
  await page.addInitScript(user => {
    // A navigation or full reload after sign-out must not silently sign back in.
    if (sessionStorage.getItem("navigation-fixture-seeded")) return;
    sessionStorage.setItem("navigation-fixture-seeded", "1");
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
        updated_at:"2026-12-01T12:00:00Z", canonical_recording: {id:episode,status:"sealed",media_path:"recordings/source.wav",media_id:"source",media_bytes:1234},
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
  await page.locator(".other-productions > details > summary").click();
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
  await expect(dialog.getByRole("link",{name:"My Account"})).toHaveAttribute("href",/section=profile.*workpiece_id=/);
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

test("AI Controls keeps keyboard focus through nested writing samples and protects a draft", async ({page,baseURL}) => {
  await fixture(page,baseURL!);
  await page.route("**/rpc/get_my_workspace_features*", route => route.fulfill({json:[{
    workspace_id:first, adaptive_style_alignment_enabled:true, adaptive_style_ai_accelerate_enabled:true,
  }]}));
  await page.goto("/app?workspace_id="+first);
  await expect(page.getByText("Harbor stories",{exact:true})).toBeVisible();
  const trigger=page.getByRole("button",{name:"Open The Forge menu"});
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  const panel=page.getByRole("dialog",{name:"AI Controls"});
  await expect(panel.getByRole("button",{name:"Close",exact:true})).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(panel.getByRole("button",{name:"Done"})).toBeFocused();
  const samples=panel.getByRole("button",{name:/Accelerate Learning/i});
  await samples.click();
  const nested=page.getByRole("dialog",{name:"Accelerate learning"});
  await expect(nested.getByRole("button",{name:"Close accelerate learning"})).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(nested.getByRole("button",{name:"Cancel"})).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(nested.getByRole("button",{name:"Close accelerate learning"})).toBeFocused();
  await nested.getByRole("button",{name:"Paste"}).click();
  const draft=nested.getByPlaceholder("Paste writing sample text...");
  await draft.fill("Synthetic draft");
  page.once("dialog",d=>d.dismiss());
  await page.keyboard.press("Escape");
  await expect(draft).toHaveValue("Synthetic draft");
  page.once("dialog",d=>d.accept());
  await page.keyboard.press("Escape");
  await expect(samples).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("History cannot carry AI drafts to another workspace and partial saves keep only unsaved samples", async ({page,baseURL})=>{
  await fixture(page,baseURL!);
  await page.route("**/rpc/get_my_workspace_features*",route=>route.fulfill({json:[{
    workspace_id:first, adaptive_style_alignment_enabled:true, adaptive_style_ai_accelerate_enabled:true,
  }]}));
  const writes:string[]=[];
  await page.route("**/rpc/add_my_style_sample*",route=>{
    const body=route.request().postDataJSON();
    writes.push(body.p_workspace_id+" "+body.p_content);
    if(writes.length===2) return route.fulfill({status:400,json:{message:"Fixture rejected"}});
    return route.fulfill({json:[{
      workspace_id:body.p_workspace_id,user_id:user.id,sample_id:episode,content:body.p_content,source_kind:"paste",
    }]});
  });
  await page.goto("/app?workspace_id="+second);
  await expect(page.getByText("Team session",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Settings",exact:true}).click();
  await expect(page.getByText("Billing & Usage",{exact:true})).toBeVisible();
  await page.getByRole("combobox",{name:"Workspace",exact:true}).selectOption(first);
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id")===first);
  await page.getByRole("button",{name:"Open The Forge menu"}).click();
  await page.getByRole("button",{name:"AI Controls",exact:true}).click();
  await page.getByRole("button",{name:/Accelerate Learning/i}).click();
  const modal=page.getByRole("dialog",{name:"Accelerate learning"});
  await modal.getByRole("button",{name:"Paste"}).click();
  const draft=modal.getByPlaceholder("Paste writing sample text...");
  for(const sample of ["Accepted sample","Rejected sample"]){
    await draft.fill(sample);
    await modal.getByRole("button",{name:"Add To Preview"}).click();
  }
  await draft.fill("Unqueued draft");
  const warnings:string[]=[];
  page.once("dialog",async d=>{warnings.push(d.message());await d.accept();});
  await page.evaluate(()=>history.back());
  await expect.poll(()=>warnings).toEqual(["Close AI Controls before leaving this workspace."]);
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id")===first);
  await expect(draft).toHaveValue("Unqueued draft");
  expect(await page.evaluate(()=>!window.dispatchEvent(new Event("beforeunload",{cancelable:true})))).toBe(true);
  const save=modal.getByRole("button",{name:"Ingest",exact:true});
  await save.click();
  await expect(modal.getByText("Preview (1)")).toBeVisible();
  await expect(modal.getByText("Rejected sample",{exact:true})).toBeVisible();
  await expect(modal.getByText(/1 failed/)).toBeVisible();
  await save.click();
  await expect(modal.getByText("Preview (0)")).toBeVisible();
  await expect(draft).toHaveValue("Unqueued draft");
  expect(writes).toEqual([first+" Accepted sample",first+" Rejected sample",first+" Rejected sample"]);
  page.once("dialog",d=>d.accept());
  await modal.getByRole("button",{name:"Cancel"}).click();
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await page.goBack();
  await expect(page.getByText("Team session",{exact:true})).toBeVisible();
});

test("Personal API usage keeps daily and weekly totals separate from Forge credits", async ({page,baseURL})=>{
  await fixture(page,baseURL!);
  const lanes:string[]=[];
  await page.route("**/rpc/get_my_ai_*",async route=>{
    const op=new URL(route.request().url()).pathname.split("/").at(-1);
    if(op!=="get_my_ai_spend_rollup" && op!=="get_my_ai_top_actions")return route.fallback();
    const {p_days:days,p_lane:lane}=route.request().postDataJSON();
    lanes.push(lane);
    const sample={feature:"Draft",lane,call_count:days,total_actual_cost_usd:days*0.25,
      total_billable_tokens:days*20,deduped_action_count:days,action_key:"sample"};
    return route.fulfill({json:op==="get_my_ai_top_actions"?[sample]:[sample,{...sample,call_count:1,total_actual_cost_usd:0.5}]});
  });
  await page.route("**/hearth/cost-audit*",route=>route.fulfill({json:{rows:[
    {lane:"byo", feature:"Private key activity", actual_cost_usd:0.15, billable_tokens:8, total_tokens:10},
    {lane:"forge", feature:"Forge activity", actual_cost_usd:999, billable_tokens:5, total_tokens:6},
  ]}}));
  await page.goto("/app?workspace_id="+first);
  await expect(page.getByText("Harbor stories",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Open The Forge menu"}).click();
  await page.getByRole("button",{name:"AI Controls",exact:true}).click();
  const panel=page.getByRole("dialog",{name:"AI Controls"});
  await expect(panel.getByText("Credits Usage (Forge)")).toBeVisible();
  await expect(panel.getByText("Forge activity | 5 billable | 1 calls")).toBeVisible();
  await expect(panel.getByText(/Private key activity|999[.]0000/)).toHaveCount(0);
  expect(lanes).toEqual([]);
  await panel.getByRole("radio",{name:"Bring your own key"}).check();
  await expect(panel.getByText(/Private key activity/)).toBeVisible();
  await expect(panel.getByText(/Forge activity|999[.]0000/)).toHaveCount(0);
  await expect(panel.getByText("Today · $0.7500 | 40 billable | 2 calls | 2 distinct actions")).toBeVisible();
  await expect(panel.getByText("Last 7 days · $2.2500 | 280 billable | 8 calls | 14 distinct actions")).toBeVisible();
  await expect(panel.getByText("By calls · Draft | 8 calls | $2.2500")).toBeVisible();
  await expect(panel.getByText("By action · Draft | byo | $1.7500 | 7 calls")).toBeVisible();
  await panel.getByRole("radio",{name:"Forge-managed"}).check();
  await expect(panel.getByText("Credits Usage (Forge)")).toBeVisible();
  await expect(panel.getByText(/By action|By spend|By calls/)).toHaveCount(0);
  expect(lanes).toEqual(["byo","byo","byo","byo"]);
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
  await page.goto("/app/tongs?mode=storage&workspace_id="+first);
  await page.getByText("Manage device folders",{exact:true}).click();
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
  await reviewShot(page,"folders",".settings-storage__table");
  await page.goto("/app/settings/storage?workspace_id="+first);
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
test("Mobile discard does not prompt twice or restore a discarded idea", async ({ page, baseURL }) => {
  await page.setViewportSize({width:390,height:760});
  await fixture(page,baseURL!);
  const url="/app/barstock/sparks/new?workspace_id="+first;
  const prompts:string[]=[];
  page.on("dialog",async d=>{prompts.push(d.message());await d.accept();});
  await page.goto(url);
  await page.getByLabel("Spark text").fill("A disposable idea");
  await page.getByRole("button",{name:"Cancel",exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==="/app/barstock");
  await page.goBack();
  await expect(page.getByLabel("Spark text")).toHaveValue("");
  expect(prompts).toEqual([]);
});

test("Populated Hammer library selects a retained recording and reopens the current edit", async ({page,baseURL}) => {
  await fixture(page,baseURL!);
  const original="55555555-5555-4555-8555-555555555555";
  const alternate="66666666-6666-4666-8666-666666666666";
  const selected="77777777-7777-4777-8777-777777777777";
  const recordedAt="2026-12-01T12:00:00Z";
  const library="/app/hammer?workspace_id="+first;
  const base="**/workspaces/"+first;
  const hammer=base+"/workpieces/"+episode+"/hammer";
  const selections: unknown[]=[];
  await page.route(base+"/episodes*",route=>route.fulfill({json:{data:{episodes:[
    {workspace_id:first,id:episode,label:"Recorded interview",recorded:true,canonical_recording:{
      id:selections.length?selected:original,status:"sealed",media_bytes:1234,media_id:"source",media_content_type:"audio/wav",media_path:"recordings/source.wav"}},
    {workspace_id:first,id:second,label:"Working outline",recorded:false},
  ]}}}));
  await page.route(hammer+"/state*",route=>route.fulfill({json:{data:{snapshot:{state:{
    workspace_id:first,workpiece_id:episode,last_opened_at:recordedAt,updated_at:recordedAt,
    updated_by:user.id,editor_session_path:"hammer/session/editor.json",prep_status:"prepared",
  }}}}}));
  await page.route(hammer+"/canonical-recording/retained-takes",route=>{
    if(route.request().method()==="POST"){
      selections.push(route.request().postDataJSON());
      return route.fulfill({json:{data:{outcome:"adopted",canonical_recording:{id:selected}}}});
    }
    return route.fulfill({json:{data:{current_id:selections.length?selected:original,takes:[
      {keep_id:original,selected:!selections.length,captured_at:recordedAt,duration_ms:60000},
      {keep_id:alternate,selected:Boolean(selections.length),captured_at:recordedAt,duration_ms:75000},
    ]}}});
  });
  const card=page.locator("article.hammer-project-library__card").filter({hasText:"Recorded interview"});
  await page.goto(library);
  await expect(card.locator(".hammer-project-library__status")).toHaveText("Ready");
  await card.getByRole("button",{name:"Choose recording"}).click();
  await card.getByRole("button",{name:"Edit Take 2"}).click();
  const opened=(url:URL)=>url.pathname==="/app/hammer/editor" &&
    url.searchParams.get("workspace_id")===first && url.searchParams.get("workpiece_id")===episode;
  await expect(page).toHaveURL(url=>opened(url)&&url.searchParams.get("canonical_recording_id")===selected);
  expect(selections).toEqual([expect.objectContaining({keep_id:alternate,expected_current_id:original})]);
  await page.goto(library);
  await card.getByRole("button",{name:"Choose recording"}).click();
  await expect(card.getByText(/Take 2 ·/)).toContainText("Current edit");
  await card.getByRole("button",{name:"Open Current Edit"}).click();
  await expect(page).toHaveURL(opened);
  expect(selections).toHaveLength(1);
});

test("Short Hammer menu scrolls to Help and keeps the editor shell on transient access errors", async ({page,baseURL}) => {
  await page.setViewportSize({width:760,height:340});
  await fixture(page,baseURL!);
  await page.goto("/app/hammer?workspace_id="+first);
  await expect(page.getByLabel("Hammer workspace")).toHaveValue(first);
  await page.getByLabel("Open Hammer menu").click();
  const help=page.getByRole("dialog",{name:"Hammer menu"}).getByText(/Help & Support/i).last();
  await help.scrollIntoViewIfNeeded();
  await expect(help).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.route("**/rpc/list_my_workspace_access*",route=>route.fulfill({status:403,json:{message:"Unavailable"}}));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/Retry before changing projects/)).toBeVisible();
  await expect(page.getByLabel("Hammer workspace")).toHaveValue(first);
  await page.unroute("**/rpc/list_my_workspace_access*");
  await page.getByRole("button",{name:"Retry access check"}).click();
  await expect(page.getByText(/Retry before changing projects/)).toHaveCount(0);
});

test("Rumble keeps its own decision and prepared copy alongside YouTube without publication", async ({page,baseURL})=>{
  const state=await fixture(page,baseURL!);
  let chosen="", snapshot:Record<string,unknown> | null=null;
  const ids={workspace_id:first,workpiece_id:episode,manifest_snapshot_id:second,manifest_content_hash:"f".repeat(64)};
  const decision=(id:string)=>({destination_scope_id:id,current_decision_id:"decision-"+id,current_revision:1,
    decision:{decision_kind:"selected"},assignments:[{assignment_role:"selected",candidate_revision_id:id}]});
  await page.route("**/quench/*",async route=>{
    const path=new URL(route.request().url()).pathname.split("/").at(-1);
    const reply=(data:unknown)=>route.fulfill({json:{ok:true,data}});
    if (path==="open-authority") return reply({...ids,contract_version:"forge.quench-open-authority.v1",
      open_authority_id:episode,open_operation_id:first,state_version:1,newer_manifest_available:false,
      review_projection:{...ids,contract_version:"forge.quench-release-projection.v2",
        hammer:{...ids,readiness:{ready_for_quench:true},manifest:{captions:{},transcript:{},video:{media_id:"master",workpiece_path:"final.mp4"}}},
        metadata:{episode:{seo:{titles:[{text:"Main"},{text:"Alternate"}],description_long:"Full",description_short:"Brief",tags:["show"]}}},
        thumbnails:{candidates:["youtube","rumble"].map((id,i)=>({id,asset_path:id+".png",asset_mime_type:"image/png",candidate_ordinal:i+1,
          composite_asset_id:id,authority_verified:true,eligibility_state:"current"}))},
        destination_capabilities:["youtube","rumble"].map(id=>({id,platform:id,state:"active",current_capability:{id},
          execution_context:id==="rumble"?"manual_handoff":"provider"})),
        current_decisions:[decision("youtube"),...(chosen?[decision(chosen)]:[])]}});
    if(path==="select-candidate"){
      const payload=route.request().postDataJSON();
      chosen=payload.destination_scope_id==="rumble"?payload.candidate_revision_id:"";
      return reply({disposition:"committed"});
    }
    if(path==="prepare-manual-handoff"){
      snapshot=route.request().postDataJSON().handoff_snapshot;
      return reply({manual_handoff_snapshot_id:first});
    }
    if(path==="manual-handoffs"&&snapshot)return reply([{snapshot:{...ids,id:first,handoff_snapshot:snapshot},freshness:"current",receipts:[]}]);
    if(path==="publication-operations"||path==="manual-handoffs"||path==="publication-destinations")return reply([]);
    throw new Error("Unexpected delivery operation "+path);
  });
  await page.goto("/app/quench?workspace_id="+first+"&workpiece_id="+episode);
  await page.locator("label.quench-flow__choice").filter({hasText:"Alternate"}).click();
  await page.getByRole("button",{name:"Short",exact:true}).click();
  await page.getByRole("button",{name:"Choose destinations"}).click();
  await page.locator("article").filter({hasText:"Rumble"}).getByRole("button",{name:"Add",exact:true}).click();
  await page.getByLabel("Intended Rumble category").fill("News");
  await page.getByRole("button",{name:/Rumble candidate 2/}).click();
  await expect(page.getByRole("button",{name:/Rumble candidate 2/})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Review publication"}).click();
  await page.getByRole("button",{name:"Prepare Rumble upload"}).click();
  await expect(page.getByText("Complete your Rumble upload")).toBeVisible();
  expect(snapshot).toMatchObject({metadata:{title:"Alternate",description:"Brief",category:"News"},
    media:{video_uri:"final.mp4",thumbnail_uri:"rumble.png"}});
  await page.reload();
  await page.getByRole("button",{name:/Results/}).click();
  await expect(page.getByText("Alternate · News")).toBeVisible();
  expect(state.calls.some(path=>path.includes("claim-publication"))).toBe(false);
});

for (const role of ["owner","admin","editor","viewer"]) {
  test("Studio dashboard respects "+role+" access without granting platform permissions",async({page,baseURL})=>{
    const state=await fixture(page,baseURL!,"owner",false,role);
    await page.goto("/app?workspace_id="+second);
    await expect(page.getByText("Team · "+role,{exact:true})).toBeVisible();
    await expect(page.getByText("Team session",{exact:true})).toBeVisible();
    if(role==="viewer"){
      await expect(page.getByRole("link",{name:"Open edit · Team session"})).toHaveCount(0);
      await expect(page.getByRole("link",{name:"Inspect files · Team session"})).toBeVisible();
    }
    for(const name of ["New idea","New episode","Import recording"]) {
      const link=page.getByRole("link",{name,exact:true});
      if(role==="viewer") await expect(link).toHaveCount(0);
      else await expect(link).toHaveAttribute("href",new RegExp("workspace_id="+second));
    }
    await page.getByRole("link",{name:"Settings",exact:true}).click();
    await expect.poll(()=>state.calls.some(path=>path.endsWith("/is_platform_operator"))).toBe(true);
    await expect(page.getByText(/Beta admissions|Platform finance|Organization administration/)).toHaveCount(0);
  });
}

test("An unverified stale bookmark cannot open an episode in a fallback workspace",async({page,baseURL})=>{
  await fixture(page,baseURL!);
  await page.goto("/app/anvil?workspace_id="+user.id+"&workpiece_id="+user.id);
  await expect(page).toHaveURL(url=>url.pathname==="/app" && !url.searchParams.has("workpiece_id"));
  await expect(page.getByText("Production Dashboard",{exact:true}).first()).toBeVisible();
  await expect(page.locator("#scriptSelectSidebar")).toHaveCount(0);
});

test("Mobile ideas wait for workspace hydration and preserve the current project",async({page,baseURL})=>{
  await page.setViewportSize({width:390,height:760});
  await fixture(page,baseURL!);
  const times={created_at:"2026-12-01T12:00:00Z",updated_at:"2026-12-01T12:01:00Z",revision:1};
  await page.route("**/rest/v1/barstock_assignments*",route=>route.fulfill({json:[{...times,id:second,title:"Field reports",status:"open"}]}));
  await page.route("**/rest/v1/barstock_sparks*",route=>route.fulfill({json:[{...times,id:episode,body:"Saved idea",status:"open",source:"typed",assignment_id:second}]}));
  const list="/app/barstock?workspace_id="+first;
  await page.goto(list);
  await page.getByRole("combobox",{name:"Project",exact:true}).selectOption(second);
  await page.getByRole("button",{name:/Saved idea/}).click();
  const detail=page.locator(".barstock-mobile-detail-body");
  await expect(detail).toHaveText("Saved idea");
  await page.goBack();
  await expect(page.getByRole("combobox",{name:"Project",exact:true})).toHaveValue(second);
  await page.goForward();
  await page.reload();
  await expect(detail).toHaveText("Saved idea");
  await page.goto("/app/barstock/sparks/"+first+"?workspace_id="+first);
  await expect(page.getByText("Spark not found in this workspace.")).toBeVisible();
  await page.goBack();
  await expect(detail).toHaveText("Saved idea");
});

test("Henry isolates chat and drafts on workspace changes, sign-out and late answers", async ({page,baseURL}) => {
  await fixture(page,baseURL!);
  let finish: (()=>void) | undefined;
  let asks=0;
  const submitted: unknown[] = [];
  const delayed = new Promise<void>(resolve=>{finish=resolve;});
  await page.route("**/api/henry",async route=>{
    const data=route.request().postDataJSON();
    if(data.action==="status") return route.fulfill({json:{available:true,verified:true}});
    asks++;
    submitted.push(data.previous);
    await delayed;
    await route.fulfill({json:{text:"late answer from Solo"}}).catch(()=>{ /* request aborted on unmount */ });
  });
  await page.goto("/app/settings?workspace_id="+first);
  const input=page.getByLabel("Question for Henry");
  const open=async()=>{
    await page.getByLabel("Open Henry").click();
    if (!await input.isVisible()) await page.locator(".henry-panel__chat-header button").click();
    await expect(input).toBeVisible();
  };
  const close=()=>page.getByLabel("Close Henry panel").click();
  const empty=async()=>{
    await expect(input).toHaveValue("");
    await expect(page.locator(".henry-panel__chat-log")).toHaveText("I’m Henry, the blacksmith’s apprentice. How can I help you?");
    await expect(page.locator(".henry-panel")).not.toContainText(/late answer|Black Anvil|private draft/);
  };
  await open();
  const send=page.getByRole("button",{name:"Send",exact:true});
  await expect(send).toBeDisabled();
  await expect(page.locator(".henry-panel__chat")).toContainText("OpenAI");
  await input.fill("What did I just ask you?");
  await input.press("Enter");
  await expect(page.locator(".henry-panel__chat [role=alert]")).toContainText("No earlier question");
  expect(asks).toBe(0);
  await input.fill("private draft");
  await close();
  await open();
  await expect(input).toHaveValue("private draft");
  await page.getByRole("button",{name:"Clear chat"}).click();
  await expect(input).toHaveValue("");
  await input.fill("private local question");
  await page.getByRole("button",{name:"Clear chat"}).click();
  await expect(input).toHaveValue("");
  await input.fill("What makes a good opening?");
  await send.click();
  await expect.poll(()=>asks).toBe(1);
  expect(submitted).toEqual([[]]);
  await close();
  await page.locator("#workspace-management select").first().selectOption(second);
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id")===second);
  finish?.();
  await open();
  await empty();
  await input.fill("private draft");
  await close();
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem("forge-auth"))).toBeNull();
  await expect(page).toHaveURL(url=>url.pathname==="/app");
  await expect(page.getByText(/Preview mode ·/)).toBeVisible();
  await expect(page.getByRole("heading",{name:/Welcome to Podcasters Forge/i})).toBeVisible();
  await open();
  await empty();
  await input.fill("Signed out draft");
  await expect(send).toBeDisabled();
  await input.press("Enter");
  await expect(input).toHaveValue("Signed out draft");
  expect(asks).toBe(1);
});

test("Henry converses about known topics, retains only AI questions and rejects stale hints",async({page,baseURL})=>{
  await fixture(page,baseURL!);
  const submissions: string[][]=[];
  let release!:()=>void;
  const waiting=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/henry",async route=>{
    const data=route.request().postDataJSON();
    if(data.action==="status") return route.fulfill({json:{available:true,verified:true}});
    submissions.push(data.previous);
    if(submissions.length===2) await waiting;
    return route.fulfill({json:{text:submissions.length===1?"Original conversational explanation":"Stale reply"}});
  });
  await page.goto("/app/settings?workspace_id="+first);
  await page.getByLabel("Open Henry").click();
  const input=page.getByLabel("Question for Henry");
  const ask=page.getByRole("button",{name:"Send",exact:true});
  await input.fill("Who created the Forge?");
  await expect(ask).toBeEnabled();
  await input.press("Enter");
  await expect(page.locator(".henry-panel__chat-log")).toContainText("Henry: Original conversational explanation");
  await expect(page.locator(".henry-panel")).not.toContainText("Black Anvil");
  await input.fill("What did I just ask you?");
  await expect(ask).toBeEnabled();
  await input.press("Enter");
  await expect(page.locator(".henry-panel__chat [role=alert]")).toContainText("Who created the Forge?");
  await input.fill("Write me a full script");
  await ask.click();
  await expect(page.locator(".henry-panel__chat [role=alert]")).toContainText("Nothing was sent");
  await input.fill("What changed?");
  await ask.click();
  await expect.poll(()=>submissions.length).toBe(2);
  expect(submissions).toEqual([[],["Who created the Forge?"]]);
  await page.evaluate(()=>window.addEventListener("forge:henry:activity",event=>{
    (event as CustomEvent).detail.facts.push("viewer","editor");
  }));
  release();
  await expect(page.locator(".henry-panel__chat [role=alert]")).toContainText("screen changed");
  await expect(page.locator(".henry-panel")).not.toContainText("Stale reply");
  await page.getByRole("button",{name:"Clear chat"}).click();
  await expect(input).toHaveValue("");
});

test("Henry separates financial eligibility from verified availability and keeps help local", async({page,baseURL})=>{
  await fixture(page,baseURL!);
  let status:Record<string,unknown>={};
  let submissions=0;
  await page.route("**/api/henry",route=>{
    if(route.request().postDataJSON().action!=="status")submissions++;
    return route.fulfill({status:status.available?200:503,json:status});
  });
  for(const [state,label] of [
    ["temporary","AI temporarily unavailable"],["unavailable","AI unavailable"],
    ["excluded","AI not included or unavailable for this account"],["local","AI chat is off"],
    ["unverified","AI temporarily unavailable"]
  ]){
    status=state==="unverified"?{available:true}:{available:false,state};
    await page.goto("/app/settings?workspace_id="+first);
    await page.getByLabel("Open Henry").click();
    const input=page.getByLabel("Question for Henry");
    if(!await input.isVisible()) await page.locator(".henry-panel__chat-header button").click();
    await expect(page.locator(".henry-panel")).toContainText(label);
    await input.fill("Who wrote");
    await input.press("Shift+Enter");
    await expect(input).toHaveValue("Who wrote\n");
    if(state==="temporary")await reviewShot(page,"henry",".henry-panel");
    await input.fill("Who wrote this program?");
    await input.press("Enter");
    await expect(input).toHaveValue("Who wrote this program?");
    await expect(page.locator(".henry-panel__chat [role=alert]")).toContainText("Local guide");
    await expect(page.getByRole("button",{name:"Send"})).toBeDisabled();
    await expect(page.locator(".henry-panel__chat-log")).not.toContainText("Henry:");
    await page.getByRole("button",{name:"Explain this screen"}).click();
    await expect(page.locator(".henry-panel__answer")).toContainText("Settings");
    await expect(page.locator(".henry-panel__chat-log")).not.toContainText("Settings");
  }
  expect(submissions).toBe(0);
});

test("Henry keeps failed drafts out of history and never simulates a reply or retries", async({page,baseURL})=>{
  await fixture(page,baseURL!);
  const submissions: string[][]=[];
  const answers = [
    {status:400,json:{blocked:true}},
    {status:200,json:{local:true,text:"legacy canned response"}},
    {status:503,json:{available:false,state:"temporary"}},
    {status:200,json:{text:"Let’s start with the words you want to say."}},
  ];
  await page.route("**/api/henry", route=>{
    const data=route.request().postDataJSON();
    if(data.action==="status") return route.fulfill({json:{available:true,verified:true}});
    submissions.push(data.previous);
    return route.fulfill(answers[submissions.length-1]);
  });
  await page.goto("/app/settings?workspace_id="+first);
  await page.getByLabel("Open Henry").click();
  const input=page.getByLabel("Question for Henry");
  const chat=page.locator(".henry-panel__chat");
  const send=chat.getByRole("button",{name:"Send"});
  for (const question of ["protected topic","old server response","What is the difference between Hearth and Anvil?"]){
    await input.fill(question);
    await send.click();
    await expect(chat.getByRole("alert")).toBeVisible();
    await expect(input).toHaveValue(question);
    await expect(chat.locator(".henry-panel__chat-log")).not.toContainText("Henry:");
    await expect(chat).not.toContainText("legacy canned response");
  }
  await expect(send).toBeDisabled();
  await input.press("Enter");
  await chat.getByRole("button",{name:"Check AI availability"}).click();
  await expect(send).toBeEnabled();
  expect(submissions.length).toBe(3);
  await input.fill("How should I start?");
  await send.click();
  await expect(chat.locator(".henry-panel__chat-log")).toContainText("Let’s start with the words");
  expect(submissions).toEqual([[],[],[],[]]);
});

async function reviewShot(page:Page, label:string, selector?:string) {
  if (!process.env.FORGE_REVIEW_DIR) return;
  const path=process.env.FORGE_REVIEW_DIR+"/"+label+".png";
  if(selector) await page.locator(selector).first().screenshot({path});
  else await page.screenshot({path});
}

test("Manage ten episodes, preserve a failed deletion and refresh measured capacity",async({page,baseURL})=>{
  await fixture(page,baseURL!);
  const stamp="2026-12-05T11:00:00Z";
  const rows=Array.from({length:10},(_,i)=>({
    id:episode.slice(0,-2)+String(i+1).padStart(2,"0"),workspace_id:first,
    label:"Harbor interview "+(i+1),created_at:stamp,updated_at:stamp,archived_at:null as string|null,
    inventory:{bytes:9000,reusableBytes:1000,scripts:1,recordings:2,assets:1,exports:0,renders:0,other:0},
  }));
  const writes:string[]=[];
  await page.route("**/episodes?include_archived=1",route=>route.fulfill({json:{ok:true,data:{episodes:rows}}}));
  await page.route("**/rpc/read_my_storage_capacity*",route=>{
    const used=rows.length*9000;
    return route.fulfill({json:{term:"forge.storage-capacity.v1",base_bytes:100000,addon_bytes:0,total_bytes:100000,used_bytes:used,remaining_bytes:100000-used,usage_complete:true,delete_only:false}});
  });
  await page.route(/\/workpieces\/[^/]+\/(archive|restore|delete)$/,route=>{
    const [,id,action]=route.request().url().split("/").slice(-3);
    const body=route.request().postDataJSON();
    expect(body.workspace_id).toBe(first);
    const row=rows.find(r=>r.id===id)!;
    writes.push(action);
    if(action==="delete"){
      expect(row.archived_at).toBe(stamp);
      if(id.endsWith("03"))return route.fulfill({status:409,json:{ok:false,error:"fixture conflict"}});
      rows.splice(rows.indexOf(row),1);
      return route.fulfill({json:{ok:true,data:{result:{workpiece_id:id,workspace_id:first,deletion_mode:body.deletion_mode,warnings:[]}}}});
    }
    row.archived_at=action==="archive"?stamp:null;
    return route.fulfill({json:{ok:true,data:{workpiece:row}}});
  });
  await page.goto("/app/tongs?mode=storage&workspace_id="+first);
  const panel=page.locator(".episode-library");
  const button=(name:string)=>panel.getByRole("button",{name,exact:true});
  await expect(panel).toContainText("10% or less");
  await expect(panel.locator(".library-row")).toHaveCount(10);
  await expect(button("Delete selected")).toHaveCount(0);
  await panel.getByLabel("Find episode").fill("INTERVIEW");
  await panel.getByLabel("Sort by").selectOption("Name");
  await reviewShot(page,"inventory",".episode-library");
  for (const action of ["archive","restore","archive","delete"]){
    await button("Select all matching").click();
    await button(action==="archive"?"Archive selected":action==="restore"?"Restore to active":"Delete selected").click();
    await expect(panel.locator(".library-review li")).toHaveCount(10);
    await expect(panel.locator(".library-review")).toContainText("Solo");
    if(action==="delete"){
      await expect(button("Confirm delete")).toBeDisabled();
      await panel.getByLabel("Deletion mode").selectOption("delete_keep_reusable_media");
      await reviewShot(page,"bulk",".library-review");
      await panel.getByLabel("Type DELETE to confirm").fill("DELETE");
    }
    await button("Confirm "+action).click();
    await expect(panel.locator(".library-review")).toHaveCount(0);
    if(action!=="delete"){
      await button(action==="archive"?"Archived Episodes":"Active episodes").click();
      await expect(panel.locator(".library-row")).toHaveCount(10);
    }
  }
  await expect(panel.locator(".library-row")).toHaveCount(1);
  await expect(panel.locator(".library-row")).toContainText("Harbor interview 3");
  await expect(panel).toContainText("Could not confirm");
  await expect(panel).not.toContainText("10% or less");
  await expect(panel).toContainText("remaining");
  expect(writes).toHaveLength(40);
  await reviewShot(page,"partial",".episode-library");
});

test("Dashboard retake checks script and search clears revoked results before navigation",async({page,baseURL})=>{
  const state=await fixture(page,baseURL!);
  await page.goto("/app?workspace_id="+first);
  await page.getByLabel("Other actions for Harbor stories").click();
  await page.getByRole("button",{name:/Record another take/}).click();
  await expect(page.getByText(/approve the current script/)).toBeVisible();
  await reviewShot(page,"retake");
  await page.getByRole("button",{name:"Search Forge"}).click();
  const modal=page.getByRole("dialog",{name:"Search Forge"});
  await expect(modal.getByText("Studio",{exact:true})).toBeVisible();
  await reviewShot(page,"search");
  await modal.getByRole("combobox").selectOption("Episodes");
  await modal.getByLabel("Search by name").fill("AM Ses");
  await expect(modal.getByText("Harbor stories",{exact:true})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await expect(modal.getByText("Team session",{exact:true})).toBeVisible();
  expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await reviewShot(page,"mobile");
  state.revoke();
  await modal.getByText("Team session",{exact:true}).click();
  await expect(modal.getByText(/Search unavailable/)).toBeVisible();
  await expect(modal.getByText("Team session",{exact:true})).toHaveCount(0);
  await expect(page).toHaveURL(url=>url.searchParams.get("workspace_id")===first);
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
});

test("Founder review screens",async ({page,baseURL})=>{
  if(!process.env.FORGE_REVIEW_DIR)return;
  await fixture(page,baseURL!);
  for(const [label,route] of [["dashboard",""],["library","/tongs?mode=storage"],["help","/help"],["account","/settings"],["about","/about"]]){
    await page.goto("/app"+route+(route.includes("?")?"&":"?")+"workspace_id="+first);
    await expect(page.locator("main").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.screenshot({path:process.env.FORGE_REVIEW_DIR+"/"+label+".png",fullPage:label!=="library"});
  }
});

test("An approved retake goes to Anvil without mutating the current edit",async({page,baseURL})=>{
  const state=await fixture(page,baseURL!);
  await page.route("**/production-script",route=>route.fulfill({json:{ok:true,data:{workspace_id:first,
    workpiece_id:episode,script_approval_id:first,ready_transition_id:second,source_file_path:"script/script.md"}}}));
  await page.goto("/app?workspace_id="+first);
  await page.getByLabel("Other actions for Harbor stories").click();
  await page.getByRole("button",{name:/Record another take/}).click();
  await expect(page).toHaveURL(url=>url.pathname==="/app/anvil" && url.searchParams.get("workspace_id")===first
    && url.searchParams.get("workpiece_id")===episode && url.searchParams.get("script_path")==="script/script.md");
  expect(state.calls.some(path=>path.includes("canonical-recording"))).toBe(false);
});

// The title, active selection, archive inspection and bulk targets are four
// different things. Duplicate labels must never substitute one ID for another.
function libraryEpisodes(count: number, archived = false) {
  return Array.from({length:count}, (_,i) => {
    const stamp = new Date(Date.UTC(2026,11,20-i)).toISOString();
    return {
      id: (archived ? "88888888" : "77777777") + "-1111-4111-8111-" + String(i+1).padStart(12,"0"),
      workspace_id:first, label:"Harbor interview " + (i+1),
      created_at:stamp, updated_at:stamp, archived_at:archived ? stamp : null,
      inventory:{bytes:8192,reusableBytes:0,scripts:1,recordings:1,assets:0,exports:0,renders:0,other:0},
    };
  });
}

async function searchTitles(page: Page, name: string) {
  // The shell replaces its search dialog when it verifies the initial workspace.
  await expect(page.locator(".production-lead h2")).toBeVisible();
  await page.getByRole("button",{name:"Search Forge"}).click();
  const dialog = page.getByRole("dialog",{name:"Search Forge"});
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox").selectOption("Episodes");
  await dialog.getByLabel("Search by name").fill(name);
  return dialog.locator("article").filter({has:page.getByRole("button",{name,exact:true})});
}

test("Episode names preserve the exact Dashboard selection, even behind a newer episode", async ({page,baseURL}) => {
  const state = await fixture(page,baseURL!);
  const [newest,previous] = libraryEpisodes(2);
  const target = {...previous, label:"Lighthouse stories", canonical_recording:{
    id:episode, status:"sealed", media_path:"recordings/source.wav", media_id:"source", media_bytes:4096,
  }};
  await page.route("**/workspaces/"+first+"/episodes*", route =>
    route.fulfill({json:{ok:true,data:{episodes:[newest,target]}}}));
  await page.goto("/app?workspace_id="+second);
  const lead = page.locator(".production-lead h2");
  await expect(lead).toHaveText("Team session");
  const matches = await searchTitles(page,target.label);
  await matches.getByRole("button",{name:target.label,exact:true}).click();
  const selected = (url:URL) => url.pathname==="/app" && url.searchParams.get("workspace_id")===first
    && url.searchParams.get("workpiece_id")===target.id;
  await expect(page).toHaveURL(selected);
  await expect(lead).toHaveText(target.label);
  await expect(page.getByRole("link",{name:"Open edit · "+target.label})).toHaveAttribute("href",
    "/app/hammer/editor?workspace_id="+first+"&workpiece_id="+target.id);
  await reviewShot(page,"selected-dashboard",".production-dashboard");
  await page.reload();
  await expect(lead).toHaveText(target.label);
  await page.goBack();
  await expect(lead).toHaveText("Team session");
  await page.goForward();
  await expect(lead).toHaveText(target.label);
  await page.getByRole("button",{name:newest.label,exact:true}).click();
  await expect(lead).toHaveText(newest.label);
  await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workpiece_id")===newest.id);
  await page.getByRole("button",{name:"Show other workspaces"}).click();
  await page.locator(".other-productions > details > summary").click();
  await page.getByRole("button",{name:"Team session",exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workspace_id")===second
    && url.searchParams.get("workpiece_id")===episode);
  await expect(lead).toHaveText("Team session");
  expect(state.calls.some(path=>path.endsWith("/open-authority"))).toBe(false);
});

test("An unavailable episode never selects an unrelated recent episode", async ({page,baseURL}) => {
  await fixture(page,baseURL!);
  await page.goto("/app?workspace_id="+first+"&workpiece_id="+second);
  const lead = page.locator(".production-lead");
  await expect(lead).toContainText(/unavailable|no longer|not available|could not|couldn.t/i);
  await expect(lead).not.toContainText("Harbor stories");
  await expect(lead.getByRole("link",{name:/Open edit/})).toHaveCount(0);
  await reviewShot(page,"unavailable-episode",".production-lead");
});

test("A changed search result cannot silently switch from archive inspection to production", async ({page,baseURL})=>{
  const state=await fixture(page,baseURL!);
  const [target]=libraryEpisodes(1,true);
  await page.route("**/workspaces/"+first+"/episodes*",route=>route.fulfill({json:{ok:true,data:{episodes:[target]}}}));
  await page.goto("/app?workspace_id="+second);
  const result=await searchTitles(page,target.label);
  await expect(result).toContainText("Archived");
  target.archived_at=null;
  target.updated_at="2026-12-21T00:00:00Z";
  await result.getByRole("button",{name:target.label,exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Search Forge"})).toContainText(/changed|unavailable/i);
  await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workspace_id")===second
    && !url.searchParams.has("workpiece_id"));
  expect(state.calls.some(path=>/\/(restore|delete|archive|open-authority)$/.test(path))).toBe(false);
});

test("An archived namesake opens its own Tongs row beyond page one without selecting it for deletion", async ({page,baseURL}) => {
  const state = await fixture(page,baseURL!);
  const active = libraryEpisodes(1)[0];
  const archive = libraryEpisodes(38,true);
  const old = archive[37];
  old.label = active.label = "Lighthouse stories";
  await page.route("**/workspaces/"+first+"/episodes*",route=>{
    const include = new URL(route.request().url()).searchParams.get("include_archived")==="1";
    return route.fulfill({json:{ok:true,data:{episodes:include?[active,...archive]:[active]}}});
  });
  await page.goto("/app?workspace_id="+first);
  const matches = await searchTitles(page,old.label);
  await expect(matches).toHaveCount(2);
  await reviewShot(page,"namesakes",".forge-search");
  await matches.filter({hasText:"Archived"}).getByRole("button",{name:old.label,exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==="/app/tongs" && url.searchParams.get("mode")==="storage"
    && url.searchParams.get("workspace_id")===first && url.searchParams.get("workpiece_id")===old.id
    && url.searchParams.get("archive")==="1");
  const library=page.locator(".episode-library");
  await expect(library.getByRole("button",{name:"Archived Episodes",exact:true})).toHaveAttribute("aria-pressed","true");
  const row=library.locator(".library-row").filter({hasText:old.label});
  await expect(row).toBeInViewport();
  await expect.poll(()=>row.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await expect(library).toContainText("0 selected");
  await expect(library.getByRole("button",{name:"Delete selected",exact:true})).toBeDisabled();
  await reviewShot(page,"archived-inspection");
  old.archived_at=null;
  await page.reload();
  await expect(page.getByRole("alert").filter({hasText:/Episode unavailable or moved/})).toBeVisible();
  await expect(page.locator("#episode-inspection")).toHaveCount(0);
  await expect(library.getByRole("checkbox",{checked:true})).toHaveCount(0);
  expect(state.calls.some(path=>/\/(restore|delete|archive|open-authority)$/.test(path))).toBe(false);
});

test("Viewer title search leads to Dashboard with only permitted actions", async({page,baseURL})=>{
  await fixture(page,baseURL!,"owner",false,"viewer");
  await page.setViewportSize({width:390,height:844});
  await page.goto("/app?workspace_id="+first);
  const result=await searchTitles(page,"Team session");
  await result.getByRole("button",{name:"Team session",exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workspace_id")===second
    && url.searchParams.get("workpiece_id")===episode);
  const lead=page.locator(".production-lead");
  await expect(lead.getByRole("link",{name:"Inspect files · Team session"})).toBeVisible();
  await lead.getByLabel("Other actions for Team session").click();
  await expect(lead.getByRole("button",{name:/Record another take|Open existing edit|Review publishing readiness/})).toHaveCount(0);
  await expect(lead.getByRole("button",{name:/Manage episode files/})).toBeVisible();
  await reviewShot(page,"viewer-dashboard",".production-lead");
});

for(const width of [1360,390]) {
  test("Tongs keeps bulk controls visible after scrolling through 173 episodes at "+width+"px",async ({page,baseURL})=>{
    await page.setViewportSize({width,height:844});
    const state=await fixture(page,baseURL!,"admin");
    const rows=libraryEpisodes(173);
    const archived=libraryEpisodes(1,true);
    await page.route("**/workspaces/"+first+"/episodes*",route=>route.fulfill({json:{ok:true,data:{
      episodes:new URL(route.request().url()).searchParams.has("include_archived")?[...rows,...archived]:rows,
    }}}));
    await page.goto("/app/tongs?mode=storage&workspace_id="+first);
    const panel=page.locator(".episode-library");
    const button=(name:string)=>panel.getByRole("button",{name,exact:true});
    const entries=panel.locator(".library-row");
    await expect(entries).toHaveCount(30);
    await entries.first().getByRole("checkbox").check();
    for(const expected of [60,90,120,150,173]){
      await button("Show more episodes").click();
      await expect(entries).toHaveCount(expected);
    }
    await entries.last().getByRole("checkbox").check();
    await expect(entries.first().getByRole("checkbox")).toBeChecked();
    await expect(entries.last()).toBeInViewport();
    await expect(button("Archive selected")).toBeInViewport({ratio:0.95});
    await expect(button("Clear selection")).toBeInViewport({ratio:0.95});
    await expect(button("Archive selected")).toBeEnabled();
    await expect(button("Delete selected")).toHaveCount(0);
    await expect(panel).toContainText("2 selected");
    await expect(panel).toContainText("16.0 KiB");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await reviewShot(page,"bulk-scrolled-"+width);
    await button("Archive selected").click();
    const review=panel.locator(".library-review");
    await expect(review.locator("li")).toHaveCount(2);
    await expect(review).toContainText(rows[0].label);
    await expect(review).toContainText(rows[172].label);
    await expect(review).toContainText("Solo");
    await reviewShot(page,"archive-review-"+width,".library-review");
    await button("Cancel").click();
    await button("Select all matching").click();
    await expect(panel).toContainText("173 selected");
    await button("Clear selection").click();
    await expect(panel).toContainText("0 selected");
    await expect(button("Archive selected")).toBeDisabled();
    await button("Archived Episodes").click();
    await expect(entries).toHaveCount(1);
    await entries.first().getByRole("checkbox").check();
    await expect(button("Restore to active")).toBeEnabled();
    await expect(button("Delete selected")).toHaveCount(0);
    await button("Clear selection").click();
    await button("Active episodes").click();
    await button(rows[1].label).click();
    await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workspace_id")===first
      && url.searchParams.get("workpiece_id")===rows[1].id);
    await expect(page.locator(".production-lead h2")).toHaveText(rows[1].label);
    expect(state.calls.some(path=>/\/(archive|restore|delete)$/.test(path))).toBe(false);
  });
}

test("Hammer blocks an inconsistent editorial pointer and returns to the same Dashboard episode", async ({page,baseURL})=>{
  const state=await fixture(page,baseURL!);
  const revision="55555555-5555-4555-8555-555555555555";
  const scope={workspace_id:first, workpiece_id:episode};
  const media={media_id:"source",media_path:"recordings/source.wav"};
  const digest="c".repeat(64);
  const path="hammer/revisions/"+revision+"/editorial-authority.v1.json";
  const writes:string[]=[];
  let reads=0;
  await page.route("**/workspaces/"+first+"/workpieces/"+episode+"/hammer/open-authority",route=>{
    expect(route.request().postDataJSON().transcript_policy).toBe("reuse_only");
    return route.fulfill({json:{ok:true,data:{
      canonical_recording:{...scope,...media,id:episode,status:"sealed",media_signature:digest,media_bytes:1234},
      revision:{...scope,id:revision,canonical_recording_id:episode,status:"active",
        editorial_authority_path:path,editorial_authority_fingerprint:"a".repeat(64)},
      preparation_attempt:{...scope,...media,id:second,canonical_recording_id:episode,
        recording_revision_id:revision,media_hash:digest,state:"ready",transcript_policy:"reuse_only"},
    }}});
  });
  await page.route("**/workpieces/"+episode+"/read-file*",route=>{
    if(new URL(route.request().url()).searchParams.get("path")!==path)
      return route.fulfill({status:404,json:{ok:false}});
    reads++;
    return route.fulfill({json:{ok:true,data:{},file_row:{path,workpiece_id:episode,hash_value:"b".repeat(64)}}});
  });
  await page.route("**/workspaces/"+first+"/workpieces/"+episode+"/hammer/canonical-transcript",route=>{
    // Saved transcript discovery uses a POST with the exact read identity.
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({
      canonical_recording_id:episode,recording_revision_id:revision,source_sha256:digest,
    });
    return route.fulfill({json:{ok:true,data:{outcome:"absent"}}});
  });
  page.on("request",req=>{
    const url=new URL(req.url());
    if(req.method()!=="GET" && url.pathname.includes("/workpieces/") && !/\/hammer\/(open-authority|canonical-transcript)$/.test(url.pathname))
      writes.push(url.pathname);
  });
  await page.goto("/app/hammer/editor?workspace_id="+first+"&workpiece_id="+episode);
  const panel=page.locator(".hammer-prep-shell__failure-card");
  await expect(panel).toContainText("We couldn’t verify the saved edit.");
  expect(reads).toBeGreaterThan(0);
  await expect(panel.getByRole("button",{name:/retry/i})).toBeVisible();
  const back=panel.getByRole("link",{name:"Return to episode",exact:true});
  await expect(back).toBeVisible();
  await reviewShot(page,"hammer-recovery",".hammer-prep-shell__failure-card");
  await back.click();
  await expect(page).toHaveURL(url=>url.pathname==="/app" && url.searchParams.get("workspace_id")===first
    && url.searchParams.get("workpiece_id")===episode);
  await expect(page.locator(".production-lead h2")).toHaveText("Harbor stories");
  expect(writes).toEqual([]);
  expect(state.calls.some(path=>path.includes("/canonical-recording/") || path.includes("/transcribe"))).toBe(false);
});

test("Tongs shows measured categories to a viewer without exposing implementation details or bulk actions", async ({page,baseURL})=>{
  await fixture(page,baseURL!,"viewer");
  const [item]=libraryEpisodes(1);
  const id=item.id;
  const categoryBytes={scripts:1024,recordings:32768,assets:2048,editing:4096,exports:8192,renders:8192,other:1024};
  const bytes=Object.values(categoryBytes).reduce((n,v)=>n+v,0);
  const inventory={...item.inventory,categoryBytes,bytes,assets:1,exports:1,renders:1,editing:1,other:1};
  await page.route("**/workspaces/"+first+"/episodes*",route=>route.fulfill({json:{ok:true,data:{
    episodes:[{...item,label:"Morning on the pier",inventory}],
  }}}));
  await page.route("**/rpc/read_my_storage_capacity*",route=>route.fulfill({json:{
    term:"forge.storage-capacity.v1",base_bytes:1048576,addon_bytes:0,total_bytes:1048576,
    used_bytes:524288,remaining_bytes:524288,usage_complete:true,delete_only:false,
  }}));
  await page.route("**/workpieces/"+id+"/storage*",route=>route.fulfill({json:{ok:true,data:{listing:{
    source:{kind:"cloud_workpiece",bucket:"fixture-internal-bucket",workspace_id:first,workpiece_id:id,
      prefix:null,root_path:"workpieces/"+id},
    nodes:[{name:".keep",kind:"file",path:"workpieces/"+id+"/.keep",bytes:0},
      {name:"editorial-authority.v1.json",kind:"file",path:"workpieces/"+id+"/hammer/editorial-authority.v1.json",bytes:4096},
      {name:"Morning.wav",kind:"file",path:"workpieces/"+id+"/recordings/Morning.wav",bytes:32768}],
  }}}}));
  await page.goto("/app/tongs?mode=storage&workspace_id="+first+"&workpiece_id="+id);
  const library=page.locator(".episode-library");
  await expect(library).toContainText("512 KiB");
  await expect(library.getByRole("checkbox")).toHaveCount(0);
  await expect(library.getByRole("button",{name:/Archive selected|Restore to active|Delete selected/})).toHaveCount(0);
  const panel=page.locator("#episode-inspection");
  for (const text of ["Morning on the pier","Forge Cloud","Scripts and revisions","Editing projects","Rendered exports",
    "1.0 KiB","32.0 KiB","4.0 KiB","16.0 KiB","56.0 KiB"])
    await expect(panel).toContainText(text);
  await panel.getByText("Preview files and recordings",{exact:true}).click();
  await expect(panel.getByText("Morning.wav · 32.0 KiB",{exact:true})).toBeVisible();
  const storage=page.locator(".tongs-storage");
  for (const text of [id,first,"fixture-internal-bucket","workpieces/","editorial-authority.v1.json",".keep"])
    await expect(storage).not.toContainText(text);
  for(const width of [1360,390]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(width>1200) expect(await panel.evaluate(el=>el.clientWidth)).toBeGreaterThan(800);
    await reviewShot(page,"storage-"+width,"#episode-inspection");
  }
  // Equivalent CSS viewports for a 1360 × 844 window. Browser chrome and
  // raster scaling are not simulated by this layout check.
  for(const percent of [80,125,200]){
    const width=Math.floor(1360*100/percent);
    await page.setViewportSize({width,height:Math.floor(844*100/percent)});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const layout=await page.evaluate(()=>({
      width:document.documentElement.scrollWidth,
      beyond:[...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1)
        .slice(0,8).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right]),
    }));
    expect(layout.width,JSON.stringify(layout)).toBeLessThanOrEqual(width+1);
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await expect(panel.getByText("Morning.wav · 32.0 KiB",{exact:true})).toBeVisible();
    await reviewShot(page,"storage-reflow-"+percent,"#episode-inspection");
  }
});

test("About the Forge identifies its release baseline and gives creators working support and legal links",async({page,baseURL})=>{
  await fixture(page,baseURL!);
  await page.goto("/app/about?workspace_id="+first);
  const about=page.locator("main").filter({has:page.getByRole("heading",{name:"About the Forge"})}).last();
  await expect(about).toContainText("Release baseline · v1.2.0 Fire Burning");
  await expect(about).not.toContainText(/Version unavailable|0\.0\.0/);
  await expect(about).toContainText("Black Anvil Studios");
  await expect(about).toContainText("Joe Schramer");
  for (const path of ["/terms","/privacy","/app/help","/app/iron-mine","mailto:support@podcastersforge.com"]) {
    await expect(about.locator('a[href^="'+path+'"]')).toBeVisible();
  }
  const brand=about.getByRole("img",{name:/Forge/i});
  await expect(brand).toBeVisible();
  await expect.poll(()=>brand.evaluate(el=>el instanceof HTMLImageElement && el.complete && el.naturalWidth>0)).toBe(true);
  for (const width of [1360,390]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await reviewShot(page,"about-"+width,"main");
  }
});
