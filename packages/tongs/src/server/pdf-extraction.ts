import { Worker } from "node:worker_threads";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { mkdtemp, writeFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { mediaRequestSignal, nativeBudget, runBoundedNative } from "./native-process.js";

export type PdfParserMode = "a" | "b" | "chain";
export type PdfEvidenceBlock = { text: string; page: number; ordinal: number };
export class PdfExtractionError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}

// Static source keeps this worker independent of bundler output paths. Request
// bytes are structured-cloned data, never executable source. Only Node builtins.
const workerSource = String.raw`
const {parentPort,workerData}=require('node:worker_threads');
const {createInflate,createInflateRaw}=require('node:zlib');
const limits={stream:4*1024*1024,total:16*1024*1024,streams:128,tokens:20000,text:120000};
let expanded=0,streamCount=0,tokenCount=0,textCount=0;
function fail(code){throw Object.assign(new Error(code),{code});}
function check(){if(Date.now()>=workerData.deadline)fail('pdf_parse_deadline');}
function token(){check();if(++tokenCount>limits.tokens)fail('pdf_token_limit');}
function decoded(raw){
 if(raw.length>limits.text*4)fail('pdf_text_limit');
 const text=raw.replace(/\\\(/g,'(').replace(/\\\)/g,')').replace(/\\n/g,'\n').replace(/\\r/g,'\n').replace(/\\t/g,'\t').replace(/\\\\/g,'\\').replace(/\\\d{3}/g,t=>String.fromCharCode(parseInt(t.slice(1),8)));
 if(text.length>limits.text)fail('pdf_text_limit');return text;
}
function hexDecoded(hex){
 if(hex.length>limits.text*4+4)fail('pdf_text_limit');
 const cleaned=hex.replace(/\s/g,'');const chars=[];
 if(/^[Ff][Ee][Ff][Ff]/.test(cleaned)){for(let i=4;i+3<cleaned.length;i+=4){const cp=parseInt(cleaned.slice(i,i+4),16);if(cp>31)chars.push(String.fromCodePoint(cp));}}
 else{for(let i=0;i+1<cleaned.length;i+=2){const cp=parseInt(cleaned.slice(i,i+2),16);if(cp>31&&cp<255)chars.push(String.fromCharCode(cp));}}
 return chars.join('');
}
function arrayStrings(content){
 const result=[];let size=0,m;
 const add=text=>{size+=text.length;if(size>limits.text)fail('pdf_text_limit');if(text)result.push(text);};
 const literal=/\((?:\\.|[^\\()])*\)/g;
 while((m=literal.exec(content))!==null){token();add(decoded(m[0].slice(1,-1)));}
 const hex=/<([0-9a-fA-F\s]*)>/g;
 while((m=hex.exec(content))!==null){token();add(hexDecoded(m[1]));}
 return result;
}
function add(lines,text){if(!text.trim())return;textCount+=text.length+1;if(textCount>limits.text)fail('pdf_text_limit');lines.push(text);}
function parserA(bytes){
 const pdf=new TextDecoder().decode(bytes);if(!pdf.includes('%PDF'))return '';
 if(/\/Filter\s*\/FlateDecode/i.test(pdf))return '';
 const lines=[];let m;const literals=/\((?:\\.|[^\\)])*\)\s*Tj/g;
 while((m=literals.exec(pdf))!==null){token();add(lines,decoded(m[0].replace(/\s*Tj$/,'').trim().slice(1,-1)).trim());}
 const arrays=/\[[^\]]*\]\s*TJ/g;
 while((m=arrays.exec(pdf))!==null){token();add(lines,arrayStrings(m[0].replace(/\s*TJ$/,'').slice(1,-1)).join('').trim());}
 return lines.join('\n');
}
function contentText(content){
 const tokens=[];let bt;const blocks=/BT([\s\S]*?)ET/g;
 while((bt=blocks.exec(content))!==null){
  token();const block=bt[1];let m;
  const append=(text,pos)=>{if(text.trim()){textCount+=text.length+1;if(textCount>limits.text)fail('pdf_text_limit');tokens.push({text,pos});}};
  const lit=/\((?:\\.|[^\\()])*\)\s*Tj\b/g;
  while((m=lit.exec(block))!==null){token();append(decoded(m[0].replace(/\s*Tj$/,'').slice(1,-1)).trim(),bt.index+m.index);}
  const arr=/\[([\s\S]*?)\]\s*TJ\b/g;
  while((m=arr.exec(block))!==null){token();append(arrayStrings(m[1]).join(''),bt.index+m.index);}
  const quote=/\((?:\\.|[^\\()])*\)\s*'/g;
  while((m=quote.exec(block))!==null){token();append('\n'+decoded(m[0].replace(/\s*'$/,'').slice(1,-1)).trim(),bt.index+m.index);}
 }
 tokens.sort((a,b)=>a.pos-b.pos);return tokens.map(t=>t.text).join(' ').replace(/[ \t]+/g,' ').trim();
}
async function inflate(data,raw,counter){
 check();return await new Promise((resolve,reject)=>{
  const decoder=(raw?createInflateRaw:createInflate)({chunkSize:16384,highWaterMark:16384});
  const chunks=[];let retained=0;
  decoder.on('data',chunk=>{
   counter.bytes+=chunk.length;expanded+=chunk.length;
   if(counter.bytes>limits.stream||expanded>limits.total){decoder.destroy(Object.assign(new Error('pdf_expansion_limit'),{code:'pdf_expansion_limit'}));return;}
   if(Date.now()>=workerData.deadline){decoder.destroy(Object.assign(new Error('pdf_parse_deadline'),{code:'pdf_parse_deadline'}));return;}
   retained+=chunk.length;chunks.push(chunk);
  });
  decoder.once('error',reject);decoder.once('end',()=>resolve(Buffer.concat(chunks,retained)));
  decoder.end(data);
 });
}
async function parserB(bytes){
 const buf=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(buf.indexOf('%PDF')<0)return '';
 let pos=0;const lines=[];
 while(pos<buf.length){
  check();const start=buf.indexOf('stream',pos);if(start<0)break;
  if(++streamCount>limits.streams)fail('pdf_stream_limit');
  let first=start+6;if(buf[first]===13){first++;if(buf[first]===10)first++;}else if(buf[first]===10)first++;else{pos=start+1;continue;}
  const end=buf.indexOf('endstream',first);if(end<0)break;
  const dictionary=buf.subarray(Math.max(0,start-2000),start).toString('latin1');pos=end+9;
  if(!dictionary.includes('FlateDecode'))continue;
  let last=end;if(buf[last-1]===10)last--;if(buf[last-1]===13)last--;
  const data=buf.subarray(first,last);if(!data.length)continue;
  let output;const counter={bytes:0};
  try{output=await inflate(data,false,counter);}catch(error){
   if(String(error.code).startsWith('pdf_'))throw error;
   check();try{output=await inflate(data,true,counter);}catch(rawError){if(String(rawError.code).startsWith('pdf_'))throw rawError;continue;}
  }
  const extracted=contentText(new TextDecoder('latin1').decode(output));if(extracted.trim())lines.push(extracted);
 }
 return lines.join('\n');
}
function validateEvidenceStreams(bytes){
 const raw=Buffer.from(bytes).toString('latin1');
 const pattern=/\bstream(?:\r\n|\r|\n)/g;let match,previousEnd=0,count=0;
 while((match=pattern.exec(raw))!==null){
  check();if(++count>limits.streams)fail('pdf_stream_limit');
  const before=raw.slice(previousEnd,match.index),objects=[...before.matchAll(/\b\d+\s+\d+\s+obj\b/g)],header=objects.at(-1);
  if(!header)fail('pdf_stream_dictionary_unsupported');
  const dictionary=before.slice(header.index+header[0].length).trim();
  // This bounded preflight supports ordinary direct stream dictionaries. Other
  // legal PDF encodings are explicitly unsupported, never passed unaccounted to
  // pdfjs (escaped keys, indirect lengths/filters, chained decoding or external data).
  if(dictionary.length>1800||!dictionary.startsWith('<<')||!dictionary.endsWith('>>')
   || /#[0-9a-f]{2}|\x00|\/(?:F(?:Filter|DecodeParms)?|DecodeParms|DP)\b/i.test(dictionary))fail('pdf_stream_dictionary_unsupported');
  const lengthKeys=[...dictionary.matchAll(/\/Length\b/g)];
  if(lengthKeys.length!==1)fail('pdf_stream_length_unsupported');
  const length=/\/Length\s+(\d+)(?=\s|>|\/)/.exec(dictionary);
  if(!length||/^\s+\d+\s+R\b/.test(dictionary.slice(length.index+length[0].length)))fail('pdf_stream_length_unsupported');
  const filters=[...dictionary.matchAll(/\/Filter\b/g)];
  if(filters.length>1)fail('pdf_filter_unsupported');
  if(filters.length){
   const rest=dictionary.slice(filters[0].index+7),filter=/^\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/.exec(rest);
   if(!filter||!/^\s*(?:\/(?:FlateDecode|DCTDecode|JPXDecode)|\[\s*\/(?:FlateDecode|DCTDecode|JPXDecode)\s*\])\s*$/.test(filter[0]))fail('pdf_filter_unsupported');
  }
  const first=pattern.lastIndex,last=first+Number(length[1]);
  if(!Number.isSafeInteger(last)||last>raw.length)fail('pdf_stream_length_unsupported');
  const ending=/^(?:\r\n|\r|\n)?endstream\b/.exec(raw.slice(last,last+32));
  if(!ending||raw.indexOf('endstream',first)!==last+ending[0].indexOf('endstream'))fail('pdf_stream_length_unsupported');
  previousEnd=last+ending[0].length;pattern.lastIndex=previousEnd;
 }
}
(async()=>{
 try{
  if(workerData.mode==='pages'){
   // Bound expanded Flate data before loading the general PDF parser. Unsupported
   // text compression fails closed rather than escaping this expansion budget.
   const raw=Buffer.from(workerData.bytes).toString('latin1');
   if((raw.match(/\b\d+\s+\d+\s+obj\b/g)||[]).length>20000)fail('pdf_object_limit');
   validateEvidenceStreams(workerData.bytes);
   await parserB(workerData.bytes);check();
   globalThis.DOMMatrix=class {constructor(v){this.a=v?.[0]??1;this.b=v?.[1]??0;this.c=v?.[2]??0;this.d=v?.[3]??1;this.e=v?.[4]??0;this.f=v?.[5]??0;}};
   const {getDocument}=await import(workerData.pdfjsUrl);
   const task=getDocument({data:workerData.bytes,useSystemFonts:false,isEvalSupported:false,disableFontFace:true,maxImageSize:0});
   let document;const blocks=[];
   try{
    document=await task.promise;check();if(document.numPages>200)fail('pdf_page_limit');
    let items=0,chars=0;
    for(let pageNumber=1;pageNumber<=document.numPages;pageNumber++){
     check();const page=await document.getPage(pageNumber),content=await page.getTextContent(),rows=new Map();
     for(const item of content.items){
      check();if(++items>20000)fail('pdf_item_limit');if(typeof item.str!=='string'||!item.str.trim())continue;
      chars+=item.str.length;if(chars>120000)fail('pdf_text_limit');
      const y=Math.round(item.transform[5]*2)/2,row=rows.get(y)||[];row.push({x:item.transform[4],text:item.str.trim()});rows.set(y,row);
     }
     const lines=[...rows.entries()].sort((a,b)=>b[0]-a[0]).map(([,values])=>values.sort((a,b)=>a.x-b.x).map(x=>x.text).join(' ').replace(/\s+/g,' ').trim()).filter(Boolean);
     lines.forEach((text,index)=>blocks.push({text,page:pageNumber,ordinal:index+1}));page.cleanup();
    }
    check();
   }finally{if(document)await document.destroy();else await task.destroy();}
   check();parentPort.postMessage({ok:true,blocks});
   return;
  }
  check();let text='';if(workerData.mode!=='b')text=parserA(workerData.bytes);
  if(workerData.mode!=='a'&&!text.trim())text=await parserB(workerData.bytes);
  check();if(workerData.mode==='chain'&&!text.trim())fail('pdf_no_text');
  parentPort.postMessage({ok:true,text});
 }catch(error){parentPort.postMessage({ok:false,code:String(error.code||'pdf_parse_failed')});}
})();
`;

let activeWorkers = 0;
function validEvidenceBlocks(value: unknown): value is PdfEvidenceBlock[] {
  return Array.isArray(value) && value.length <= 20000
    && value.every(b => b !== null && typeof b === 'object' && typeof b.text === 'string'
      && Number.isInteger(b.page) && b.page > 0 && b.page <= 200
      && Number.isInteger(b.ordinal) && b.ordinal > 0 && b.ordinal <= 20000)
    && value.reduce((n,b) => n+b.text.length,0) <= 120000;
}
async function removeOwnedPdfDirectory(directory: string): Promise<void> {
  const owned = await realpath(directory), root = await realpath(tmpdir());
  if (path.dirname(owned) !== root || !path.basename(owned).startsWith('forge-pdf-page-')) throw new Error('pdf_temp_cleanup_scope');
  await rm(owned, { recursive: true, force: true });
}

/** pdfjs loads native canvas bindings even for text. A forcibly terminated
 * Node worker can crash the Windows host; isolate that parser in a bounded
 * process. The native-free text parsers retain their existing worker limits. */
async function runPdfPageProcess(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfEvidenceBlock[]> {
  const deadline = Date.now() + 5000;
  const budget = nativeBudget(signal, 5000);
  const directory = await mkdtemp(path.join(tmpdir(), 'forge-pdf-page-'));
  try {
    const inputPath = path.join(directory, 'input.pdf');
    await writeFile(inputPath, bytes, { mode: 0o600, signal: budget.signal });
    const bootstrap = String.raw`
const fs=require('node:fs');
const diagnostics=[];let diagnosticBytes=0;
for(const method of ['log','warn','error'])console[method]=(...values)=>{
 const text=values.map(String).join(' ');diagnosticBytes+=Buffer.byteLength(text)+1;
 if(diagnosticBytes>8192)throw Object.assign(new Error('pdf_diagnostic_limit'),{code:'pdf_diagnostic_limit'});
 diagnostics.push(text);
};
const workerData={bytes:new Uint8Array(fs.readFileSync(process.argv[1])),pdfjsUrl:process.argv[2],deadline:Number(process.argv[3]),mode:'pages'};
const parentPort={postMessage:message=>process.stdout.write(JSON.stringify({...message,diagnostics}))};
`;
    const source = workerSource.replace("const {parentPort,workerData}=require('node:worker_threads');", bootstrap);
    const output = await runBoundedNative(process.execPath, [
      '--max-old-space-size=128', '--max-semi-space-size=4', '--stack-size=4096', '-e', source,
      inputPath, pathToFileURL(createRequire(import.meta.url).resolve('pdfjs-dist/legacy/build/pdf.mjs')).href, String(deadline),
    ], budget, { stdoutBytes: 2 * 1024 * 1024, stderrBytes: 64 * 1024 });
    const message: unknown = JSON.parse(output);
    if (!message || typeof message !== 'object') throw new PdfExtractionError('pdf_worker_failed');
    if ('diagnostics' in message && Array.isArray(message.diagnostics)) {
      for (const diagnostic of message.diagnostics) if (typeof diagnostic === 'string') console.warn(diagnostic);
    }
    if ('ok' in message && message.ok === true && 'blocks' in message && validEvidenceBlocks(message.blocks)) return message.blocks;
    throw new PdfExtractionError('code' in message && typeof message.code === 'string' ? message.code : 'pdf_parse_failed');
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    if (budget.signal.aborted) throw new PdfExtractionError(signal?.aborted ? 'pdf_parse_aborted' : 'pdf_parse_deadline');
    const code = error instanceof Error ? error.message : '';
    throw new PdfExtractionError(code === 'native_inspection_aborted' ? 'pdf_parse_aborted'
      : code === 'native_inspection_deadline' ? 'pdf_parse_deadline'
      : code === 'native_inspection_capacity_unavailable' ? 'pdf_capacity_unavailable' : 'pdf_worker_failed');
  } finally {
    await removeOwnedPdfDirectory(directory);
  }
}
/** One deadline covers startup, both parsers, decoding attempts and result delivery. */
async function runPdfWorker(
  bytes: Uint8Array,
  mode: PdfParserMode | 'pages',
  signal = mediaRequestSignal.getStore(),
): Promise<string | PdfEvidenceBlock[]> {
  if (bytes.byteLength > 10 * 1024 * 1024) throw new PdfExtractionError("pdf_input_limit");
  if (signal?.aborted) throw new PdfExtractionError("pdf_parse_aborted");
  if (activeWorkers >= 2) throw new PdfExtractionError("pdf_capacity_unavailable");
  activeWorkers++;
  try {
    if (mode === 'pages') return await runPdfPageProcess(bytes, signal);
    return await new Promise<string | PdfEvidenceBlock[]>((resolve, reject) => {
      const deadline = Date.now() + 5000;
      // Copy only the bounded view, never an arbitrarily large backing buffer.
      const input = new Uint8Array(bytes);
      const worker = new Worker(workerSource, {
        eval: true,
        execArgv: [],
        workerData: { bytes: input, mode, deadline },
        transferList: [input.buffer],
        resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
      });
      let result: string | PdfEvidenceBlock[] | undefined;
      let failure: Error | undefined;
      const stop = (code: string) => {
        failure ??= new PdfExtractionError(code);
        void worker.terminate().catch(() => { /* exit/error remains authoritative */ });
      };
      const abort = () => stop("pdf_parse_aborted");
      const timer = setTimeout(() => stop("pdf_parse_deadline"), Math.max(0, deadline - Date.now()));
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      worker.once("message", (message: { ok?: boolean; text?: unknown; blocks?: PdfEvidenceBlock[]; code?: string }) => {
        if (message.ok === true && typeof message.text === "string" && message.text.length <= 120000) result = message.text;
        else failure ??= new PdfExtractionError(message.code ?? "pdf_parse_failed");
        // Do not release admission until worker exit, including successful work.
        void worker.terminate().catch(() => {});
      });
      worker.once("error", () => { failure ??= new PdfExtractionError("pdf_worker_failed"); });
      worker.once("exit", () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        if (failure) reject(failure);
        else if (result !== undefined) resolve(result);
        else reject(new PdfExtractionError("pdf_worker_failed"));
      });
    });
  } finally { activeWorkers--; }
}

export async function extractPdfText(bytes: Uint8Array, mode: PdfParserMode = 'chain', signal = mediaRequestSignal.getStore()): Promise<string> {
  return await runPdfWorker(bytes, mode, signal) as string;
}
export async function extractPdfEvidenceBlocks(bytes: Uint8Array, signal = mediaRequestSignal.getStore()): Promise<PdfEvidenceBlock[]> {
  return await runPdfWorker(bytes, 'pages', signal) as PdfEvidenceBlock[];
}
