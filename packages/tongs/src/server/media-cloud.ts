import {createHmac,createCipheriv,randomBytes,timingSafeEqual} from "node:crypto";
import {mediaPartBytes,mediaTransfer,type MediaIdentity} from "./media-transfer.js";

type CloudConfig=Parameters<typeof mediaTransfer>[0];
type Generation=Awaited<ReturnType<CloudConfig["transition"]>>;
export type CloudControl={action:unknown;offset?:unknown;hash?:unknown;proof?:unknown};
type Db={rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>&{abortSignal?:(s:AbortSignal)=>PromiseLike<{data:unknown;error:unknown}>}};
function requireOk(ok:unknown):asserts ok{if(!ok)throw Error("Media authorization unavailable.");}
export function cloudConfig(client:unknown):CloudConfig{
 const {FORGE_MEDIA_ENDPOINT:endpoint,FORGE_MEDIA_SCOPE:scope,FORGE_MEDIA_KEY:secret}=process.env;
 requireOk(endpoint&&scope&&secret&&secret.length>=48&&/^https:\/\/[a-z0-9.-]+\/transfer$/.test(endpoint));
 return {endpoint,scope,secret,remoteDigest:true,transition:async (args,signal)=>{
  const bound=signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000);
  bound.throwIfAborted();
  const query=(client as Db).rpc("media_transition",args);
  const {data,error}=await (query.abortSignal?.(bound)??query);
  requireOk(data&&!error);
  return data as Generation;
 }};
}
// Keep provider handles out of the client, including the serialized ticket.
function ticket(secret:string,fields:Record<string,unknown>){
 const key=createHmac("sha256",secret).update("forge-media-ticket-v1").digest();
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const body=cipher.update(JSON.stringify({...fields,expires:Date.now()+(fields.action==="play"?300000:60000)}));
 return Buffer.concat([iv,body,cipher.final(),cipher.getAuthTag()]).toString("base64url");
}
function cursor(g:Generation){
 requireOk(g.phase==="uploading"||g.phase==="sealing"||g.phase==="verified");
 let offset=0;
 for(let part=1;g.part_receipts[part];part++)offset+=g.part_receipts[part]!.bytes;
 return {outcome:"transferring",offset,length:Math.min(mediaPartBytes,g.byte_count-offset)};
}
export async function coordinateCloud(config:CloudConfig,actor:string,operation:string,media:MediaIdentity,
 control:CloudControl,signal:AbortSignal):Promise<Record<string,string|number>|null>{
 const transfer=mediaTransfer(config,actor,operation,media);
 const transition=(action:string,fields:Record<string,unknown>={})=>config.transition({
    p_actor:actor,p_operation:operation,p_action:action,p_data:{...media,...fields}});
 signal.throwIfAborted();
 if(control.action==="begin")return cursor(await transfer.begin(signal));
 if(control.action==="finish"){await transfer.finish(signal);return null;}
 if(control.action==="cancel"){await transfer.cancel(signal);return {outcome:"cancelled"};}
 const offset=Number(control.offset),part=offset/mediaPartBytes+1,size=Math.min(mediaPartBytes,media.bytes-offset);
 requireOk(Number.isSafeInteger(offset)&&offset>=0&&size>0&&Number.isInteger(part));
 if(control.action==="claim"){
  requireOk(typeof control.hash==="string"&&/^[a-f0-9]{64}$/.test(control.hash));
  const g=await transition("claim",{part,hash:control.hash});
  requireOk(g.phase==="uploading"&&g.upload_id&&!g.part_receipts[part]);
  return {outcome:"granted",endpoint:config.endpoint,ticket:ticket(config.secret,{
   action:"part",operation,scope:config.scope,episode:media.episode,id:g.id,bytes:media.bytes,digest:media.sha256,
   upload:g.upload_id,hash:control.hash,size,part})};
 }
 requireOk(control.action==="ack"&&typeof control.proof==="string"&&control.proof.length<2048);
 const [body,mac]=control.proof.split(".");
 requireOk(body&&mac&&/^[0-9a-f]{64}$/.test(mac)&&timingSafeEqual(
   createHmac("sha256",config.secret).update("receipt."+body).digest(),Buffer.from(mac,"hex")));
 const ack=JSON.parse(Buffer.from(body,"base64url").toString());
 requireOk(typeof ack.id==="string"&&ack.part===part&&ack.receipt.bytes===size);
 const g=await transition("part",{part,generation:ack.id,receipt:ack.receipt});
 requireOk(g.id===ack.id);
 return {outcome:"transferring",offset:offset+size,length:Math.min(mediaPartBytes,media.bytes-offset-size)};
}
export async function cloudMediaUrl(client:unknown,actor:string,workspace:string,episode:string,key:string,mime:string,download?:string){
 const config=cloudConfig(client);
 const {error,data}=await (client as Db).rpc("resolve_media_generation",{p_actor:actor,p_workspace:workspace,p_episode:episode,p_key:key});
 requireOk(!error);
 if(data===null)return null;
 const g=data as Generation;
 requireOk(g.scope===config.scope&&g.logical_key===key&&g.object_version&&g.phase==="verified");
 const capability=ticket(config.secret,{action:"play",scope:g.scope,episode,operation:g.operation,id:g.id,
  bytes:g.byte_count,digest:g.sha256,version:g.object_version,mime,key,download:download?.replace(/[^a-zA-Z0-9_. -]/g,"_").slice(0,180)});
 return {url:config.endpoint+"?access="+capability,content_type:mime,expires_at:new Date(Date.now()+299000).toISOString()};
}
