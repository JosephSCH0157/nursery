// Cloudflare module worker. Only a private MEDIA binding and Tongs verification
// secret. The object key, operation, range and digest come from signed grants.
const hex=raw=>Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,"0")).join("");
const sha=async bytes=>hex(await crypto.subtle.digest("SHA-256",bytes));
const utf8=new TextEncoder();
const limit=8*1024**2;
const json=data=>Response.json(data,{headers:{"cache-control":"private,no-store"}});
const reject=status=>new Response(null,{status,headers:{"cache-control":"no-store"}});
const decode=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
const sign=(key,s)=>crypto.subtle.sign("HMAC",key,utf8.encode(s));
async function openTicket(value,key){
 const buf=decode(value);
 const derived=await crypto.subtle.importKey("raw",await sign(key,"forge-media-ticket-v1"),"AES-GCM",false,["decrypt"]);
 const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:buf.slice(0,12)},derived,buf.slice(12));
 return JSON.parse(new TextDecoder().decode(data));
}
async function play(req,store,object,meta,mime,authority,filename){
 if(!/^(audio\/(wav|x-wav|mp4|webm|mpeg|ogg|flac|aac)|video\/(mp4|webm|quicktime))$/.test(mime))return reject(415);
 const headers={"x-forge-authority":authority,"accept-ranges":"bytes","content-type":mime,"cache-control":"private,no-store",
  "x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
 if(filename&&/^[a-zA-Z0-9_. -]{1,180}$/.test(filename))headers["content-disposition"]='attachment; filename="'+filename+'"';
 const value=req.headers.get("range");
 let start=0,end=meta.size-1;
 if(value!==null){
  const m=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!m||(!m[1]&&!m[2]))return reject(416);
  start=m[1]?Number(m[1]):Math.max(0,meta.size-Number(m[2]));
  if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
  if(!Number.isSafeInteger(start)||start>end)return reject(416);
  headers["content-range"]="bytes "+start+"-"+end+"/"+meta.size;
 }
 const length=end-start+1;
 headers["content-length"]=String(length);
 const init={headers,status:value!==null?206:200};
 if(req.method==="HEAD")return new Response(null,init);
 const result=await store.get(object,{range:{offset:start,length},onlyIf:{etagMatches:meta.etag}});
 if(!result?.body||result.version!==meta.version||result.size!==meta.size||result.range?.offset!==start||result.range?.length!==length)
  return reject(409);
 return new Response(result.body,init);
}
export default {
 async fetch(req,env,ctx){
  const origin=req.headers.get("origin");
  if(origin&&origin!==env.FORGE_ORIGIN)return reject(403);
  const res=req.method==="OPTIONS"&&origin?new Response(null,{status:204}):await handle(req,env,ctx);
  if(!origin)return res;
  const out=new Response(res.body,res);
  out.headers.set("Access-Control-Allow-Origin",origin);
  out.headers.set("Access-Control-Allow-Methods","GET,HEAD,POST");
  out.headers.set("Access-Control-Allow-Headers","Authorization,Content-Type,Range");
  out.headers.set("Access-Control-Expose-Headers","Content-Range,Accept-Ranges");
  out.headers.set("Vary","Origin");
  return out;
 }
};
async function handle(req,env,ctx){
  try{
   const url=new URL(req.url),playback=["HEAD","GET"].includes(req.method);
   if((req.method!=="POST"&&!playback)||url.pathname!=="/transfer")return reject(404);
   if(!env.TONGS_KEY||env.TONGS_KEY.length<48||!env.MEDIA_SCOPE)return reject(503);
   const value=playback?"Bearer "+url.searchParams.get("access"):req.headers.get("authorization")??"";
   const token=/^Bearer ([a-zA-Z0-9_-]+)\.([a-f0-9]{64})$/.exec(value);
   if(value.length>8192)return reject(401);
   const key=await crypto.subtle.importKey("raw",utf8.encode(env.TONGS_KEY),{name:"HMAC",hash:"SHA-256"},false,["verify","sign"]);
   let grant;
   if(!token){
    if(!/^Bearer [a-zA-Z0-9_-]{80,}$/.test(value))return reject(401);
    try{grant=await openTicket(value.slice(7),key);}catch{return reject(401);}
    if(grant.action!==(playback?"play":"part"))return reject(403);
   }else{
   if(playback)return reject(403);
   const sig=Uint8Array.from(token[2].match(/../g),s=>parseInt(s,16));
   if(!await crypto.subtle.verify("HMAC",key,sig,utf8.encode(token[1])))return reject(401);
   grant=JSON.parse(atob(token[1].replaceAll("-","+").replaceAll("_","/")));
   }
   const {scope,action,id,episode,operation,bytes,digest,upload,part,hash,expires,version,offset,size}=grant;
   const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
   if(!uuid(id)||!uuid(episode)||!uuid(operation)||!Number.isSafeInteger(bytes)||bytes<1||bytes>83886080000||
      !/^[a-f0-9]{64}$/.test(digest)||scope!==env.MEDIA_SCOPE||
      !Number.isSafeInteger(expires)||expires<=Date.now()||expires>Date.now()+(playback?305000:65000))return reject(403);
   const object="workpieces/"+episode+"/objects/"+operation+"/"+id+"/"+digest;
   const store=env.MEDIA;
   const meta=await store.head(object);
   if(meta&&(meta.size!==bytes||meta.customMetadata?.generation!==id||meta.customMetadata?.digest!==digest||
       (version!==undefined && meta.version!==version)))return reject(409);
   if(action==="play")return playback&&meta&&version?await play(req,store,object,meta,grant.mime,await sha(utf8.encode(JSON.stringify([grant.key,digest,bytes]))),grant.download):reject(403);
   if(action==="digest"){
    if(!meta||!version)return reject(404);
    const stored=await store.get(object,{onlyIf:{etagMatches:meta.etag}});
    if(!stored?.body||stored.version!==version||stored.size!==bytes)return reject(409);
    const stream=new crypto.DigestStream("SHA-256");
    await stored.body.pipeTo(stream);
    const actual=hex(await stream.digest);
    return actual===digest?json({hash:actual,bytes,version}):reject(422);
   }
   if(action==="read"){
    if(!meta||!version)return reject(404);
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(size)||size<1||size>limit||offset+size>bytes)return reject(416);
    const result=await store.get(object,{range:{offset,length:size},onlyIf:{etagMatches:meta.etag}});
    if(!result?.body||result.version!==version||result.size!==bytes||result.range?.offset!==offset||result.range?.length!==size)
      return reject(409);
    const pipe=new FixedLengthStream(size);
    ctx.waitUntil(result.body.pipeTo(pipe.writable));
    return new Response(pipe.readable,{status:206,headers:{"content-range":"bytes "+offset+"-"+(offset+size-1)+"/"+bytes,
      "content-length":String(size),"cache-control":"private,no-store","x-generation":id,"x-content-type-options":"nosniff"}});
   }
   if(action==="inspect")return json({version:meta?.version??null});
   if(meta)return reject(409);
   if(action==="open"){
    const created=await store.createMultipartUpload(object,{customMetadata:{generation:id,digest}});
    return json({upload:created.uploadId});
   }
   if(!upload||typeof upload!=="string")return reject(400);
   const session=store.resumeMultipartUpload(object,upload);
   if(action==="abort"){
    await session.abort();
    return json({aborted:true});
   }
   if(!["part","complete"].includes(action)||!Number.isSafeInteger(size)||size<1||size>limit||
      req.headers.get("content-length")!==String(size))return reject(413);
   if(action==="part"&&(!Number.isInteger(part)||part<1||part>10000||size!==Math.min(limit,bytes-(part-1)*limit)))return reject(400);
   if(action==="complete"&&size>4*1024**2)return reject(413);
   const body=await req.arrayBuffer();
   if(body.byteLength!==size||await sha(body)!==hash)return reject(422);
   if(action==="part"){
    const result=await session.uploadPart(part,body);
    const receipt={etag:result.etag,bytes:size,hash};
    if(token)return json(receipt);
    const b=btoa(JSON.stringify({id,part,receipt})).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    return json({proof:b+"."+hex(await sign(key,"receipt."+b))});
   }
   const list=JSON.parse(new TextDecoder().decode(body));
   if(!Array.isArray(list)||list.length!==Math.ceil(bytes/limit)||
    list.some((v,i)=>v.partNumber!==i+1||!v.etag))return reject(409);
   const final=await session.complete(list);
   if(final.size!==bytes||!final.version)return reject(409);
   return json({version:final.version});
  }catch{return reject(502);}
 }
