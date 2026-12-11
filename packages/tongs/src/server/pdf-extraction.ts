import { Worker } from "node:worker_threads";
import { mediaRequestSignal } from "./native-process.js";

export type PdfParserMode = "a" | "b" | "chain";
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
  let first=start+6;if(buf[first]===13)first++;if(buf[first]===10)first++;else{pos=start+1;continue;}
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
(async()=>{
 try{
  check();let text='';if(workerData.mode!=='b')text=parserA(workerData.bytes);
  if(workerData.mode!=='a'&&!text.trim())text=await parserB(workerData.bytes);
  check();if(workerData.mode==='chain'&&!text.trim())fail('pdf_no_text');
  parentPort.postMessage({ok:true,text});
 }catch(error){parentPort.postMessage({ok:false,code:String(error.code||'pdf_parse_failed')});}
})();
`;

let activeWorkers = 0;
/** One deadline covers startup, both parsers, decoding attempts and result delivery. */
export async function extractPdfText(
  bytes: Uint8Array,
  mode: PdfParserMode = "chain",
  signal = mediaRequestSignal.getStore(),
): Promise<string> {
  if (bytes.byteLength > 10 * 1024 * 1024) throw new PdfExtractionError("pdf_input_limit");
  if (signal?.aborted) throw new PdfExtractionError("pdf_parse_aborted");
  if (activeWorkers >= 2) throw new PdfExtractionError("pdf_capacity_unavailable");
  activeWorkers++;
  try {
    return await new Promise<string>((resolve, reject) => {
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
      let result: string | undefined;
      let failure: Error | undefined;
      const stop = (code: string) => {
        failure ??= new PdfExtractionError(code);
        void worker.terminate().catch(() => { /* exit/error remains authoritative */ });
      };
      const abort = () => stop("pdf_parse_aborted");
      const timer = setTimeout(() => stop("pdf_parse_deadline"), Math.max(0, deadline - Date.now()));
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      worker.once("message", (message: { ok?: boolean; text?: unknown; code?: string }) => {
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
