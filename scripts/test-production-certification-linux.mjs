import test from 'node:test';
import assert from 'node:assert/strict';
import {win32} from 'node:path';
import {LINUX_IMAGE_REFERENCE,LINUX_IMAGE_ID,LINUX_SOURCE_FILES,LINUX_TEST_FILES,LINUX_OWNER_LABEL,LINUX_SCOPE_LABEL,LINUX_FIXED_ENVIRONMENT,LINUX_MEMORY_BYTES,LINUX_NANO_CPUS,LINUX_PIDS_LIMIT,LINUX_TMPFS_OPTIONS,containerName,buildDockerCreateArgs,verifyLinuxContainer,verifyOwnedIdentity} from './lib/production-certification-linux.mjs';

const runId='11111111-1111-4111-8111-111111111111',cid='a'.repeat(64),root='D:\\nursery\\nursery';
const files=()=>LINUX_SOURCE_FILES.map((path,n)=>({path,sha256:String(n+1).repeat(64)}));
const mounts=()=>files().map(r=>({Type:'bind',Source:win32.join(root,r.path),Destination:'/forge/'+r.path,RW:false,sha256:r.sha256}));
function fixture(){
 const rows=files(),expectedMounts=mounts();
 const inspection={Id:cid,Name:'/'+containerName(runId),Image:LINUX_IMAGE_ID,
  Config:{Image:LINUX_IMAGE_ID,User:'1000:1000',WorkingDir:'/forge',OpenStdin:false,Tty:false,Volumes:null,ExposedPorts:null,
   Labels:{[LINUX_OWNER_LABEL]:runId,[LINUX_SCOPE_LABEL]:'generated-only'},Entrypoint:['/usr/local/bin/node'],
   Cmd:['--test','--test-concurrency=1',...LINUX_TEST_FILES.map(p=>'/forge/'+p)],
   Env:['NODE_VERSION=20.20.0','YARN_VERSION=1.22.22',...Object.entries(LINUX_FIXED_ENVIRONMENT).map(([k,v])=>k+'='+v),'FORGE_GENERATED_SOURCE_BINDINGS='+JSON.stringify(rows)]},
  HostConfig:{Privileged:false,ReadonlyRootfs:true,NetworkMode:'none',Memory:LINUX_MEMORY_BYTES,MemorySwap:LINUX_MEMORY_BYTES,NanoCpus:LINUX_NANO_CPUS,PidsLimit:LINUX_PIDS_LIMIT,CapAdd:null,CapDrop:['ALL'],SecurityOpt:['no-new-privileges:true'],CgroupnsMode:'private',IpcMode:'private',PidMode:'',UTSMode:'',PublishAllPorts:false,PortBindings:null,Tmpfs:{'/tmp':LINUX_TMPFS_OPTIONS}},
  NetworkSettings:{Networks:{none:{}},Ports:{}},
  Mounts:expectedMounts.map(({sha256,...m})=>({...m,Propagation:'rprivate'}))};
 return{inspection,imageId:LINUX_IMAGE_ID,runId,expectedMounts};
}
const verify=f=>verifyLinuxContainer(f);

test('one fixed cached image and exactly five code-only read-only mounts are planned',()=>{
 const rows=files(),args=buildDockerCreateArgs({repositoryRoot:root,runId,files:rows});
 assert.equal(LINUX_IMAGE_REFERENCE,'node:20.20.0-bookworm');assert.equal(args[0],'create');
 for(const arg of ['--pull=never','--platform=linux/amd64','--network=none','--read-only','--user=1000:1000','--cap-drop=ALL','--security-opt=no-new-privileges:true','--memory=536870912','--memory-swap=536870912','--cpus=2','--pids-limit=64','--entrypoint=/usr/local/bin/node'])assert.ok(args.includes(arg));
 assert.equal(args.filter(x=>x==='--mount').length,5);for(const m of mounts())assert.ok(args.includes('type=bind,source='+m.Source+',target='+m.Destination+',readonly'));
 assert.deepEqual(args.slice(args.indexOf(LINUX_IMAGE_ID)),[LINUX_IMAGE_ID,'--test','--test-concurrency=1',...LINUX_TEST_FILES.map(p=>'/forge/'+p)]);
 assert.ok(args.includes('FORGE_GENERATED_SOURCE_BINDINGS='+JSON.stringify(rows)));assert.ok(!args.some(s=>s.includes('docker.sock')||s.includes('.git')||s.includes('secret')));
});
test('verified inspection returns the exact externally supplied five source hashes',()=>{const f=fixture(),v=verify(f);assert.deepEqual(v.sourceBindings,files());assert.equal(v.containerId,cid);assert.equal(v.generatedOnly,true);assert.equal(v.authenticInputRead,false);assert.equal(v.certified,false);});
for(const bridge of ['/run/desktop/mnt/host/d/','/host_mnt/d/'])test('exact Docker Desktop drive bridge is admitted: '+bridge,()=>{const f=fixture();for(const m of f.inspection.Mounts)m.Source=bridge+m.Source.replaceAll('\\','/').slice(3);assert.equal(verify(f).containerId,cid);});
test('Windows host source case and separators normalize without changing container destination case',()=>{const f=fixture();for(const m of f.inspection.Mounts)m.Source=m.Source.toUpperCase().replaceAll('\\','/');assert.equal(verify(f).containerId,cid);f.inspection.Mounts[0].Destination=f.inspection.Mounts[0].Destination.toUpperCase();assert.throws(()=>verify(f),/LINUX_MOUNT_ADMISSION/);});
test('POSIX source roots remain case sensitive',()=>{const rows=files(),args=buildDockerCreateArgs({repositoryRoot:'/workspace/forge',runId,files:rows});assert.ok(args.includes('type=bind,source=/workspace/forge/'+rows[0].path+',target=/forge/'+rows[0].path+',readonly'));const f=fixture();f.expectedMounts=f.expectedMounts.map((m,n)=>({...m,Source:'/workspace/forge/'+rows[n].path}));f.inspection.Mounts=f.inspection.Mounts.map((m,n)=>({...m,Source:'/workspace/forge/'+rows[n].path}));assert.equal(verify(f).containerId,cid);f.inspection.Mounts[0].Source='/workspace/FORGE/'+rows[0].path;assert.throws(()=>verify(f));});
test('known kernel tmpfs formatting variations preserve the same sixteen-MiB scratch contract',()=>{const f=fixture();f.inspection.HostConfig.Tmpfs['/tmp']='mode=700,size=16777216,gid=1000,uid=1000,nodev,nosuid,noexec,rw';f.inspection.Mounts.push({Type:'tmpfs',Source:'',Destination:'/tmp',RW:true});assert.equal(verify(f).containerId,cid);});

const negatives=[
 ['host networking',f=>f.inspection.HostConfig.NetworkMode='host'],
 ['extra network attachment',f=>f.inspection.NetworkSettings.Networks.bridge={}],
 ['writable root',f=>f.inspection.HostConfig.ReadonlyRootfs=false],
 ['privileged',f=>f.inspection.HostConfig.Privileged=true],
 ['root user',f=>f.inspection.Config.User='0:0'],
 ['added capability',f=>f.inspection.HostConfig.CapAdd=['SYS_ADMIN']],
 ['missing ALL drop',f=>f.inspection.HostConfig.CapDrop=[]],
 ['disabled no-new-privileges',f=>f.inspection.HostConfig.SecurityOpt=['no-new-privileges:false']],
 ['unconfined seccomp',f=>f.inspection.HostConfig.SecurityOpt.push('seccomp=unconfined')],
 ['memory drift',f=>f.inspection.HostConfig.Memory=1073741824],
 ['unlimited swap',f=>f.inspection.HostConfig.MemorySwap=-1],
 ['CPU drift',f=>f.inspection.HostConfig.NanoCpus=1000000000],
 ['PID drift',f=>f.inspection.HostConfig.PidsLimit=0],
 ['host PID namespace',f=>f.inspection.HostConfig.PidMode='host'],
 ['host IPC namespace',f=>f.inspection.HostConfig.IpcMode='host'],
 ['writable bind',f=>f.inspection.Mounts[0].RW=true],
 ['extra full-repository mount',f=>f.inspection.Mounts.push({Type:'bind',Source:root,Destination:'/repository',RW:false})],
 ['private source mount',f=>f.inspection.Mounts[0].Source='D:\\nursery\\nursery\\.git\\forge-private-evidence\\source.mjs'],
 ['missing mount',f=>f.inspection.Mounts.pop()],
 ['duplicate destination',f=>f.inspection.Mounts[1].Destination=f.inspection.Mounts[0].Destination],
 ['host socket mount',f=>f.inspection.Mounts[0]={Type:'bind',Source:'/var/run/docker.sock',Destination:'/var/run/docker.sock',RW:false}],
 ['Docker volume',f=>f.inspection.Mounts[0].Type='volume'],
 ['legacy host bind',f=>f.inspection.HostConfig.Binds=['/:/host:ro']],
 ['inherited volume',f=>f.inspection.HostConfig.VolumesFrom=['other']],
 ['host device',f=>f.inspection.HostConfig.Devices=[{PathOnHost:'/dev/kvm'}]],
 ['host port',f=>f.inspection.HostConfig.PortBindings={'5432/tcp':[{}]}],
 ['publish all ports',f=>f.inspection.HostConfig.PublishAllPorts=true],
 ['additional tmpfs',f=>f.inspection.HostConfig.Tmpfs['/secret']='rw,size=16m'],
 ['executable tmpfs',f=>f.inspection.HostConfig.Tmpfs['/tmp']=LINUX_TMPFS_OPTIONS.replace('noexec','exec')],
 ['oversized tmpfs',f=>f.inspection.HostConfig.Tmpfs['/tmp']=LINUX_TMPFS_OPTIONS.replace('16m','32m')],
 ['image drift',f=>f.inspection.Image='sha256:'+'b'.repeat(64)],
 ['name drift',f=>f.inspection.Name='/other'],
 ['owner label drift',f=>f.inspection.Config.Labels[LINUX_OWNER_LABEL]='22222222-2222-4222-8222-222222222222'],
 ['scope drift',f=>f.inspection.Config.Labels[LINUX_SCOPE_LABEL]='authentic'],
 ['extra label',f=>f.inspection.Config.Labels.other='unexpected'],
 ['shell entrypoint',f=>f.inspection.Config.Entrypoint=['sh','-c']],
 ['extra command',f=>f.inspection.Config.Cmd.push('--inspect=0.0.0.0')],
 ['interactive',f=>f.inspection.Config.Tty=true],
 ['host credential environment',f=>f.inspection.Config.Env.push('SUPABASE_SERVICE_ROLE_KEY=GENERATED_SENTINEL')],
 ['duplicated PATH',f=>f.inspection.Config.Env.push('PATH=/unexpected')],
 ['wrong Node version',f=>f.inspection.Config.Env[0]='NODE_VERSION=22.0.0'],
 ['unexpected inherited variable',f=>f.inspection.Config.Env.push('__proto__=GENERATED_SENTINEL')],
 ['source SHA drift',f=>{const rows=files();rows[0].sha256='0'.repeat(64);f.inspection.Config.Env[f.inspection.Config.Env.length-1]='FORGE_GENERATED_SOURCE_BINDINGS='+JSON.stringify(rows);}],
 ['shared mount propagation',f=>f.inspection.Mounts[0].Propagation='rshared'],
];
for(const [name,change]of negatives)test('rejects '+name,()=>{const f=fixture();change(f);assert.throws(()=>verify(f));});

test('private expected source cannot authorize a private alias even if both sides agree',()=>{const f=fixture(),p='D:\\nursery\\nursery\\.git\\private\\'+LINUX_SOURCE_FILES[0].replaceAll('/','\\');f.expectedMounts[0].Source=p;f.inspection.Mounts[0].Source=p;assert.throws(()=>verify(f),/LINUX_PRIVATE_MOUNT/);});
test('unknown cleanup identity is refused while a known owned configuration failure can be cleaned',()=>{const f=fixture();f.inspection.HostConfig.NetworkMode='host';assert.throws(()=>verify(f));assert.equal(verifyOwnedIdentity({...f,containerId:cid}).containerId,cid);for(const change of [x=>x.containerId='b'.repeat(64),x=>x.inspection.Id='c'.repeat(64),x=>x.inspection.Name='/unrelated',x=>x.inspection.Config.Labels[LINUX_OWNER_LABEL]='wrong',x=>x.inspection.Image='sha256:'+'c'.repeat(64)]){const x=fixture();x.containerId=cid;change(x);assert.throws(()=>verifyOwnedIdentity(x));}});
test('unapproved file selection, order, hash, relative/UNC/private roots and CSV path injection fail before arguments exist',()=>{for(const change of [x=>x.files.pop(),x=>x.files.reverse(),x=>x.files[0].path='.git/private.mjs',x=>x.files[0].sha256='bad',x=>x.repositoryRoot='relative',x=>x.repositoryRoot='\\\\host\\share',x=>x.repositoryRoot='D:\\nursery\\nursery\\.git',x=>x.repositoryRoot='D:\\nursery,readonly=false',x=>x.runId='not-a-uuid']){const x={repositoryRoot:root,runId,files:files()};change(x);assert.throws(()=>buildDockerCreateArgs(x));}});
test('policy rejects accessor-bearing identity and image fields without invoking them',()=>{for(const key of ['Id','Image']){let called=false;const f=fixture();Object.defineProperty(f.inspection,key,{enumerable:true,get(){called=true;throw Error('UNREADABLE');}});assert.throws(()=>verify(f));assert.equal(called,false);}});


test('a not-yet-started none-network container may have no attached network record',()=>{const f=fixture();f.inspection.NetworkSettings.Networks={};assert.equal(verify(f).containerId,cid);});
