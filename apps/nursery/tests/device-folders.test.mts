import { test } from "node:test";
import assert from "node:assert/strict";
import { authorizedScope, folderPrefix, registryKey, resolveFolder, selectedFolder, type FolderScope } from "../../../packages/shared/device-folders";

test("folder lookup checks account, workspace, role and device across reload and concurrent access", async () => {
  const records = new Map<string,string>();
  const vault = new Map<string, unknown>();
  const roles = ["barstock", "scripts", "recordings", "exports"];
  let current = "personal", user = "creator", revoked = false, opens = 0;
  let interrupt: (()=>void) | undefined;
  const client = {
    auth: { getUser: async () => ({ data: { user: {id:user} }, error:null }) },
    schema: () => ({ rpc: async () => ({data:revoked ? [] : [{workspace_id:current}],error:null}) }),
  };
  const install = () => {
    Object.defineProperty(globalThis, "location", {configurable:true, value:{search:""}});
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:(key:string) => key==="forge_workspace_id_v1"?current:records.get(key) ?? null}});
    Object.defineProperty(globalThis,"indexedDB",{configurable:true,value:{open:()=>{
      ++opens;
      const read = (value:unknown) => {
        const request = {result:value,onsuccess:()=>{}};
        queueMicrotask(()=>request.onsuccess());
        return request;
      };
      return read({transaction:()=>({objectStore:()=>({get:(key:string)=>{
        interrupt?.();
        return read(vault.get(key));
      }})})});
    }}});
  };
  install();
  records.set("forge_folder_device_v1","desktop");
  records.set("forge_mount_registry_v2","untouched");
  function seed(workspaceId:string) {
    const scope:FolderScope = {workspaceId,userId:"creator",device:"desktop"};
    const mounts = roles.map(role=>{
      const key = folderPrefix(scope,role,"mirror")+"chosen";
      vault.set(key,{key,handle:{name:workspaceId+"-"+role}});
      return {role,target:"tongs_cloud",mirror:{enabled:true,vaultKey:key}};
    });
    records.set(registryKey(scope),JSON.stringify({workspaceId,mounts}));
    return scope;
  }
  const personal = seed("personal");
  seed("studioA");
  seed("studioB");
  for (const workspace of ["personal","studioA","personal","studioA","studioB"]) {
    current = workspace;
    install();
    const scope = await authorizedScope(current, client);
    for (const role of roles) {
      const key = selectedFolder(scope,role)!.key;
      assert.equal((await resolveFolder(scope,role,key,client))?.name,current+"-"+role);
      const before = opens;
      await assert.rejects(resolveFolder(scope, role === "scripts" ? "recordings" : "scripts", key,client));
      if (workspace !== "personal") await assert.rejects(resolveFolder(personal,role,key,client));
      assert.equal(opens,before);
    }
  }
  current="personal";
  const key=selectedFolder(personal,"scripts")!.key;
  interrupt=()=>{current="studioA";};
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  interrupt=undefined;
  current="personal";
  const before=opens;
  user="someone_else";
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  user="creator";
  revoked=true;
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  revoked=false;
  records.set("forge_folder_device_v1","laptop");
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  records.set("forge_folder_device_v1","desktop");
  records.set("barstock_workspace_id","studioB");
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  records.delete("barstock_workspace_id");
  assert.equal(opens,before);
  vault.delete(key);
  assert.equal(await resolveFolder(personal,"scripts",key,client),null);
  Object.defineProperty(globalThis,"indexedDB",{configurable:true,value:undefined});
  await assert.rejects(resolveFolder(personal,"scripts",key,client));
  assert.equal(records.get("forge_mount_registry_v2"),"untouched");
});
