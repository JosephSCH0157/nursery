// Pure policy for one generated-only production-representative Linux lane.
// No Docker, filesystem, process, credentials or authentic-evidence operations.
import assert from 'node:assert/strict';
import {posix,win32} from 'node:path';
import {types} from 'node:util';

export const LINUX_IMAGE_REFERENCE='node:20.20.0-bookworm';
export const LINUX_IMAGE_ID='sha256:65b74d0fb42134c49530a8c34e9f3e4a2fb8e1f99ac4a0eb4e6f314b426183a2';
export const LINUX_SOURCE_FILES=Object.freeze([
 'scripts/lib/storage-recovery-equivalence.mjs',
 'scripts/lib/storage-recovery-protocol.mjs',
 'scripts/test-storage-recovery-equivalence.mjs',
 'scripts/test-storage-recovery-protocol.mjs',
 'scripts/test-production-certification-linux-runtime.mjs',
]);
export const LINUX_TEST_FILES=Object.freeze(LINUX_SOURCE_FILES.slice(2));
export const LINUX_OWNER_LABEL='forge.production-certification.owner';
export const LINUX_SCOPE_LABEL='forge.production-certification.scope';
export const LINUX_FIXED_ENVIRONMENT=Object.freeze({PATH:'/usr/local/bin:/usr/bin:/bin',HOME:'/tmp',TMPDIR:'/tmp'});
export const LINUX_MEMORY_BYTES=536870912;
export const LINUX_NANO_CPUS=2000000000;
export const LINUX_PIDS_LIMIT=64;
export const LINUX_TMPFS_OPTIONS='rw,noexec,nosuid,nodev,size=16m,uid=1000,gid=1000,mode=0700';
const SOURCE_ENV='FORGE_GENERATED_SOURCE_BINDINGS';
const ok=(value,code)=>assert.ok(value,code);
function data(value,code){ok(value&&typeof value==='object'&&!Array.isArray(value)&&!types.isProxy(value)&&Object.getPrototypeOf(value)===Object.prototype,code);for(const d of Object.values(Object.getOwnPropertyDescriptors(value)))ok(Object.hasOwn(d,'value')&&d.enumerable,code);return value;}
function exact(value,keys,code){data(value,code);ok(Reflect.ownKeys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)),code);}
function id(value){ok(typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value),'LINUX_RUN_ID');return value;}
function digest(value){ok(typeof value==='string'&&/^[a-f0-9]{64}$/.test(value),'LINUX_SOURCE_HASH');return value;}
function empty(value){return value==null||(Array.isArray(value)?value.length===0:typeof value==='object'&&Object.keys(value).length===0);}
function stringArray(value,expected,code){ok(Array.isArray(value)&&value.length===expected.length&&value.every((x,n)=>x===expected[n]),code);}
function sourceRows(files){
 ok(Array.isArray(files)&&files.length===LINUX_SOURCE_FILES.length,'LINUX_SOURCE_COUNT');
 return files.map((r,n)=>{exact(r,['path','sha256'],'LINUX_SOURCE_RECORD');ok(r.path===LINUX_SOURCE_FILES[n],'LINUX_SOURCE_ALLOWLIST');digest(r.sha256);return Object.freeze({path:r.path,sha256:r.sha256});});
}
function pathInput(value){
 ok(typeof value==='string'&&value.length>0&&value.length<=2048&&!/[\x00-\x1f,]/.test(value),'LINUX_HOST_PATH');
 ok(!value.replaceAll('\\','/').split('/').some(x=>x==='.'||x==='..'||x.toLowerCase()==='.git'),'LINUX_HOST_ROOT');
 return value;
}
function rootPath(value){
 pathInput(value);if(/^[a-zA-Z]:[\\/]/.test(value))return win32.normalize(value);
 ok(value.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\'),'LINUX_ABSOLUTE_ROOT');return posix.normalize(value);
}
function hostSource(root,file){return /^[a-zA-Z]:[\\/]/.test(root)?win32.join(root,file):posix.join(root,file);}
function canonicalHost(value){
 ok(typeof value==='string'&&value.length>0&&!/[\x00-\x1f,]/.test(value),'LINUX_MOUNT_SOURCE');
 let s=value.replaceAll('\\','/');
 ok(!s.split('/').some(x=>x==='.'||x==='..'),'LINUX_MOUNT_ALIAS');
 const bridge=/^\/(?:run\/desktop\/mnt\/host|host_mnt)\/([a-zA-Z])\/(.+)$/.exec(s);
 if(bridge)s=bridge[1]+':/'+bridge[2];
 if(/^[a-zA-Z]:\//.test(s))return 'win:'+win32.normalize(s).replaceAll('\\','/').toLowerCase();
 ok(s.startsWith('/')&&!s.startsWith('//'),'LINUX_MOUNT_SOURCE');return 'posix:'+posix.normalize(s);
}
export function containerName(runId){return 'forge-production-certification-'+id(runId);}

export function buildDockerCreateArgs({repositoryRoot,runId,files}={}){
 const root=rootPath(repositoryRoot),rows=sourceRows(files),name=containerName(runId);
 const args=['create','--name',name,'--label',LINUX_OWNER_LABEL+'='+runId,'--label',LINUX_SCOPE_LABEL+'=generated-only',
  '--pull=never','--platform=linux/amd64','--network=none','--read-only','--user=1000:1000','--cap-drop=ALL',
  '--security-opt=no-new-privileges:true','--memory='+LINUX_MEMORY_BYTES,'--memory-swap='+LINUX_MEMORY_BYTES,
  '--cpus=2','--pids-limit='+LINUX_PIDS_LIMIT,'--ipc=private','--cgroupns=private',
  '--tmpfs','/tmp:'+LINUX_TMPFS_OPTIONS,'--workdir=/forge','--entrypoint=/usr/local/bin/node'];
 for(const [key,value]of Object.entries(LINUX_FIXED_ENVIRONMENT))args.push('--env',key+'='+value);
 args.push('--env',SOURCE_ENV+'='+JSON.stringify(rows));
 for(const r of rows)args.push('--mount','type=bind,source='+hostSource(root,r.path)+',target=/forge/'+r.path+',readonly');
 args.push(LINUX_IMAGE_ID,'--test','--test-concurrency=1',...LINUX_TEST_FILES.map(p=>'/forge/'+p));
 return args;
}

export function verifyOwnedIdentity({inspection,imageId,runId,containerId}={}){
 data(inspection,'LINUX_INSPECTION');id(runId);
 ok(imageId===LINUX_IMAGE_ID&&inspection.Image===imageId,'LINUX_IMAGE_ID');
 ok(typeof containerId==='string'&&/^[a-f0-9]{64}$/.test(containerId)&&inspection.Id===containerId,'LINUX_CONTAINER_ID');
 ok(inspection.Name==='/'+containerName(runId),'LINUX_CONTAINER_NAME');
 data(inspection.Config,'LINUX_CONFIG');data(inspection.Config.Labels,'LINUX_LABELS');
 ok(inspection.Config.Labels[LINUX_OWNER_LABEL]===runId&&inspection.Config.Labels[LINUX_SCOPE_LABEL]==='generated-only','LINUX_OWNER_LABEL');
 return Object.freeze({containerId,name:containerName(runId),imageId,runId});
}
function expectedRows(mounts){
 ok(Array.isArray(mounts)&&mounts.length===5,'LINUX_EXPECTED_MOUNTS');
 return mounts.map((m,n)=>{exact(m,['Source','Destination','RW','Type','sha256'],'LINUX_EXPECTED_MOUNT');ok(m.Type==='bind'&&m.RW===false&&m.Destination==='/forge/'+LINUX_SOURCE_FILES[n],'LINUX_EXPECTED_MOUNT');const key=canonicalHost(m.Source),relative=LINUX_SOURCE_FILES[n];ok(!m.Source.replaceAll('\\','/').split('/').some(p=>p.toLowerCase()==='.git'),'LINUX_PRIVATE_MOUNT');ok(key.endsWith('/'+(key.startsWith('win:')?relative.toLowerCase():relative)),'LINUX_EXPECTED_SOURCE_FILE');digest(m.sha256);return m;});
}
function environment(value,mounts){
 ok(Array.isArray(value)&&value.length<=6,'LINUX_ENVIRONMENT');const map=Object.create(null),allowed=new Set([...Object.keys(LINUX_FIXED_ENVIRONMENT),'NODE_VERSION','YARN_VERSION',SOURCE_ENV]);
 for(const row of value){ok(typeof row==='string'&&row.length<=4096,'LINUX_ENVIRONMENT');const n=row.indexOf('=');ok(n>0,'LINUX_ENVIRONMENT');const key=row.slice(0,n);ok(allowed.has(key),'LINUX_ENV_ALLOWLIST');ok(!Object.hasOwn(map,key),'LINUX_ENV_DUPLICATE');map[key]=row.slice(n+1);}
 const expected={...LINUX_FIXED_ENVIRONMENT,NODE_VERSION:'20.20.0',YARN_VERSION:'1.22.22'};
 ok(Object.keys(map).length===Object.keys(expected).length+1,'LINUX_ENV_ALLOWLIST');
 for(const [key,v]of Object.entries(expected))ok(map[key]===v,'LINUX_ENV_ALLOWLIST');
 ok(typeof map[SOURCE_ENV]==='string','LINUX_SOURCE_BINDINGS');let parsed;
 try{parsed=JSON.parse(map[SOURCE_ENV]);}catch{ok(false,'LINUX_SOURCE_BINDINGS');}
 const rows=sourceRows(parsed);ok(JSON.stringify(rows)===map[SOURCE_ENV],'LINUX_SOURCE_BINDINGS_CANONICAL');
 for(let n=0;n<rows.length;n++)ok(rows[n].sha256===mounts[n].sha256,'LINUX_SOURCE_BINDING_DRIFT');
 return Object.freeze(rows);
}
function tmpfs(value){
 data(value,'LINUX_TMPFS');ok(Object.keys(value).length===1&&typeof value['/tmp']==='string','LINUX_TMPFS');
 const tokens=value['/tmp'].split(','),set=new Set(tokens);
 ok(set.size===tokens.length&&tokens.length===8,'LINUX_TMPFS');
 for(const t of ['rw','noexec','nosuid','nodev','uid=1000','gid=1000'])ok(set.has(t),'LINUX_TMPFS');
 ok(set.has('size=16m')||set.has('size=16777216'),'LINUX_TMPFS_SIZE');ok(set.has('mode=0700')||set.has('mode=700'),'LINUX_TMPFS_MODE');
}
export function verifyLinuxContainer({inspection,imageId,runId,expectedMounts}={}){
 data(inspection,'LINUX_INSPECTION');
 const expected=expectedRows(expectedMounts),identity=verifyOwnedIdentity({inspection,imageId,runId,containerId:inspection?.Id});
 const c=inspection.Config,h=data(inspection.HostConfig,'LINUX_HOST_CONFIG');
 ok(Object.keys(c.Labels).length===2,'LINUX_LABEL_ALLOWLIST');ok(c.Image===LINUX_IMAGE_ID,'LINUX_IMAGE_REFERENCE');
 ok(c.User==='1000:1000'&&c.WorkingDir==='/forge','LINUX_USER_OR_WORKDIR');
 stringArray(c.Entrypoint,['/usr/local/bin/node'],'LINUX_ENTRYPOINT');
 stringArray(c.Cmd,['--test','--test-concurrency=1',...LINUX_TEST_FILES.map(p=>'/forge/'+p)],'LINUX_COMMAND');
 ok(c.OpenStdin===false&&c.Tty===false,'LINUX_INTERACTIVE');ok(empty(c.Volumes)&&empty(c.ExposedPorts),'LINUX_IMAGE_MOUNTS_OR_PORTS');
 ok(h.Privileged===false&&h.ReadonlyRootfs===true&&h.NetworkMode==='none','LINUX_ISOLATION');
 ok(h.Memory===LINUX_MEMORY_BYTES&&h.MemorySwap===LINUX_MEMORY_BYTES&&h.NanoCpus===LINUX_NANO_CPUS&&h.PidsLimit===LINUX_PIDS_LIMIT,'LINUX_RESOURCE_LIMITS');
 ok((h.MemoryReservation??0)===0&&(h.CpuQuota??0)===0&&(h.CpuPeriod??0)===0,'LINUX_RESOURCE_OVERRIDE');
 stringArray(h.CapDrop,['ALL'],'LINUX_CAP_DROP');ok(empty(h.CapAdd),'LINUX_CAP_ADD');
 ok(Array.isArray(h.SecurityOpt)&&h.SecurityOpt.length===1&&['no-new-privileges:true','no-new-privileges'].includes(h.SecurityOpt[0]),'LINUX_SECURITY_OPTIONS');
 ok(h.CgroupnsMode==='private'&&['','private'].includes(h.IpcMode??'')&&['','private'].includes(h.PidMode??'')&&['','private'].includes(h.UTSMode??''),'LINUX_HOST_NAMESPACES');
 for(const k of ['Binds','VolumesFrom','Devices','DeviceRequests','DeviceCgroupRules','PortBindings','ExtraHosts'])ok(empty(h[k]),'LINUX_UNAPPROVED_HOST_BINDING');
 ok(h.PublishAllPorts===false,'LINUX_HOST_PORTS');tmpfs(h.Tmpfs);
 const network=data(inspection.NetworkSettings,'LINUX_NETWORK_SETTINGS');
 ok(empty(network.Ports),'LINUX_HOST_PORTS');data(network.Networks,'LINUX_NETWORK_SETTINGS');ok(Object.keys(network.Networks).length===0||Object.keys(network.Networks).length===1&&Object.hasOwn(network.Networks,'none'),'LINUX_NETWORK_ATTACHMENTS');
 ok(Array.isArray(inspection.Mounts),'LINUX_MOUNTS');
 const binds=[];let scratch=0;
 for(const m of inspection.Mounts){data(m,'LINUX_MOUNT');if(m.Type==='tmpfs'){scratch++;ok(scratch===1&&m.Destination==='/tmp'&&m.RW===true&&(!m.Source||m.Source==='tmpfs'),'LINUX_TMPFS_MOUNT');continue;}ok(m.Type==='bind','LINUX_MOUNT_TYPE');binds.push(m);}
 ok(binds.length===5,'LINUX_MOUNT_COUNT');const seen=new Set();
 for(const m of binds){ok(typeof m.Destination==='string'&&!seen.has(m.Destination),'LINUX_MOUNT_DUPLICATE');seen.add(m.Destination);const n=expected.findIndex(e=>e.Destination===m.Destination);ok(n>=0&&m.RW===false&&canonicalHost(m.Source)===canonicalHost(expected[n].Source),'LINUX_MOUNT_ADMISSION');ok(m.Propagation===undefined||m.Propagation===''||m.Propagation==='rprivate','LINUX_MOUNT_PROPAGATION');}
 const sourceBindings=environment(c.Env,expected);
 return Object.freeze({...identity,sourceBindings,generatedOnly:true,authenticInputRead:false,certified:false});
}

