import {spawn} from "node:child_process";
import {AsyncLocalStorage} from "node:async_hooks";
export const mediaRequestSignal=new AsyncLocalStorage<AbortSignal>();
export type NativeBudget={deadline:number;signal:AbortSignal};
export function nativeBudget(signal?:AbortSignal,durationMs=15_000):NativeBudget{return{deadline:performance.now()+durationMs,signal:AbortSignal.any([signal??mediaRequestSignal.getStore()??new AbortController().signal,AbortSignal.timeout(durationMs)])};}
let active=0;
/** Callers choose fixed commands/arguments. No request selects executable/limits. */
export async function runBoundedNative(command:string,args:string[],budget:NativeBudget,options:{stdoutBytes?:number;stderrBytes?:number;onStdout?:(chunk:Buffer)=>void}={}):Promise<string>{
 budget.signal.throwIfAborted();const remaining=budget.deadline-performance.now();if(remaining<=0)throw new Error("native_inspection_deadline");
 if(active>=2)throw new Error("native_inspection_capacity_unavailable");active++;
 try{return await new Promise<string>((resolve,reject)=>{
  const child=spawn(command,args,{windowsHide:true,detached:process.platform!=="win32",stdio:["ignore","pipe","pipe"]});
  const stdout:Buffer[]=[];let out=0,err=0,diagnostic="",failure:Error|null=null,stopping=false;
  const stop=(error:Error)=>{if(!failure)failure=error;if(stopping)return;stopping=true;if(child.exitCode!==null||child.signalCode!==null)return;
   if(!child.pid){child.kill("SIGKILL");return;}
   if(process.platform==="win32"){
    const killer=spawn("taskkill",["/PID",String(child.pid),"/T","/F"],{windowsHide:true,stdio:"ignore"});
    // A failed or stalled taskkill must not leave the admitted child running.
    // Keep the parent fallback separate from the tree-termination helper.
    const forceChild=()=>{if(child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");};
    const killTimer=setTimeout(()=>{forceChild();killer.kill("SIGKILL");},2_000);
    killer.once("close",()=>{clearTimeout(killTimer);forceChild();});
    killer.once("error",()=>{clearTimeout(killTimer);forceChild();});
   }else{try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}}
  };
  const abort=()=>stop(new Error("native_inspection_aborted"));budget.signal.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(()=>stop(new Error("native_inspection_deadline")),remaining);timer.unref();
  if(budget.signal.aborted)abort();
  child.stdout.on("data",(chunk:Buffer)=>{if(failure)return;out+=chunk.length;if(out>(options.stdoutBytes??512*1024)){stop(new Error("native_stdout_limit"));return;}try{if(options.onStdout)options.onStdout(chunk);else stdout.push(chunk);}catch(error){stop(error instanceof Error?error:new Error(String(error)));}});
  child.stderr.on("data",(chunk:Buffer)=>{if(failure)return;err+=chunk.length;if(err>(options.stderrBytes??64*1024)){stop(new Error("native_stderr_limit"));return;}diagnostic+=chunk.toString("utf8");});
  child.once("error",error=>stop(error));
  child.once("close",code=>{clearTimeout(timer);budget.signal.removeEventListener("abort",abort);
   if(failure)reject(failure);else if(code!==0||diagnostic.trim())reject(new Error(diagnostic.trim()||"native_inspection_failed"));else resolve(Buffer.concat(stdout).toString("utf8"));
  });
 });}finally{active--;}
}
