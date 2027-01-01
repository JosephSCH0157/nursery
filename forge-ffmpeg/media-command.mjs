import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const sandbox=fileURLToPath(new URL('./forge-media-sandbox',import.meta.url));
// Only asynchronous, file-backed renders have their own operation deadline.
export function runMediaCommand(command,args,timeoutMs,signal,watchProgress=false) {
  if(watchProgress && (!signal || command!=='ffmpeg' || timeoutMs!==120000))
    return Promise.reject(new Error('Expected a bounded async encode.'));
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
    const progressArgs=watchProgress?['-progress','pipe:3','-nostats']:[];
    const child=spawn(sandbox,[command,...progressArgs,...args],{env,detached:true,
      stdio:watchProgress?['ignore','pipe','pipe','pipe']:['ignore','pipe','pipe']});
    const stdout=[],stderr=[];let out=0,err=0,failure;
    const stop=error=>{if(failure)return;failure=error;if(child.pid){try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}}};
    const abort=()=>stop(Object.assign(new Error("Media operation cancelled."),{statusCode:409}));
    signal?.addEventListener("abort",abort,{once:true});
    if(signal?.aborted)abort();
    const timer=setTimeout(()=>stop(Object.assign(new Error(`${command} timed out after ${timeoutMs}ms.`),{statusCode:504})),timeoutMs);
    // A heartbeat or repeated timestamp cannot extend the inactivity guard.
    // The absolute process cap is also bounded by the parent job's remaining time.
    const deadline=watchProgress?setTimeout(()=>stop(Object.assign(new Error('Media job deadline.'),{statusCode:504})),1800000):null;
    if(watchProgress){
      let partial='',last=0;
      child.stdio[3].on('error',()=>stop(new Error('Progress stream unavailable.')));
      child.stdio[3].on('data',bytes=>{
        const lines=(partial+bytes.toString('ascii')).split('\n');
        partial=lines.pop();
        if(partial.length>256)return stop(new Error('Invalid progress.'));
        for(const line of lines){
          const next=Number(/^out_time_us=(\d{1,12})$/.exec(line)?.[1]);
          if(next>last && !failure){timer.refresh();last=next;}
        }
      });
    }
    child.stdout.on('data',b=>{out+=b.length;if(out>512*1024)stop(Object.assign(new Error('Native stdout limit exceeded.'),{statusCode:413}));else if(!failure)stdout.push(b);});
    child.stderr.on('data',b=>{err+=b.length;if(err>256*1024)stop(Object.assign(new Error('Native stderr limit exceeded.'),{statusCode:413}));else if(!failure)stderr.push(b);});
    child.once('error',()=>stop(Object.assign(new Error('Native media sandbox unavailable.'),{statusCode:503})));
    // Await actual process/pipe closure before releasing the route or deleting inputs.
    child.once('close',(code,exitSignal)=>{
      clearTimeout(timer);if(deadline)clearTimeout(deadline);
      signal?.removeEventListener("abort",abort);
      if(failure)return reject(failure);
      const result={stdout:Buffer.concat(stdout).toString('utf8'),stderr:Buffer.concat(stderr).toString('utf8')};
      if(code===0)return resolve(result);
      reject(Object.assign(new Error(`${command} exited with code ${code??'null'}${exitSignal?` (${exitSignal})`:''}.`),
        {statusCode:code===78?503:500,...result}));
    });
  });
}
