import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/workspaces/createWorkspace.ts", import.meta.url), "utf8");
function fixture(result: {data: unknown; error: unknown}) {
  const calls: unknown[] = [];
  const exports: Record<string, (...args: unknown[]) => Promise<string>> = {};
  runInNewContext(ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText, {
    exports, require: () => ({supabase: {schema: (schema: string) => {
      assert.equal(schema, "tongs");
      return {rpc: (name: string, args: unknown) => {
        calls.push(JSON.parse(JSON.stringify({name,args})));
        return {single: async () => result};
      }, from: () => assert.fail("Direct INSERT must never be attempted")};
    }}}),
  });
  return {create: exports.createWorkspace, calls};
}
test("personal creation retains the existing canonical RPC signature", async () => {
  const {create,calls} = fixture({data:{id:"workspace"},error:null});
  assert.equal(await create("Workspace"),"workspace");
  assert.deepEqual(calls,[{name:"create_workspace_with_owner",args:{_name:"Workspace"}}]);
});
test("organization creation uses the same RPC with only name and organization target", async () => {
  const {create,calls} = fixture({data:{id:"org-workspace"},error:null});
  assert.equal(await create("Team workspace","organization"),"org-workspace");
  assert.deepEqual(calls,[{name:"create_workspace_with_owner",args:{_name:"Team workspace",_org_id:"organization"}}]);
});
for (const error of [{code:"42501",message:"Organization administration required"},{code:"PGRST202",message:"Missing migration"},{message:"Transport failed"}]) {
  test(`creation fails closed without fallback: ${error.code ?? error.message}`,async () => {
    const {create,calls}=fixture({data:null,error});
    await assert.rejects(create("Workspace"),value=>value===error);
    assert.equal(calls.length,1);
  });
}
for (const data of [null,{}, {id:""}, {id:"  "}, {id:1}]) {
  test(`invalid RPC result fails closed: ${JSON.stringify(data)}`,async () => {
    const {create,calls}=fixture({data,error:null});
    await assert.rejects(create("Workspace"),/did not return a workspace/);
    assert.equal(calls.length,1);
  });
}
test("AppShell handles creation errors and has no alternate insertion path",async () => {
  const shell=await readFile(new URL("../src/routes/AppShell.tsx",import.meta.url),"utf8");
  const handler=shell.slice(shell.indexOf("  async function onCreateWorkspace()"),shell.indexOf("  const initials ="));
  assert.match(handler,/await createWorkspace\("Workspace"\)/);
  assert.match(handler,/catch \(err: unknown\)/);
  assert.match(handler,/setCreateError/);
  assert.doesNotMatch(handler,/\.insert\(|get_or_create_my_personal_org_id|created_by|falling back/);
});
