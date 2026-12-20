# Bounded metadata-only Windows Job. Never authenticates or opens acquisition.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$receipt=[ordered]@{schema='forge.h444-er1.metadata-job.v1';status='HOLD';reason='METADATA_BINDING_OR_PROTOCOL_REJECTED';phase='INPUT';operationId=$null;requestSha256=$null;supervisorPid=$PID;nodePid=$null;workerCreated=$false;jobAssigned=$false;workerResumed=$false;nodeExitObserved=$false;nodeExitCode=$null;activeProcessesAtClose=$null;terminationVerified=$false;terminationObservedAt=$null;jobKillRequested=$false;deadlineReached=$false;resourcePressureObserved=$false;jobFlags=$null;jobMemoryBytes=$null;activeProcessLimit=$null;cpuRate=$null;logicalProcessors=$null;stdoutBytes=0;stderrBytes=0;stdoutSha256=$null;outputComplete=$false;maximumActiveProcessesObserved=0;childSummary=$null;finishedAt=$null;authenticInputRead=$false;automaticRetries=0;certified=$false}
$receipt.processIdsBeforeTermination=@();$job=$null;$node=$null;$outPump=$null;$errPump=$null;$config=$null;$natural=$false;$stdoutText=''
function Ensure($ok){if(-not $ok){throw 'METADATA_HOLD'}}
function Hash([byte[]]$bytes){$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
function SafeFile([string]$path,[long]$maximum){$full=[IO.Path]::GetFullPath($path);$i=Get-Item -LiteralPath $full -Force;Ensure (-not $i.PSIsContainer-and $i.Length-gt 0-and $i.Length-le $maximum-and (($i.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0));for($p=$i.Directory;$null-ne $p;$p=$p.Parent){Ensure (($p.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0)};return $full}
function RawPublic([string]$path,[string]$expected){$full=SafeFile $path 1048576;$b=[IO.File]::ReadAllBytes($full);Ensure ((Hash $b)-ceq $expected);try{return ([Text.UTF8Encoding]::new($false,$true).GetString($b)|ConvertFrom-Json)}finally{[Array]::Clear($b,0,$b.Length)}}
function Utc([string]$s){Ensure ($s-cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$');return [DateTimeOffset]::Parse($s,[Globalization.CultureInfo]::InvariantCulture)}
try{
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class H444MetadataMemory{[StructLayout(LayoutKind.Sequential)]sealed class S{public uint N=(uint)Marshal.SizeOf(typeof(S)),Load;public ulong Total,Available,TP,AP,TV,AV,AE;}[DllImport("kernel32.dll",SetLastError=true)]static extern bool GlobalMemoryStatusEx([In,Out]S s);public static ulong Available(){var s=new S();if(!GlobalMemoryStatusEx(s)||s.Total==0||s.Available>s.Total)throw new Exception();return s.Available;}}
'@
 function Memory([uint64]$minimum){if([H444MetadataMemory]::Available()-lt $minimum){$receipt.resourcePressureObserved=$true;throw 'METADATA_MEMORY'}}
 Memory 2147483648
 $stream=[Console]::OpenStandardInput();$buffer=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$inputEnd=[DateTimeOffset]::UtcNow.AddSeconds(10)
 try{while($true){$left=[int]($inputEnd-[DateTimeOffset]::UtcNow).TotalMilliseconds;Ensure ($left-gt 0);$read=$stream.ReadAsync($chunk,0,$chunk.Length);Ensure ($read.Wait($left));$n=$read.Result;if($n-eq 0){break};Ensure ($buffer.Length+$n-le 262144);$buffer.Write($chunk,0,$n)};$raw=$buffer.ToArray();$receipt.requestSha256=Hash $raw;$config=([Text.UTF8Encoding]::new($false,$true).GetString($raw)|ConvertFrom-Json)}finally{$buffer.Dispose();[Array]::Clear($chunk,0,$chunk.Length);if($null-ne $raw){[Array]::Clear($raw,0,$raw.Length)}}
 Ensure ($config.schema-ceq $receipt.schema-and $config.profile-cin @('inspection08-metadata','generated-metadata-fixture')-and $config.phase-cin @('collect','record'))
 Ensure ($config.operationId-cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$');$receipt.operationId=$config.operationId
 Ensure ($config.sourceRoot-ieq 'D:\nursery\nursery'-or $config.sourceRoot-ieq 'D:/nursery/nursery');$root=[IO.Path]::GetFullPath($config.sourceRoot)
 $start=Utc $config.window.notBefore;$stop=Utc $config.window.workStopsAt;$cleanup=Utc $config.window.cleanupNotAfter;$custody=Utc $config.window.custodyNotAfter;$issued=Utc $config.issuedAt
 $observedNow=[DateTimeOffset]::UtcNow
 Ensure ($start-le $issued-and $issued-le $observedNow-and $observedNow-lt $stop-and $stop-gt $start-and ($cleanup-$stop).TotalMilliseconds-eq 10000-and $cleanup-le $custody-and ($cleanup-$start).TotalMinutes-le 30)
 Ensure ($config.automaticRetries-eq 0-and $config.authenticInputRead-eq $false-and $config.certified-eq $false)
 Ensure ($config.limits.jobMemoryBytes-eq 1073741824-and $config.limits.activeProcesses-eq 4-and $config.limits.maximumLogicalCpus-eq 3-and $config.limits.jobFlags-eq 8712-and $config.limits.hostReserveBytes-eq 2147483648-and $config.limits.admissionBytes-eq 3221225472-and $config.limits.terminationMilliseconds-eq 10000-and $config.limits.maximumStdoutBytes-eq 65536-and $config.limits.maximumStderrBytes-eq 4096)
 $names=@{owner='h444-er1-inspection08-successor-owner-authorization.json';execution='h444-er1-inspection08-successor-execution-package.json';preflight='h444-er1-inspection08-successor-preflight.json';plan='h444-er1-inspection08-successor-issued-plan.json'}
 if($config.profile-ceq 'inspection08-metadata'){
  $public='C:\Users\Iam11\.codex\visualizations\2026\12\11\01a2664d-135c-7661-b437-4098433a12bc';$records=@{}
  foreach($k in @('owner','execution','preflight','plan')){Ensure ($config.expectedHashes.$k-cmatch '^[a-f0-9]{64}$');$leaf=$names[$k].Replace('.json','-'+$config.expectedHashes.$k+'.json');Ensure ($config.publicRecords.$k.path-ieq [IO.Path]::Combine($public,$leaf)-and $config.publicRecords.$k.sha256-ceq $config.expectedHashes.$k);$records[$k]=RawPublic $config.publicRecords.$k.path $config.publicRecords.$k.sha256}
  $owner=$records.owner;$execution=$records.execution;$plan=$records.plan;$review=$records.preflight
  Ensure ($owner.schema-ceq 'forge.h444-er1.inspection08.reformed-metadata-owner-authority.v1'-and $owner.owner-ceq 'Joe'-and $owner.approved-eq $true-and $config.executionPackageSha256-ceq $config.expectedHashes.execution)
  Ensure ($owner.originalPermissionPackageSha256-ceq '9e9145a33df7ca5e2560bb82c71afcdccabd29d2b9226ce339311f197acfc87f'-and $owner.sourceAccessAuthorityRenewed-eq $false-and $owner.maximumAudits-eq 1-and $owner.automaticRetries-eq 0)
  Ensure ($execution.schema-ceq 'forge.h444-er1.inspection08.reformed-metadata-package.v1'-and $execution.scopeSha256-ceq $owner.scopeSha256-and $execution.operationId-ceq $owner.operationId-and $execution.sourceAccessAuthorityRenewed-eq $false-and $execution.maximumAudits-eq 1-and $execution.automaticRetries-eq 0)
  if($owner.exactPackageSha256-ceq $config.expectedHashes.execution){Ensure ($null-eq $execution.replacementReview)}else{$r=$execution.replacementReview;Ensure ($null-ne $r-and $r.schema-ceq 'forge.h444-er1.inspection08.ordinary-replacement-review.v1'-and $r.reviewAgent-ceq '/root/final_stage_review'-and $r.classification-ceq 'ORDINARY_TOOLING_CORRECTION'-and $r.ownerApprovedPackageSha256-ceq $owner.exactPackageSha256-and $r.scopeSha256-ceq $owner.scopeSha256-and $r.currentBindingSha256-cmatch '^[a-f0-9]{64}$'-and $r.revisionOrdinal-ge 5-and $r.revisionOrdinal-le 12-and $r.authorityUnchanged-eq $true-and $r.safeguardsUnchanged-eq $true-and $r.acceptanceSemanticsUnchanged-eq $true)}
  Ensure ($plan.auditOperationId-ceq $config.operationId-and $plan.ownerAuthorizationSha256-ceq $config.expectedHashes.owner-and $plan.packageSha256-ceq $config.expectedHashes.execution-and $review.ownerAuthorizationSha256-ceq $config.expectedHashes.owner-and $review.planSha256-ceq $config.expectedHashes.plan-and $review.exactPackageSha256-ceq $config.expectedHashes.execution-and $review.verdict-ceq 'APPROVED_EXACT_REFORMED_METADATA_EXECUTABLE')
  Ensure ($review.reviewAgent-ceq '/root/final_stage_review'-and $review.closedReadMapReviewed-eq $true-and $review.explicitSuccessorAuthorityVerified-eq $true-and $plan.auditOperationId-cne $plan.originalOperationId-and $config.context.accountContextSha256-ceq $execution.scope.context.accountContextSha256-and $config.context.hostContextSha256-ceq $execution.scope.context.hostContextSha256)
  Ensure ((Utc $execution.custodyNotAfter)-eq $custody-and $execution.metadataNotAfter-ceq $owner.metadataNotAfter-and $execution.recordingNotAfter-ceq $owner.recordingNotAfter-and $custody-le (Utc '2026-12-21T02:23:21.0365844Z'))
  if($config.phase-ceq 'collect'){$expectedCleanup=Utc $plan.auditWindow.expiresAt;Ensure ($plan.schema-ceq 'forge.h444-er1.inspection08.reformed-metadata-issued-plan.v1'-and $start-eq (Utc $plan.auditWindow.notBefore)-and $expectedCleanup-le (Utc $execution.metadataNotAfter))}else{Ensure ($plan.schema-ceq 'forge.h444-er1.inspection08.reformed-metadata-recording-plan.v1'-and $plan.manualResumption-eq $true-and $plan.publicationAttemptOrdinal-ge 1-and $plan.publicationAttemptOrdinal-le 16);foreach($key in @('audit','review','terminal')){Ensure ($plan.sourceCollectionRef.$key-ceq $config.expectedHashes.$key)};$expectedCleanup=Utc $plan.auditWindow.expiresAt;if((Utc $execution.recordingNotAfter)-lt $expectedCleanup){$expectedCleanup=Utc $execution.recordingNotAfter};if($issued.AddMinutes(30)-lt $expectedCleanup){$expectedCleanup=$issued.AddMinutes(30)};if($custody-lt $expectedCleanup){$expectedCleanup=$custody};Ensure ($start-eq $issued-and $issued-ge (Utc $plan.auditWindow.notBefore))};Ensure ($cleanup-eq $expectedCleanup)
  Ensure ($config.auditorPath-ceq 'scripts/audit-h444-er1-inspection08-late-metadata.mjs');$argvNames=if($config.phase-ceq 'collect'){@('owner','execution','preflight','plan')}else{@('owner','execution','preflight','plan','audit','review','terminal')};$first=if($config.phase-ceq 'collect'){'--execute-successor'}else{'--publish-successor'};Ensure ($config.argv.Count-eq 1+2*$argvNames.Count-and $config.argv[0]-ceq $first);for($n=0;$n-lt $argvNames.Count;$n++){Ensure ($config.argv[1+2*$n]-ceq ('--'+$argvNames[$n]+'-sha256')-and $config.argv[2+2*$n]-ceq $config.expectedHashes.($argvNames[$n])-and $config.argv[2+2*$n]-cmatch '^[a-f0-9]{64}$')}
  Ensure ($config.programs.Count-eq $execution.programs.Count);for($n=0;$n-lt $config.programs.Count;$n++){Ensure ($config.programs[$n].path-ceq $execution.programs[$n].path-and $config.programs[$n].sha256-ceq $execution.programs[$n].sha256)}
 }else{
  Ensure ($config.phase-ceq 'collect'-and $config.auditorPath-cmatch '^\.git/forge-generated-tests/h444-metadata-job/[a-f0-9-]{36}/worker\.mjs$'-and $config.argv.Count-eq 2-and $config.argv[0]-ceq '--generated-metadata-fixture'-and $config.argv[1]-cin @('success','node-stall','helper-stall'))
  Ensure ($cleanup-$start-le [TimeSpan]::FromSeconds(40))
 }
 $nodePath='C:\Users\Iam11\AppData\Local\Volta\tools\image\node\20.20.0\node.exe';$psPath='C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe'
 Ensure ($config.runtimePins.node.absolutePath-ieq $nodePath-and $config.runtimePins.node.sha256-ceq 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0'-and $config.runtimePins.powershell.absolutePath-ieq $psPath-and $config.runtimePins.powershell.sha256-ceq '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961')
 Ensure ((Hash ([IO.File]::ReadAllBytes((SafeFile $nodePath 134217728))))-ceq $config.runtimePins.node.sha256);Ensure ((Hash ([IO.File]::ReadAllBytes((SafeFile $psPath 4194304))))-ceq $config.runtimePins.powershell.sha256)
 $programs=@{};$total=0;foreach($p in $config.programs){Ensure ($p.path-cmatch '^scripts/(?:lib/)?[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1|cs)$'-or ($config.profile-ceq 'generated-metadata-fixture'-and $p.path-ceq $config.auditorPath));Ensure (-not $programs.ContainsKey($p.path)-and $p.sha256-cmatch '^[a-f0-9]{64}$');$file=SafeFile ([IO.Path]::Combine($root,$p.path.Replace('/','\'))) 2097152;Ensure ($file.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase));$b=[IO.File]::ReadAllBytes($file);$total+=$b.Length;Ensure ($total-le 33554432-and (Hash $b)-ceq $p.sha256);[Array]::Clear($b,0,$b.Length);$programs[$p.path]=$file}
 Ensure ($programs.ContainsKey($config.auditorPath)-and $programs.ContainsKey('scripts/lib/h444-er1-metadata-supervisor.ps1')-and $programs.ContainsKey('scripts/lib/h444-er1-metadata-supervisor.mjs')-and [IO.Path]::GetFullPath($PSCommandPath)-ieq $programs['scripts/lib/h444-er1-metadata-supervisor.ps1'])
 if($config.profile-ceq 'generated-metadata-fixture'){Ensure ((Hash ([IO.File]::ReadAllBytes($programs[$config.auditorPath])))-ceq '8dfc347477a6b7acdeb934a9e7f00bc0d16bf9955aec76f6f4e7c9705b7a7ae1')}
 $q=$config.queryVerifier;Ensure ($q.schema-ceq 'forge.h444-er1.metadata-query-binding.v1'-and $q.buildId-cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
 Ensure ($q.source.path-ceq 'scripts/lib/h444-er1-metadata-kernel-query.cs'-and $q.builder.path-ceq 'scripts/lib/h444-er1-metadata-verifier.mjs');foreach($k in @('source','builder')){Ensure ($programs.ContainsKey($q.$k.path));$row=@($config.programs|Where-Object {$_.path-ceq $q.$k.path});Ensure ($row.Count-eq 1-and $row[0].sha256-ceq $q.$k.sha256)}
 $base='.git/forge-generated-tests/h444-metadata-verifier/'+$q.buildId;Ensure ($q.binary.path-ceq ($base+'/metadata-kernel-query.exe')-and $q.buildReceipt.path-ceq ($base+'/build-receipt.json')-and $q.binary.bytes-gt 0-and $q.binary.bytes-le 1048576-and $q.buildReceipt.bytes-gt 0-and $q.buildReceipt.bytes-le 65536)
 foreach($k in @('binary','buildReceipt')){$max=if($k-ceq 'binary'){1048576}else{65536};$f=SafeFile ([IO.Path]::Combine($root,$q.$k.path.Replace('/','\'))) $max;$b=[IO.File]::ReadAllBytes($f);try{Ensure ($b.Length-eq $q.$k.bytes-and (Hash $b)-ceq $q.$k.sha256)}finally{[Array]::Clear($b,0,$b.Length)}}
 $framework='C:/WINDOWS/Microsoft.NET/Framework64/v4.0.30319/';Ensure ($q.compiler.path-ceq ($framework+'csc.exe')-and $q.framework.Count-eq 3);$b=[IO.File]::ReadAllBytes((SafeFile $q.compiler.path 134217728));try{Ensure ((Hash $b)-ceq $q.compiler.sha256)}finally{[Array]::Clear($b,0,$b.Length)};$cp=$q.compiler.path+'.config';if($null-eq $q.compiler.configSha256){Ensure (-not [IO.File]::Exists($cp)-and -not [IO.Directory]::Exists($cp))}else{$b=[IO.File]::ReadAllBytes((SafeFile $cp 1048576));try{Ensure ((Hash $b)-ceq $q.compiler.configSha256)}finally{[Array]::Clear($b,0,$b.Length)}}
 $fn=@('clr.dll','mscorlib.dll','System.dll');for($n=0;$n-lt 3;$n++){Ensure ($q.framework[$n].path-ceq ($framework+$fn[$n]));$b=[IO.File]::ReadAllBytes((SafeFile $q.framework[$n].path 134217728));try{Ensure ((Hash $b)-ceq $q.framework[$n].sha256)}finally{[Array]::Clear($b,0,$b.Length)}}
 if($config.profile-ceq 'inspection08-metadata'){foreach($k in @('schema','buildId')){Ensure ($q.$k-ceq $execution.queryVerifier.$k)};foreach($k in @('source','builder','binary','compiler','buildReceipt')){foreach($f in @($q.$k.PSObject.Properties.Name)){Ensure ($q.$k.$f-ceq $execution.queryVerifier.$k.$f)}};for($n=0;$n-lt 3;$n++){Ensure ($q.framework[$n].path-ceq $execution.queryVerifier.framework[$n].path-and $q.framework[$n].sha256-ceq $execution.queryVerifier.framework[$n].sha256)}}
 Memory 3221225472;$receipt.phase='JOB_PREPARATION'
 Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
public sealed class H444BoundedPump {
 public volatile bool Ended,Overflow;private string digest;public string Digest{get{if(!Ended)throw new Exception();return digest;}}private long count;public long Count {get{return System.Threading.Interlocked.Read(ref count);}}private ConcurrentQueue<string> q=new ConcurrentQueue<string>();
 public H444BoundedPump(Stream s,int maximum){Task.Run(()=>{var hasher=System.Security.Cryptography.SHA256.Create();try{var b=new byte[512];var line=new MemoryStream();int n;
 while((n=s.Read(b,0,b.Length))>0){hasher.TransformBlock(b,0,n,b,0);System.Threading.Interlocked.Add(ref count,n);if(Count>maximum){Overflow=true;continue;}
 for(int i=0;i<n;i++){if(b[i]==10){var text=new UTF8Encoding(false,true).GetString(line.ToArray()).TrimEnd('\r');q.Enqueue(text);line.SetLength(0);}else{line.WriteByte(b[i]);if(line.Length>8192)Overflow=true;}}}
 if(line.Length!=0)Overflow=true;}catch{Overflow=true;}finally{try{hasher.TransformFinalBlock(new byte[0],0,0);digest=BitConverter.ToString(hasher.Hash).Replace("-","").ToLowerInvariant();}finally{hasher.Dispose();Ended=true;}}});}
 public string Next(){string v;return q.TryDequeue(out v)?v:null;}
}
public sealed class H444OwnedJob:IDisposable {
 [StructLayout(LayoutKind.Sequential)] struct Basic {public long ProcessTime,JobTime;public uint Flags;public UIntPtr MinWs,MaxWs;public uint ActiveLimit;public UIntPtr Affinity;public uint Priority,Scheduling;}
 [StructLayout(LayoutKind.Sequential)] struct Io {public ulong R,W,O,Rb,Wb,Ob;}
 [StructLayout(LayoutKind.Sequential)] struct Extended {public Basic Basic;public Io Io;public UIntPtr ProcessMemory,JobMemory,PeakProcess,PeakJob;}
 [StructLayout(LayoutKind.Sequential)] struct Accounting {public long U,K,UP,KP;public uint Faults,Total,Active,Terminated;}
 [StructLayout(LayoutKind.Sequential)] struct Cpu {public uint Flags,Rate;}
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a,string n);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr h,int c,IntPtr p,uint n);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr h,int c,IntPtr p,uint n,IntPtr r);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr h,IntPtr p);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr h,uint code);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 IntPtr handle;public readonly uint Rate;public H444OwnedJob(uint rate){Rate=rate;handle=CreateJobObject(IntPtr.Zero,null);if(handle==IntPtr.Zero)throw new Exception();
 try{var e=new Extended();e.Basic.Flags=0x2208;e.Basic.ActiveLimit=4;e.JobMemory=new UIntPtr(1073741824);Set(9,e);var c=new Cpu();c.Flags=5;c.Rate=rate;Set(15,c);
 var actual=Get<Extended>(9);var cpu=Get<Cpu>(15);if(actual.Basic.Flags!=0x2208||actual.Basic.ActiveLimit!=4||actual.JobMemory.ToUInt64()!=1073741824||cpu.Flags!=5||cpu.Rate!=rate)throw new Exception();}catch{Dispose();throw;}}
 void Set<T>(int c,T v){int n=Marshal.SizeOf(typeof(T));IntPtr p=Marshal.AllocHGlobal(n);try{Marshal.StructureToPtr(v,p,false);if(!SetInformationJobObject(handle,c,p,(uint)n))throw new Exception();}finally{Marshal.FreeHGlobal(p);}}
 T Get<T>(int c){int n=Marshal.SizeOf(typeof(T));IntPtr p=Marshal.AllocHGlobal(n);try{if(!QueryInformationJobObject(handle,c,p,(uint)n,IntPtr.Zero))throw new Exception();return (T)Marshal.PtrToStructure(p,typeof(T));}finally{Marshal.FreeHGlobal(p);}}
 public void Assign(IntPtr p){if(!AssignProcessToJobObject(handle,p))throw new Exception();}
 public uint Active(){return Get<Accounting>(1).Active;}
 public long[] Pids(){int n=8+IntPtr.Size*4;IntPtr p=Marshal.AllocHGlobal(n);try{if(!QueryInformationJobObject(handle,3,p,(uint)n,IntPtr.Zero))throw new Exception();int count=Marshal.ReadInt32(p,4);if(count<0||count>4)throw new Exception();long[] ids=new long[count];for(int i=0;i<count;i++)ids[i]=IntPtr.Size==8?Marshal.ReadInt64(p,8+i*8):Marshal.ReadInt32(p,8+i*4);return ids;}finally{Marshal.FreeHGlobal(p);}}
 public bool Kill(){return TerminateJobObject(handle,2);}
 public void Dispose(){if(handle!=IntPtr.Zero){CloseHandle(handle);handle=IntPtr.Zero;}}
}

// Console detachment does not grant Job breakaway. The worker remains suspended
// until assigned to the unchanged non-breakaway Job, with exactly three inherited pipes.
public sealed class H444SuspendedWorker:IDisposable {
 [StructLayout(LayoutKind.Sequential)] struct Security {public int Length;public IntPtr Descriptor;public int Inherit;}
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Startup {public uint Size;public string Reserved,Desktop,Title;public uint X,Y,XSize,YSize,XChars,YChars,Fill,Flags;public ushort Show,ReservedSize;public IntPtr ReservedBytes,Input,Output,Error;}
 [StructLayout(LayoutKind.Sequential)] struct StartupEx {public Startup Startup;public IntPtr Attributes;}
 [StructLayout(LayoutKind.Sequential)] struct ProcessInfo {public IntPtr Process,Thread;public uint ProcessId,ThreadId;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CreatePipe(out IntPtr read,out IntPtr write,ref Security security,uint size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetHandleInformation(IntPtr handle,uint mask,uint flags);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr key,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
 [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string application,StringBuilder command,IntPtr processSecurity,IntPtr threadSecurity,bool inherit,uint flags,IntPtr environment,string directory,ref StartupEx startup,out ProcessInfo process);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr process,uint milliseconds);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
 IntPtr process,thread,inputWrite,outputRead,errorRead;bool resumed;
 public bool Started{get;private set;} public uint Id{get;private set;} public IntPtr Handle{get{return process;}}
 public StreamWriter StandardInput{get;private set;}public StreamReader StandardOutput{get;private set;}public StreamReader StandardError{get;private set;}
 static void Close(ref IntPtr handle){if(handle!=IntPtr.Zero){CloseHandle(handle);handle=IntPtr.Zero;}}
 static FileStream Pipe(ref IntPtr handle,FileAccess access){var owner=new Microsoft.Win32.SafeHandles.SafeFileHandle(handle,true);handle=IntPtr.Zero;try{return new FileStream(owner,access,4096,false);}catch{owner.Dispose();throw;}}
 public bool StartSuspended(System.Diagnostics.ProcessStartInfo info){
  if(Started||info.UseShellExecute||!info.CreateNoWindow||!info.RedirectStandardInput||!info.RedirectStandardOutput||!info.RedirectStandardError||info.FileName.IndexOf('"')>=0)throw new Exception();
  IntPtr inputRead=IntPtr.Zero,outputWrite=IntPtr.Zero,errorWrite=IntPtr.Zero,attributes=IntPtr.Zero,handles=IntPtr.Zero,environment=IntPtr.Zero;bool initialized=false;
  try{
   var security=new Security();security.Length=Marshal.SizeOf(typeof(Security));security.Inherit=1;
   if(!CreatePipe(out inputRead,out inputWrite,ref security,0)||!CreatePipe(out outputRead,out outputWrite,ref security,0)||!CreatePipe(out errorRead,out errorWrite,ref security,0))throw new Exception();
   if(!SetHandleInformation(inputWrite,1,0)||!SetHandleInformation(outputRead,1,0)||!SetHandleInformation(errorRead,1,0))throw new Exception();
   IntPtr size=IntPtr.Zero;InitializeProcThreadAttributeList(IntPtr.Zero,1,0,ref size);if(size==IntPtr.Zero)throw new Exception();attributes=Marshal.AllocHGlobal(size);
   if(!InitializeProcThreadAttributeList(attributes,1,0,ref size))throw new Exception();initialized=true;handles=Marshal.AllocHGlobal(3*IntPtr.Size);
   Marshal.WriteIntPtr(handles,0,inputRead);Marshal.WriteIntPtr(handles,IntPtr.Size,outputWrite);Marshal.WriteIntPtr(handles,2*IntPtr.Size,errorWrite);
   if(!UpdateProcThreadAttribute(attributes,0,new IntPtr(0x00020002),handles,new IntPtr(3*IntPtr.Size),IntPtr.Zero,IntPtr.Zero))throw new Exception();
   var entries=new System.Collections.Generic.SortedDictionary<string,string>(StringComparer.OrdinalIgnoreCase);var allowed=new System.Collections.Generic.HashSet<string>(new string[]{"SystemRoot","WINDIR","USERPROFILE","APPDATA","LOCALAPPDATA","TEMP","TMP","PATH"},StringComparer.OrdinalIgnoreCase);
   foreach(string key in info.EnvironmentVariables.Keys){string value=info.EnvironmentVariables[key];if(!allowed.Contains(key)||key.IndexOf('=')>=0||key.IndexOf('\0')>=0||value==null||value.IndexOf('\0')>=0)throw new Exception();entries.Add(key,value);}
   var block=new StringBuilder();foreach(var item in entries){block.Append(item.Key).Append('=').Append(item.Value).Append('\0');}block.Append('\0');if(block.Length>65536)throw new Exception();environment=Marshal.StringToHGlobalUni(block.ToString());
   var startup=new StartupEx();startup.Startup.Size=(uint)Marshal.SizeOf(typeof(StartupEx));startup.Startup.Flags=0x100;startup.Startup.Input=inputRead;startup.Startup.Output=outputWrite;startup.Startup.Error=errorWrite;startup.Attributes=attributes;ProcessInfo created;
   // CREATE_SUSPENDED | DETACHED_PROCESS | CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT.
   const uint creationFlags=0x0008040C;
   if(!CreateProcess(info.FileName,new StringBuilder("\""+info.FileName+"\" "+info.Arguments),IntPtr.Zero,IntPtr.Zero,true,creationFlags,environment,info.WorkingDirectory,ref startup,out created))throw new Exception();
   process=created.Process;thread=created.Thread;Id=created.ProcessId;Started=true;
   var input=Pipe(ref inputWrite,FileAccess.Write);try{StandardInput=new StreamWriter(input,new UTF8Encoding(false));}catch{input.Dispose();throw;}
   var output=Pipe(ref outputRead,FileAccess.Read);try{StandardOutput=new StreamReader(output,new UTF8Encoding(false,true));}catch{output.Dispose();throw;}
   var error=Pipe(ref errorRead,FileAccess.Read);try{StandardError=new StreamReader(error,new UTF8Encoding(false,true));}catch{error.Dispose();throw;}
   return true;
  }catch{if(!Started)Dispose();throw;}
  finally{Close(ref inputRead);Close(ref outputWrite);Close(ref errorWrite);if(initialized)DeleteProcThreadAttributeList(attributes);if(attributes!=IntPtr.Zero)Marshal.FreeHGlobal(attributes);if(handles!=IntPtr.Zero)Marshal.FreeHGlobal(handles);if(environment!=IntPtr.Zero)Marshal.FreeHGlobal(environment);}
 }
 public bool Resume(){if(!Started||resumed||ResumeThread(thread)!=1)throw new Exception();resumed=true;Close(ref thread);return true;}
 public bool WaitForExit(int milliseconds){if(!Started||milliseconds<0)throw new Exception();uint result=WaitForSingleObject(process,(uint)milliseconds);if(result==uint.MaxValue)throw new Exception();return result==0;}
 public bool HasExited{get{return WaitForExit(0);}}public int ExitCode{get{uint value;if(!GetExitCodeProcess(process,out value))throw new Exception();return unchecked((int)value);}}
 public void Kill(){if(Started&&!TerminateProcess(process,2))throw new Exception();}
 public void Dispose(){try{if(StandardInput!=null)StandardInput.Dispose();}finally{try{if(StandardOutput!=null)StandardOutput.Dispose();}finally{try{if(StandardError!=null)StandardError.Dispose();}finally{Close(ref inputWrite);Close(ref outputRead);Close(ref errorRead);Close(ref thread);Close(ref process);}}}}
}
'@
 $logical=[Environment]::ProcessorCount;$rate=[uint32][Math]::Min(10000,[Math]::Floor(30000/$logical));Ensure ($rate-ge 1);Memory 3221225472
 $job=[H444OwnedJob]::new($rate);$receipt.jobFlags=8712;$receipt.jobMemoryBytes=1073741824;$receipt.activeProcessLimit=4;$receipt.cpuRate=$rate;$receipt.logicalProcessors=$logical
 Ensure ([DateTimeOffset]::UtcNow-lt $stop);$info=New-Object Diagnostics.ProcessStartInfo;$info.FileName=$nodePath;$entry=$programs[$config.auditorPath];Ensure ($entry-notmatch '"');$info.Arguments='"'+$entry+'"';foreach($a in $config.argv){Ensure ($a-is [string]-and $a-cmatch '^[-a-z0-9]+$');$info.Arguments+=' "'+$a+'"'};$info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true;$info.WorkingDirectory=$root;$info.EnvironmentVariables.Clear();foreach($k in @('SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP')){$v=[Environment]::GetEnvironmentVariable($k);if($null-ne $v){$info.EnvironmentVariables[$k]=$v}};$info.EnvironmentVariables['PATH']='C:\WINDOWS\System32'
 $node=[H444SuspendedWorker]::new();try{Ensure ($node.StartSuspended($info))}finally{if($node.Started){$receipt.workerCreated=$true;$receipt.nodePid=$node.Id}};$job.Assign($node.Handle);$receipt.jobAssigned=$true;$outPump=[H444BoundedPump]::new($node.StandardOutput.BaseStream,65536);$errPump=[H444BoundedPump]::new($node.StandardError.BaseStream,4096);Ensure ($node.Resume());$receipt.workerResumed=$true;$receipt.phase='GATED'
 $frame=@{schema='forge.h444-er1.metadata-parent-frame.v1';supervisorPid=$PID;nodePid=[int]$node.Id;requestSha256=$receipt.requestSha256;request=$config}|ConvertTo-Json -Compress -Depth 30;$left=[int][Math]::Min(5000,($stop-[DateTimeOffset]::UtcNow).TotalMilliseconds);Ensure ($left-gt 0);$write=$node.StandardInput.WriteLineAsync($frame);Ensure ($write.Wait($left));$node.StandardInput.Close()
 while($true){if([DateTimeOffset]::UtcNow-ge $stop){$receipt.deadlineReached=$true;throw 'METADATA_DEADLINE'};Memory 2147483648;Ensure (-not $outPump.Overflow-and -not $errPump.Overflow-and $errPump.Count-eq 0);$receipt.maximumActiveProcessesObserved=[Math]::Max($receipt.maximumActiveProcessesObserved,$job.Active());$line=$outPump.Next();if($null-ne $line){Ensure ($stdoutText.Length-eq 0);$stdoutText=$line;$summary=$line|ConvertFrom-Json;Ensure ($summary.schema-ceq 'forge.h444-er1.metadata-child-summary.v1'-and $summary.status-cin @('COLLECTED','PUBLISHED','HOLD','FIXTURE_BLOCKED')-and $summary.phase-ceq $config.phase-and $summary.auditOperationId-ceq $config.operationId-and $summary.authenticInputRead-eq $false-and $summary.certified-eq $false);$summaryKeys=@('schema','status','phase','auditOperationId','recordSha256','authenticInputRead','certified');Ensure (@($summary.PSObject.Properties.Name).Count-eq 7);foreach($key in @($summary.PSObject.Properties.Name)){Ensure ($key-cin $summaryKeys)};Ensure ($summary.authenticInputRead-is [bool]-and $summary.certified-is [bool]-and ($null-eq $summary.recordSha256-or $summary.recordSha256-cmatch '^[a-f0-9]{64}$'));$receipt.childSummary=$summary};if($node.HasExited-and $outPump.Ended){break};Start-Sleep -Milliseconds 10}
 Ensure ($node.ExitCode-eq 0-and $null-ne $receipt.childSummary-and $receipt.childSummary.status-cin @('COLLECTED','PUBLISHED')-and $job.Active()-eq 0-and $errPump.Ended);$natural=$true;$receipt.reason='NATURAL_CLOSE'
}catch{$receipt.status='HOLD';$receipt.reason=if($receipt.deadlineReached){'METADATA_DEADLINE_REACHED'}elseif($receipt.resourcePressureObserved){'RESOURCE_PRESSURE'}else{'METADATA_BINDING_OR_PROTOCOL_REJECTED'}}
finally{
 if($null-ne $job-and $receipt.jobAssigned){try{$receipt.processIdsBeforeTermination=@($job.Pids())}catch{}}
 
 if($null-ne $node-and $receipt.workerCreated){if(-not $natural){if($null-ne $job-and $receipt.jobAssigned){$receipt.jobKillRequested=$true;try{[void]$job.Kill()}catch{}}else{try{$node.Kill()}catch{}}};$end=[DateTimeOffset]::UtcNow.AddSeconds(10);if($null-ne $config){try{$absolute=Utc $config.window.cleanupNotAfter;if($absolute-lt $end){$end=$absolute}}catch{}};$closed=$false;$zero=$false;do{try{$closed=$node.WaitForExit(20)}catch{};try{if($null-ne $job-and $receipt.jobAssigned){$receipt.activeProcessesAtClose=$job.Active();$zero=($receipt.activeProcessesAtClose-eq 0)}}catch{};if($closed-and $zero){if($null-eq $receipt.terminationObservedAt){$receipt.terminationObservedAt=[DateTime]::UtcNow.ToString('o')};if($outPump.Ended-and $errPump.Ended){break}};Start-Sleep -Milliseconds 10}while([DateTimeOffset]::UtcNow-lt $end);$receipt.nodeExitObserved=$closed;if($closed){try{$receipt.nodeExitCode=$node.ExitCode}catch{}};$receipt.terminationVerified=($closed-and $zero-and $receipt.jobAssigned);if(-not $receipt.terminationVerified){$receipt.reason='METADATA_CLOSURE_UNVERIFIED'}elseif($natural){$receipt.status='COMPLETED'};try{$node.Dispose()}catch{}}
 if($null-ne $job){try{$job.Dispose()}catch{}};if($null-ne $outPump){$receipt.stdoutBytes=$outPump.Count;if($outPump.Ended){$receipt.stdoutSha256=$outPump.Digest}};if($null-ne $errPump){$receipt.stderrBytes=$errPump.Count};$receipt.outputComplete=($null-ne $outPump-and $outPump.Ended-and $null-ne $errPump-and $errPump.Ended);$receipt.finishedAt=[DateTime]::UtcNow.ToString('o')
}
[Console]::Out.WriteLine(($receipt|ConvertTo-Json -Compress -Depth 12))
