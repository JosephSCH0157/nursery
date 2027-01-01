// Cloudflare module worker. Only a private MEDIA binding and Tongs verification
// secret. The object key, operation, range and digest come from signed grants.
const hex=raw=>Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,"0")).join("");
const sha=async bytes=>hex(await crypto.subtle.digest("SHA-256",bytes));
const utf8=new TextEncoder();
const limit=8*1024**2;
const json=data=>Response.json(data,{headers:{"cache-control":"private,no-store"}});
const reject=status=>new Response(null,{status,headers:{"cache-control":"no-store"}});
export default {
 async fetch(req,env,ctx){
  try{
   if(req.method!=="POST"||new URL(req.url).pathname!=="/transfer")return reject(404);
   if(!env.TONGS_KEY||env.TONGS_KEY.length<48||!env.MEDIA_SCOPE)return reject(503);
   const value=req.headers.get("authorization")??"";
   const token=/^Bearer ([a-zA-Z0-9_-]+)\.([a-f0-9]{64})$/.exec(value);
   if(!token||value.length>8192)return reject(401);
   const key=await crypto.subtle.importKey("raw",utf8.encode(env.TONGS_KEY),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
   const sig=Uint8Array.from(token[2].match(/../g),s=>parseInt(s,16));
   if(!await crypto.subtle.verify("HMAC",key,sig,utf8.encode(token[1])))return reject(401);
   const grant=JSON.parse(atob(token[1].replaceAll("-","+").replaceAll("_","/")));
   const {scope,action,id,episode,operation,bytes,digest,upload,part,hash,expires,version,offset,size}=grant;
   const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
   if(!uuid(id)||!uuid(episode)||!uuid(operation)||!Number.isSafeInteger(bytes)||bytes<1||bytes>83886080000||
      !/^[a-f0-9]{64}$/.test(digest)||scope!==env.MEDIA_SCOPE||
      !Number.isSafeInteger(expires)||expires<=Date.now()||expires>Date.now()+65000)return reject(403);
   const object="workpieces/"+episode+"/objects/"+operation+"/"+id+"/"+digest;
   const store=env.MEDIA;
   const meta=await store.head(object);
   if(meta&&(meta.size!==bytes||meta.customMetadata?.generation!==id||meta.customMetadata?.digest!==digest||
       (version!==undefined && meta.version!==version)))return reject(409);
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
    return json({etag:result.etag,bytes:size,hash});
   }
   const list=JSON.parse(new TextDecoder().decode(body));
   if(!Array.isArray(list)||list.length!==Math.ceil(bytes/limit)||
    list.some((v,i)=>v.partNumber!==i+1||!v.etag))return reject(409);
   const final=await session.complete(list);
   if(final.size!==bytes||!final.version)return reject(409);
   return json({version:final.version});
  }catch{return reject(502);}
 }
};
