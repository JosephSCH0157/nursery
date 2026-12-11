import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {runInNewContext} from "node:vm";
import {deflateSync} from "node:zlib";
import {unzlibSync,inflateSync} from "fflate";
import ts from "typescript";
const source=execFileSync("git",["show","991cde4b051c8f81fb9cdf9160f4be0553c9e38a:packages/tongs/src/workpiece-commit-api.ts"],{encoding:"utf8",windowsHide:true,maxBuffer:5*1024*1024});
const section=source.slice(source.indexOf("function decodePdfLiteralString"),source.indexOf("export class TongsCommitService"));
const exports:any={};runInNewContext(ts.transpileModule(section,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Buffer,TextDecoder,textDecoder:new TextDecoder(),fflateUnzlibSync:unzlibSync,fflateInflateRawSync:inflateSync,HttpError:Error});
function pdf(content:string){return Buffer.concat([Buffer.from("%PDF-1.5\n<< /Filter /FlateDecode >>\nstream\n"),deflateSync(Buffer.from(content)),Buffer.from("\nendstream")]);}
test("baseline expands beyond proposed per-stream allowance before final slice",()=>{const content=" ".repeat(8*1024*1024)+"BT (expansion accepted) Tj ET";const bytes=pdf(content);assert.ok(bytes.length<10000);assert.equal(exports.extractPdfTextParserB(bytes),"expansion accepted");});
test("baseline ordinary compressed document control",()=>{assert.equal(exports.extractPdfTextParserB(pdf("BT (Florida Oranges) Tj ET")),"Florida Oranges");});
