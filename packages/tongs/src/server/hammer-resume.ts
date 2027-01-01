import { createHash, randomUUID } from "node:crypto";

export const partSize=6*1024*1024;
type Identity={id:string;actor:string;workspace:string;episode:string;key:string;bytes:number;mime:string;hash:string;fingerprint:string};
type Part={position:number;digest:string;stream:ReadableStream<Uint8Array>};
type Ledger=(args:Record<string,unknown>)=>Promise<{handle:string|null;offset:number}>;
type Transport=(url:URL,init:RequestInit)=>Promise<Response>;
export function transferClient(origin:string,credential:string) {
  const root=new URL(origin);
  if(root.protocol!=="https:" || root.origin!==origin.replace(/\/$/,"") || !credential)
    throw Error("Invalid transfer service.");
  const url=new URL("/storage/v1/upload/resumable",root);
  const send:Transport=(target,init)=>{
    if(target.origin!==root.origin || !target.pathname.startsWith(url.pathname))throw Error("Wrong transfer authority.");
    const headers=new Headers(init.headers);
    headers.set("authorization","Bearer "+credential);
    headers.set("apikey",credential);
    return fetch(target,{...init,headers,redirect:"error",credentials:"omit"});
  };
  return {url,send};
}

async function readPart(stream:Part["stream"],length:number,signal:AbortSignal){
  const reader=stream.getReader(), bytes=Buffer.alloc(length);
  const abort=()=>void reader.cancel().catch(()=>undefined);
  signal.addEventListener("abort",abort,{once:true});
  try{
    let cursor=0;
    while(true){
      signal.throwIfAborted();
      const part=await reader.read();
      if(part.done)break;
      if(part.value.length>length-cursor)throw Error("Excess upload data.");
      bytes.set(part.value,cursor);
      cursor+=part.value.length;
    }
    if(cursor!==length)throw Error("Short upload.");
    signal.throwIfAborted();
    return bytes;
  }finally{
    signal.removeEventListener("abort",abort);
    await reader.cancel().catch(()=>undefined);
  }
}

// Supabase TUS location is private. Browser input controls neither the
// destination nor the resume offset. Never follow a returned redirect.
export async function uploadImportPart(service:{url:URL;send:Transport},identity:Identity,part:Part,ledger:Ledger,
  verify:()=>Promise<boolean>,signal:AbortSignal){
  const {url,send}=service;
  const {id,actor,workspace,key,bytes,mime,fingerprint,episode}=identity;
  if(!key.startsWith("workpieces/"+episode+"/recordings/imports/")||!key.endsWith("/"+identity.hash+"."+key.split(".").at(-1))
    || !Number.isSafeInteger(bytes)||bytes<=0||!Number.isSafeInteger(part.position)||part.position< -1||part.position>=bytes)
    throw Error("Wrong upload identity.");
  const probe=part.position===-1;
  const data=await readPart(part.stream,probe?0:Math.min(bytes-part.position,partSize),signal);
  if(!probe&&createHash("sha256").update(data).digest("hex")!==part.digest)throw Error("Wrong chunk digest.");
  const lease=randomUUID();
  let offset=0,handle:string|null=null;
  const transition=(action:string)=>ledger({p_id:id,p_actor:actor,p_fingerprint:fingerprint,p_lease:lease,
    p_action:action,p_position:offset,p_handle:handle});
  const state=await transition("claim");
  offset=state.offset;handle=state.handle;
  const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=bytes;
  if(!valid(offset))throw Error("Invalid transfer state.");
  const headers={"tus-resumable":"1.0.0"};
  const request=async(target:URL,method:string,extra:Record<string,string>={},body?:Uint8Array<ArrayBuffer>)=>{
    signal.throwIfAborted();
    const result=await send(target,{method,headers:{...headers,...extra},body,signal,redirect:"error",credentials:"omit"});
    await result.body?.cancel();
    return result;
  };
  let closed=false;
  try{
    if(!handle){
      if(!probe || offset!==0)throw Error("Begin transfer first.");
      const metadata={bucketName:"forge-workpieces",objectName:key,contentType:mime,
        metadata:JSON.stringify({forge_user_authority:{actor_user_id:actor,workspace_id:workspace}})};
      const create=await request(url,"POST",{"upload-length":String(bytes),"x-upsert":"false",
        "upload-metadata":Object.entries(metadata).map(([k,v])=>k+" "+Buffer.from(v).toString("base64")).join(",")});
      const location=create.headers.get("location");
      if(create.status!==201||!location)throw Error("Creation refused.");
      const endpoint=new URL(location,url);
      if(endpoint.origin!==url.origin||endpoint.search||endpoint.hash||endpoint.username||endpoint.password||
         !endpoint.pathname.startsWith(url.pathname+"/"))throw Error("Untrusted transfer location.");
      const suffix=endpoint.pathname.slice(url.pathname.length+1);
      if(!/^[\w=-]{1,4096}$/.test(suffix))throw Error("Invalid transfer identifier.");
      handle=suffix;
      await transition("bind");
    }
    if(!/^[\w=-]{1,4096}$/.test(handle))throw Error("Invalid transfer.");
    const target=new URL(url.href+"/"+handle);
    const head=await request(target,"HEAD");
    if(head.status===404 || head.status===410){
      // A final PATCH can succeed even when its acknowledgment was lost.
      if(!await verify())throw Error("Upload outcome unknown.");
      offset=bytes;
    }else{
      const raw=head.headers.get("upload-offset")??"";
      const actual=Number(raw);
      if(!head.ok||!/^\d+$/.test(raw)||!valid(actual)||actual<offset||actual>offset+partSize||
         head.headers.get("upload-length")!==String(bytes))throw Error("Wrong server offset.");
      offset=actual;
      if(!probe && part.position===offset){
        const patch=await request(target,"PATCH",{"content-type":"application/offset+octet-stream",
          "upload-offset":String(offset)},data);
        if(patch.status!==204 || patch.headers.get("upload-offset")!==String(offset+data.length))
          throw Error("Unconfirmed chunk.");
        offset+=data.length;
      }
      if(offset===bytes&&!await verify())throw Error("Stored identity mismatch.");
    }
    signal.throwIfAborted();
    await transition(offset===bytes?"verify":"release");
    closed=true;
    return offset;
  }finally{
    if(!closed)await transition("release").catch(()=>undefined);
  }
}
