import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import { isIP } from "node:net";
import ts from "typescript";
const source=execFileSync("git",["show","e041bf09405161451b7705f0722f755db271f845:packages/tongs/src/broll-acquisition.ts"],{encoding:"utf8",windowsHide:true});
function original(lookup:(host:string)=>Promise<Array<{address:string;family:number}>>) {
 const exports:Record<string,Function>={};
 runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{
  exports,require:(name:string)=>name==="node:dns/promises"?{lookup}:name==="node:net"?{isIP}:{},URL,AbortSignal,Uint8Array,
 });return exports;
}
test("baseline DNS preflight permits a different connection-time address (inert transport)",async()=>{
 let resolutions=0;let connected="";
 const lookup=async()=>[{address:++resolutions===1?"93.184.216.34":"127.0.0.1",family:4}];
 const api=original(lookup);
 const fetched=await api.fetchExternalMediaBytes("https://media.invalid/clip.mp4",async()=>{
  connected=(await lookup())[0].address;return new Response(new Uint8Array([1,2,3]));
 });
 assert.equal(resolutions,2);assert.equal(connected,"127.0.0.1");assert.equal(fetched.bytes.length,3);
});
test("baseline legitimate public download control",async()=>{
 const api=original(async()=>[{address:"93.184.216.34",family:4}]);
 const fetched=await api.fetchExternalMediaBytes("https://media.invalid/clip.mp4",async()=>new Response(new Uint8Array([1,2,3])));
 assert.equal(fetched.finalUrl,"https://media.invalid/clip.mp4");assert.equal(fetched.bytes.length,3);
});
