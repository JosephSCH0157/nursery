// Local disposable sources only. Preserve byte-for-byte hashes for comparisons.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdirSync,createReadStream,writeFileSync,statSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const dir=process.argv[2];
assert.match(dir,/^hammer-rehearsal-[0-9]+$/);
const cwd=fileURLToPath(new URL("../node_modules/"+dir+"/",import.meta.url));
mkdirSync(cwd);
const ff=(...args)=>execFileSync("ffmpeg",["-nostdin","-n","-hide_banner","-loglevel","error",...args],{cwd,stdio:"inherit"});
const detail=(size,rate,seconds,mb,file)=>ff("-f","lavfi","-i","testsrc2=size="+size+":rate="+rate+":duration="+seconds,
 "-vf","noise=alls=7:allf=t+u,drawgrid=w=68:h=68:t=2:c=white@0.2","-an","-c:v","libx264","-preset","veryfast","-threads","4",
 "-g",String(rate*2),"-b:v",mb+"M","-maxrate",mb+"M","-bufsize",mb+"M","-pix_fmt","yuv420p",file);
async function camera(seed,seconds,file){
 ff("-stream_loop","-1","-i",seed,"-f","lavfi","-i","sine=frequency=486:sample_rate=48000:duration="+seconds,
    "-t",String(seconds),"-c:v","copy","-c:a","aac","-b:a","128k","-movflags","+faststart",file);
 await describe(file,seconds);
}
async function describe(file,seconds){
 const hash=createHash("sha256");
 for await(const buf of createReadStream(cwd+file))hash.update(buf);
 const meta={bytes:statSync(cwd+file).size,sha256:hash.digest("hex"),seconds};
 writeFileSync(cwd+file+".json",JSON.stringify(meta),{flag:"wx"});
 console.log(file,meta.bytes,meta.bytes*8/seconds);
}
detail("1920x1080",30,12,8,"seed.mp4");
for(const rate of [30,60]){
 detail("3840x2160",rate,4,32,"seed"+rate+".mp4");
 await camera("seed"+rate+".mp4",8,"u"+rate+".mp4");
 const sync="sync"+rate+".mp4";
 ff("-stream_loop","1","-i","seed"+rate+".mp4","-i","u"+rate+".mp4","-map","0:v:0","-map","1:a:0","-c","copy","-movflags","+faststart",sync);
 await describe(sync,8);
}
for(const min of [15,30,60])await camera("seed.mp4",min*60,min+".mp4");
