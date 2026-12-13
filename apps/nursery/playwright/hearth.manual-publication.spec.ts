import { test, expect, type Page } from "playwright/test";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { openWorkpieceInHearth } from "./helpers/hearth-phase4-actions";
import { readHearthPhase4Artifact } from "./helpers/hearth-phase4-fixtures";

const observations:Array<Record<string,unknown>>=[];
const pending=new Set<Promise<void>>();
let phase='publication';
function observeAuthority(page:Page,context='primary'){
  page.on('response',response=>{
    if(!/\/(script-approval|ready-scripts)(\?|$)/.test(response.url()))return;
    const read=response.json().then(body=>{
      const data=body?.data,approval=data?.current_approval;
      observations.push({context,endpoint:new URL(response.url()).pathname,status:response.status(),
        approval:approval?{revision:approval.approval_revision,hash:approval.script_content_hash,sourceRevision:approval.source_file_revision}:null,
        dataKeys:data&&typeof data==='object'?Object.keys(data):[]});
    }).catch(()=>{observations.push({status:response.status(),unreadable:true});}).finally(()=>pending.delete(read));
    pending.add(read);
  });
}
test.beforeEach(async({page})=>{observations.length=0;phase='publication';observeAuthority(page);});
test.afterEach(async({page},info)=>{
  if(info.status===info.expectedStatus)return;
  await writeFile(info.outputPath('ready-authority.json'),JSON.stringify({phase,observations,pendingAuthorityReads:pending.size,
    readyLabels:await page.locator('.hs-episode-ready-pill').allTextContents().catch(()=>[])},null,2));
});

test("real Hearth manual Save publishes exact bytes before Approve and Ready", async ({page,browser}) => {
  const artifact=readHearthPhase4Artifact();
  await page.goto(`/apps/hearth?${new URLSearchParams({workspace_id:artifact.workspace_id,workpiece_id:artifact.workpiece_id})}`);
  await openWorkpieceInHearth(page,artifact.handoff.title);
  await page.getByRole("tab",{name:"Script",exact:true}).click();
  await page.getByRole("button",{name:"Manual Draft (no AI)",exact:true}).click();
  const editor=page.locator("textarea.hs-textarea-body");
  await expect(editor).toBeVisible();
  const original=await editor.inputValue();
  const revised=original.replace("[/s1]","Manual publication certification, using synthetic local fixture content.\n[/s1]");
  expect(revised).not.toBe(original);
  const approve=page.getByRole("button",{name:"Approve Script",exact:true});
  await expect(approve).toBeEnabled({timeout:30000});
  const publish=async(text:string)=>{
    await editor.fill(text);
    await expect(approve).toBeDisabled();
    const response=page.waitForResponse(r=>r.request().method()==="POST" && r.url().includes(`/workpieces/${artifact.workpiece_id}/script-publication`));
    await page.getByRole("button",{name:"Save draft",exact:true}).click();
    const result=await response;expect(result.ok()).toBe(true);
    const body=await result.json();const operation=body.data??body;
    expect(operation.state).toBe("committed");
    expect(operation.receipt.workspace_id).toBe(artifact.workspace_id);
    expect(operation.receipt.workpiece_id).toBe(artifact.workpiece_id);
    expect(operation.receipt.sha256).toBe(createHash("sha256").update(text.replace(/\r\n?/g,"\n").normalize("NFC")).digest("hex"));
    await expect(approve).toBeEnabled();await approve.click();
    await expect(page.locator(".hs-episode-ready-pill")).toHaveText("Ready");
    return operation.receipt;
  };
  const changed=await publish(revised);
  const restored=await publish(original);
  expect(restored.revision).toBeGreaterThan(changed.revision);
  phase='reload';await page.reload();await openWorkpieceInHearth(page,artifact.handoff.title);
  await page.getByRole("tab",{name:"Script",exact:true}).click();
  await page.getByRole("button",{name:"Manual Draft (no AI)",exact:true}).click();
  await expect(editor).toHaveValue(original);
  await expect(page.locator(".hs-episode-ready-pill")).toHaveText("Ready");
  phase='session-restoration';
  const projectUse=test.info().project.use;
  const restoredContext=await browser.newContext({storageState:await page.context().storageState(),baseURL:new URL(page.url()).origin,
    proxy:projectUse.proxy,serviceWorkers:projectUse.serviceWorkers,extraHTTPHeaders:projectUse.extraHTTPHeaders,ignoreHTTPSErrors:projectUse.ignoreHTTPSErrors});
  try{
    const restoredPage=await restoredContext.newPage();observeAuthority(restoredPage,'restored-session');
    await restoredPage.goto(page.url());await openWorkpieceInHearth(restoredPage,artifact.handoff.title);
    await restoredPage.getByRole('tab',{name:'Script',exact:true}).click();
    await restoredPage.getByRole('button',{name:'Manual Draft (no AI)',exact:true}).click();
    await expect(restoredPage.locator('textarea.hs-textarea-body')).toHaveValue(original);
    await expect(restoredPage.locator('.hs-episode-ready-pill')).toHaveText('Ready');
  }finally{await restoredContext.close();}
});
