import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { withdrawalIds } from "../src/lib/youtube-status";
import { reviewConsent, retentionPlan } from "../server/publishing/youtube-retention";

test("withdrawal covers pending and orphan connections without a destination or workspace", () => {
  const row = { provider: "google", provider_connection_id: "a", state: "pending_authorization" };
  assert.deepEqual(withdrawalIds([row, row, {...row,state:"invalid",provider_connection_id:"b"},
    {...row,state:"disconnected",provider_connection_id:"c"}, {...row,state:"revoked",provider_connection_id:"d"},
    {...row,provider:"spotify",provider_connection_id:"e"}]), ["a","b"]);
  assert.throws(() => withdrawalIds(null));
  assert.throws(() => withdrawalIds([{provider:"google"}]));
});
import { createYoutubeConnectionHandler } from "../server/publishing/create-youtube-connection-handler";
import { disconnectYoutubeConnection, refreshYoutubeConnection } from "../server/publishing/youtube-connection-service";
import { youtubeChannels } from "../src/lib/youtube-status";

const read = (file:string) => readFileSync(new URL("../public/" + file, import.meta.url), "utf8");
test("public routes resolve before shell fallback and link policies by name", () => {
  const routes = read("_redirects").trim().split(/\r?\n/).map(line => line.trim().split(/\s+/));
  for (const [path,file] of Object.entries({"/":"forge-home.html","/privacy":"privacy/index.html",
    "/terms":"terms/index.html","/beta":"beta/index.html","/beta/thanks":"beta/thanks.html"})) {
    const rule = routes.find(([from]) => from === path || from === "/*");
    assert.equal(rule?.[1], "/"+file);
    assert.match(rule![2], /^200!?$/);
    const html = read(file);
    assert.match(html, /href="\/privacy">Privacy Policy<\/a>/);
    assert.match(html, /href="\/terms">Terms of Service<\/a>/);
    for (const [,anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="'+anchor+'"'));
  }
  for (const phrase of ["Controlled preview","ten beta podcasts","platform owner","workspace grant","manual destinations","still being tested","Signing in does not connect"]) assert.ok(read("forge-home.html").includes(phrase));
  assert.ok(read("beta/index.html").indexOf("Netlify Forms") < read("beta/index.html").indexOf("<button"));
  assert.match(read("privacy/index.html"),/does not prove erasure/);
  assert.doesNotMatch(read("terms/index.html"),/renew as disclosed|Cancellation stops|Refunds follow/);
});

const day = 86400000;
const row = {lastAuthorized:0,oldestObservation:0};
test("earliest calendar deadline controls, including old observations and account closure", () => {
  for (const key of ["closed","requested","disconnected"]) {
    const event = {...row,[key]:day,providerRevoked:0};
    assert.deepEqual(retentionPlan(event,day),{action:"erase",due:8*day,overdue:false});
    assert.equal(retentionPlan(event,8*day).overdue,true);
  }
  assert.equal(retentionPlan({...row,providerRevoked:day},day).due,30*day);
  assert.equal(retentionPlan({...row,lastAuthorized:25*day},25*day).action,"verify");
  assert.equal(retentionPlan({...row,lastAuthorized:29*day},30*day).action,"erase");
  assert.throws(()=>retentionPlan({...row,requested:NaN},day));
});

test("periodic checks block on failure and never accept a hidden channel or retained backup as erasure", async () => {
  const calls:string[] = [];
  const ops = {
    verifyAndRefresh:async()=>{calls.push("verify");return "invalid_grant" as const},
    block:async()=>{calls.push("block")},
    requestErasure:async(d:number)=>{assert.equal(d,30*day);calls.push("erase")},
    readRemaining:async()=>({channels:0}),
  };
  assert.equal(await reviewConsent(row,0,ops),"waiting");
  assert.equal(await reviewConsent(row,day,ops),"escalate");
  assert.deepEqual(calls,["verify","block","erase"]);
  const counts={accounts:0,channels:0,credentials:0,capabilities:0,jobs:0,derivatives:0,logs:0,backups:1,processors:0};
  for (const backups of [1,0]) assert.equal(await reviewConsent({...row,providerRevoked:day},day,
    {...ops,readRemaining:async()=>({...counts,backups})}), backups ? "escalate":"verified_empty");
  assert.equal(await reviewConsent(row,day,{...ops,verifyAndRefresh:async()=> "current"}),"refreshed");
  assert.equal(await reviewConsent(row,day,{...ops,verifyAndRefresh:async()=>{throw Error()}}),"escalate");
});

test("only distinct executable destinations appear as grant choices",()=>{
  const dest={connection_id:"a",display_label:"Show",external_destination_id:"UC",state:"active",current_capability_revision_id:"cap"};
  const channels=youtubeChannels([{provider:"google",provider_connection_id:"a",state:"active",credential_state:"available"}],
    [{...dest,id:"first"},{...dest,id:"other",state:"unavailable"},{...dest,id:"second"}]);
  assert.deepEqual(channels[0].destinationIds,["first","second"]);
});

const config={clientId:"fixture",clientSecret:"fixture",redirectUri:"https://forge.invalid/callback"};
test("missing revocation receipt and revoked refresh both fail before token use",async()=>{
  let calls=0;
  const args={connectionId:"a",ownerUserId:"owner",config:{...config,fetchImpl:async()=>{calls++;throw Error()}},
    rpc:{rpc:async(fn:string)=>({error:null,data:fn.startsWith("get_")?{owner_user_id:"owner",provider:"google",connection_state:"revoked"}:{}})}};
  await assert.rejects(disconnectYoutubeConnection(args),/local_revocation_unconfirmed/);
  await assert.rejects(refreshYoutubeConnection(args),/reauthorization_required/);
  assert.equal(calls,0);
});

test("owner and explicit grant checks reject missing intent, stale revisions and nonowners",async t=>{
  let owner=false, conflict=true, writes=0;
  t.mock.method(globalThis,"fetch",async (input:RequestInfo|URL,init?:RequestInit)=>{
    const path=new URL(String(input)).pathname;
    if(path==="/auth/v1/user")return Response.json({id:"user"});
    if(path.endsWith("/read_my_storage_capacity"))return Response.json({term:owner?"forge.owner-storage.v1":"forge.storage-capacity.v1"});
    assert.ok(path.endsWith("/set_publishing_workspace_destination_grant"));
    const args=JSON.parse(String(init?.body));
    assert.equal(args.p_destination_id,"dest");
    assert.equal(args.p_workspace_id,"workspace");
    assert.equal(args.p_expected_revision,2);
    writes++;
    return Response.json(conflict?{disposition:"revision_conflict"}:{disposition:"committed",state:args.p_state});
  });
  const handler=createYoutubeConnectionHandler({...config,supabaseUrl:"https://db.invalid",serviceRoleKey:"fixture",rpcKey:"fixture"});
  const post=(state?:string,route="publishing-destination-grant")=>handler(new Request("https://forge.invalid/"+route,
    {method:"POST",headers:{authorization:"Bearer fixture"},body:JSON.stringify({workspace_id:"workspace",destination_id:"dest",expected_revision:2,state})}));
  assert.equal((await post("active")).status,403);
  assert.equal((await post(undefined,"publishing-youtube-connect")).status,403);
  owner=true;
  assert.equal((await post()).status,400);
  assert.equal(writes,0);
  assert.equal((await post("active")).status,409);
  conflict=false;
  for(const state of ["active","revoked"]) assert.equal((await post(state)).status,200);
});
