import {randomUUID} from "node:crypto";
import {mediaRequestSignal} from "./native-process.js";
export type NativeMediaContext={workspaceId:string;actorId:string|null};
type Result={data:unknown;error:unknown};
export type MediaAdmissionClient={schema(name:string):{rpc(name:string,args:Record<string,unknown>):{abortSignal(signal:AbortSignal):PromiseLike<Result>}}};
export async function withMediaAdmission<T>(client:MediaAdmissionClient,context:NativeMediaContext|undefined,work:(signal:AbortSignal)=>Promise<T>):Promise<T>{
 if(!context?.workspaceId||!context.actorId)throw new Error("native_inspection_authority_missing");
 const signal=AbortSignal.any([mediaRequestSignal.getStore()??new AbortController().signal,AbortSignal.timeout(60_000)]);signal.throwIfAborted();
 const workerId=randomUUID(),rpc=client.schema("tongs");
 const admitted=await rpc.rpc("acquire_native_media_inspection",{p_worker_id:workerId,p_workspace_id:context.workspaceId,p_actor_id:context.actorId}).abortSignal(AbortSignal.any([signal,AbortSignal.timeout(5000)]));
 if(admitted.error||!admitted.data||typeof admitted.data!=="object"||(admitted.data as {acquired?:unknown}).acquired!==true)throw new Error("native_inspection_admission_unavailable");
 const release=async()=>{
  try{const released=await rpc.rpc("release_native_media_inspection",{p_worker_id:workerId}).abortSignal(AbortSignal.timeout(5000));if(released.error)throw Error();}catch{console.error("native_inspection_release_unavailable");}
 };
 try{signal.throwIfAborted();return await work(signal);}finally{await release();}
}
