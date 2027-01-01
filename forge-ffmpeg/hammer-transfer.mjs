import {pipeline} from "node:stream/promises";
import {Readable} from "node:stream";
import {createHash} from "node:crypto";
import {processLinearMedia} from "./hammer-file.mjs";

const hash = s => createHash("sha256").update(s).digest("hex");
const check = (ok,statusCode=400) => { if(!ok) throw Object.assign(Error("Media transfer unavailable"),{statusCode}); };
const hex = s => typeof s==="string" && /^[a-f0-9]{64}$/.test(s);
const uuid = s => typeof s==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s);
const positive = n => Number.isSafeInteger(n) && n>0;
const expiry = 90_000;
const chunk = 2*1024**2;

export function storageSource(origin,episode,source,request=fetch) {
  check(uuid(episode) && hex(source?.sha256) && positive(source.bytes));
  const prefix="/storage/v1/object/sign/forge-workpieces/workpieces/"+episode+"/";
  check(typeof source.url==="string" && typeof source.path==="string" &&
    source.path.split("/").every(s=>/^[\w.:-]+$/.test(s) && s!==".." && s!=="."));
  const url=new URL(source.url);
  const cloud=process.env.FORGE_MEDIA_ENDPOINT;
  const privateLink=cloud===url.origin+"/transfer" && url.pathname==="/transfer" &&
    /^[A-Za-z0-9_-]{80,8192}$/.test(url.searchParams.get("access")??"");
  check(url.protocol==="https:" && !url.username && !url.password && !url.hash && [...url.searchParams].length===1 &&
    (privateLink || (url.origin===origin && decodeURIComponent(url.pathname)===prefix+source.path && url.searchParams.get("token"))));
  return {sha256:source.sha256,bytes:source.bytes,open:async signal=>{
    const response=await request(url,{signal,redirect:"error",credentials:"omit",headers:{"accept-encoding":"identity"}});
    const binding=hash(JSON.stringify(["workpieces/"+episode+"/"+source.path,source.sha256,source.bytes]));
    if(privateLink && response.headers.get("x-forge-authority")!==binding || response.status!==200 || !response.body || response.headers.has("content-range") ||
       (response.headers.get("content-encoding")||"identity")!=="identity" ||
       response.headers.has("content-length") && Number(response.headers.get("content-length"))!==source.bytes) {
      await response.body?.cancel();
      throw Error("Source transfer incomplete");
    }
    return Readable.fromWeb(response.body);
  }};
}

// One process-local lease. Tongs retains durable jobs, asset identity and all
// registration rights. A lost worker cannot resume or acknowledge a master.
export function transferLane({origin,scratchBytes,maxOutput,maxDuration,deadlineMs=1800000,request,renderAudio,render=processLinearMedia}) {
  let current;
  const recent=new Map();
  const busy=()=>Boolean(current && !current.done);
  function renew(job) {
    clearTimeout(job.timer);
    job.timer=setTimeout(()=>{
      if(current!==job)return;
      job.controller.abort();
      if(job.done)current=undefined;
    },expiry);
    job.timer.unref();
  }
  function begin(data,caller) {
    const {operation,workspace,episode,revision,source,edit}=data;
    check(origin && positive(scratchBytes) && positive(deadlineMs),503);
    check(uuid(workspace)&&uuid(revision)&&uuid(episode)&&positive(source?.bytes)&&source.bytes<scratchBytes);
    const studio=edit?.kind==="studio-v1";
    check(studio ? caller==="netlify" && renderAudio && edit.profile==="wave" :
      edit?.kind==="linear-v1" && (edit.profile==="proxy" || caller==="worker"),403);
    check(/^recordings\//.test(source.path) && (studio || edit.profile==="proxy" ? edit.frames===undefined : positive(edit.frames) && edit.frames*1000/30<=maxDuration));
    if(edit.profile==="proxy")check(edit.startFrame===0 && edit.fadeFrames===0);
    const input=storageSource(origin,episode,source,request);
    const identity=studio ? [edit.metadata,edit.references.map(({path,bytes,sha256})=>[path,bytes,sha256])] : edit;
    const fingerprint=hash(JSON.stringify([caller,workspace,episode,revision,source.path,source.sha256,source.bytes,identity]));
    if(current?.operation===operation){
      check(current.fingerprint===fingerprint,409);
      return current;
    }
    for(const [id,time] of recent)if(time<Date.now())recent.delete(id);
    check(!recent.has(operation),409);
    check(!busy(),429);
    clearTimeout(current?.timer);
    const job=current={operation,fingerprint,caller,controller:new AbortController(),stage:"accepted",n:0,total:1};
    renew(job);
    const deadline=setTimeout(()=>job.controller.abort(),deadlineMs);
    deadline.unref();
    const signal=job.controller.signal;
    void (studio?renderAudio:render)({source:input,edit,operation,scratchBytes,maxDuration,signal,
      report:(stage,n,total)=>{Object.assign(job,{stage,n,total});},
      deliver:async(receipt,open)=>{
        check(receipt.bytes<=maxOutput,413);
        signal.throwIfAborted();
        job.stage="ready";
        await new Promise((resolve,reject)=>{
          const abort=()=>reject(Error("Expired"));
          signal.addEventListener("abort",abort,{once:true});
          job.result={receipt,open,ack:()=>{
            signal.removeEventListener("abort",abort);
            job.result=null;
            resolve();
          }};
        });
      }
    }).then(()=>{job.stage="complete";},error=>{job.stage=signal.aborted?"cancelled":error?.statusCode===413?"capacity":"failed";}).finally(()=>{
      clearTimeout(deadline);
      job.done=true;
      job.result=null;
      recent.set(operation,Date.now()+expiry);
      renew(job);
    });
    return job;
  }
  async function execute(data,caller,res) {
    check(["worker","netlify"].includes(caller),403);
    check(hex(data?.operation));
    const job=data.action==="start"?begin(data,caller):current;
    check(job && job.caller===caller && job.operation===data.operation,404);
    const result=job.result;
    if(data.action==="cancel")job.controller.abort();
    else if(data.action==="read" || data.action==="wave" || data.action==="ack") {
      check(result && result.receipt.sha256===data.sha256 && !result.reading && !job.controller.signal.aborted,409);
      if(data.action==="ack") result.ack();
      else {
        const {bytes,sha256}=result.receipt;
        const start=data.offset;
        check(Number.isSafeInteger(start) && start>=0 && start<bytes);
        const wave=data.action==="wave";
        if(wave)check(caller==="netlify" && result.receipt.kind==="wave",403);
        // Stream adjacent bounded reads with backpressure in one authenticated
        // response. A stalled consumer still loses the inactivity lease.
        if(data.length!==undefined)check(wave && positive(data.length) && data.length<=8*chunk && data.length<=bytes-start);
        const end=wave?(data.length===undefined?bytes-1:start+data.length-1):Math.min(bytes,start+chunk)-1;
        renew(job);
        result.reading=true;
        try {
          res.writeHead(206,{"cache-control":"no-store","content-type":"application/octet-stream",
            "x-forge-sha256":sha256,"content-length":end-start+1,"content-range":"bytes "+start+"-"+end+"/"+bytes});
          async function* ranges(){
            for(let pos=start;pos<=end;pos+=chunk){
              job.controller.signal.throwIfAborted();
              yield* result.open({start:pos,end:Math.min(end,pos+chunk-1)});
              if(!job.controller.signal.aborted)renew(job);
            }
          }
          await pipeline(wave?ranges():result.open({start,end}),res,{signal:job.controller.signal});
          return;
        } finally { result.reading=false; }
      }
    } else check(["status","start"].includes(data.action));
    if(!job.done && !job.controller.signal.aborted)renew(job);
    return {version:"hammer-transfer-v1",operation:job.operation,stage:job.stage,
      progress:[job.n,job.total],receipt:job.result?.receipt??null};
  }
  return {busy,execute};
}
