import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const sandbox=fileURLToPath(new URL('./forge-media-sandbox',import.meta.url));
export function runMediaCommand(command,args,timeoutMs,signal) {
  signal?.throwIfAborted();
  if(process.platform!=='linux' || !['ffmpeg','ffprobe','python'].includes(command))
    return Promise.reject(Object.assign(new Error('Linux native media sandbox required.'),{statusCode:503}));
  // Native parsers need no service/provider credentials. All descendants inherit
  // the launcher's no-new-privileges seccomp policy; there is no fallback runner.
  const env={PATH:'/usr/local/bin:/usr/bin:/bin',LANG:'C.UTF-8'};
  for(const key of ['FORGE_SEGMENTATION_MODEL_PATH','FORGE_SEGMENTATION_MODEL_SHA256',
    'FORGE_SEGMENTATION_PROVIDER_VERSION','FORGE_SEGMENTATION_REFINEMENT_VERSION','OMP_NUM_THREADS','OPENBLAS_NUM_THREADS'])
    if(process.env[key])env[key]=process.env[key];
  return new Promise((resolve,reject)=>{
    const child=spawn(sandbox,[command,...args],{env,detached:true,stdio:['ignore','pipe','pipe']});
    const stdout=[],stderr=[];let out=0,err=0,failure;
    const stop=error=>{if(failure)return;failure=error;if(child.pid){try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}}};
    const abort=()=>stop(Object.assign(new Error("Media operation cancelled."),{statusCode:409}));
    signal?.addEventListener("abort",abort,{once:true});
    if(signal?.aborted)abort();
    const timer=setTimeout(()=>stop(Object.assign(new Error(`${command} timed out after ${timeoutMs}ms.`),{statusCode:504})),timeoutMs);
    child.stdout.on('data',b=>{out+=b.length;if(out>512*1024)stop(Object.assign(new Error('Native stdout limit exceeded.'),{statusCode:413}));else if(!failure)stdout.push(b);});
    child.stderr.on('data',b=>{err+=b.length;if(err>256*1024)stop(Object.assign(new Error('Native stderr limit exceeded.'),{statusCode:413}));else if(!failure)stderr.push(b);});
    child.once('error',()=>stop(Object.assign(new Error('Native media sandbox unavailable.'),{statusCode:503})));
    // Await actual process/pipe closure before releasing the route or deleting inputs.
    child.once('close',(code,exitSignal)=>{
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
      if(failure)return reject(failure);
      const result={stdout:Buffer.concat(stdout).toString('utf8'),stderr:Buffer.concat(stderr).toString('utf8')};
      if(code===0)return resolve(result);
      reject(Object.assign(new Error(`${command} exited with code ${code??'null'}${exitSignal?` (${exitSignal})`:''}.`),
        {statusCode:code===78?503:500,...result}));
    });
  });
}
