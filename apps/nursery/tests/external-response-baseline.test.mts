import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {runInNewContext} from "node:vm";
import ts from "typescript";
const source=execFileSync("git",["show","e186a7b7e386a2beb8d57737d2c228bc9c3fd673:packages/tongs/src/reference-source-ingestion.ts"],{encoding:"utf8",windowsHide:true});
function baseline(){const exports:Record<string,Function>={};runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:()=>({validateExternalMediaUrl:(value:string)=>new URL(value)}),URL,Headers,Response,Uint8Array,AbortSignal,TextDecoder,TextEncoder,crypto});return exports;}
test("baseline reads an entire oversized body before rejecting",async()=>{let read=0;let cancelled=false;const body=new ReadableStream({pull(controller){if(read===6*1024*1024){controller.close();return;}read+=64*1024;controller.enqueue(new Uint8Array(64*1024));},cancel(){cancelled=true;}});await assert.rejects(baseline().ingestReferenceSourceUrl("https://source.invalid/",async()=>new Response(body,{headers:{"content-type":"text/html"}})),/too_large/);assert.equal(read,6*1024*1024);assert.equal(cancelled,false);});
test("baseline valid HTML control",async()=>{const result=await baseline().ingestReferenceSourceUrl("https://source.invalid/",async()=>new Response("<title>Florida oranges</title>",{headers:{"content-type":"text/html"}}));assert.equal(result.title,"Florida oranges");});
