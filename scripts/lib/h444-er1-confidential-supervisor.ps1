# Dedicated, private-stdin Windows Job supervisor. No accepted-input paths are
# read here. No system configuration, credentials, logging or dump policy changes.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$receipt = [ordered]@{schema='forge.h444-er1-confidential-job.v1';status='HOLD';reason='PRE_GATE_REJECTED';phase='INPUT';workerCreated=$false;jobAssigned=$false;gateOpened=$false;workerExitObserved=$false;activeProcessesAtClose=$null;terminationVerified=$false;restored=$false;certified=$false;automaticRetries=0}
$job=$null;$child=$null;$outPump=$null;$errPump=$null;$result=$null;$natural=$false;$config=$null
$receipt.deadlineReached=$false;$receipt.stdoutOverflowObserved=$false;$receipt.stdoutBytesObserved=0;$receipt.stderrBytesObserved=0
$receipt.drainCheckCount=0;$receipt.maximumDrainActiveProcessesObserved=0;$receipt.orphanActiveProcessesObserved=$null;$receipt.publicResultRejected=$false;$receipt.jobKillRequested=$false
function Ensure($condition) { if (-not $condition) { throw 'CONFIDENTIAL_POLICY_REJECTED' } }
function RequireHostReserve {
  $available=[H444HostMemory]::Available();Ensure ($available -ge [uint64]2147483648)
  $available
}
function ValidatePublicResult($value) {
  Ensure ($null -ne $value)
  $allowed=@('schema','status','reason','evidenceKind','encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes','complete','restored','certified','plaintextPublished','automaticRetries','terminationVerified','encryptedPublication')
  foreach($p in $value.PSObject.Properties){Ensure ($p.Name -cin $allowed)}
  Ensure ($value.schema -is [string] -and $value.schema -cin @('forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-synthetic-confidential-worker.v1','forge.h444-er1-confidential-worker.v1'))
  Ensure ($value.status -is [string] -and $value.status -cin @('INSPECTED_WITH_EXPLICIT_HOLDS','HOLD','SYNTHETIC_ONLY'))
  Ensure ($value.restored -is [bool] -and $value.restored -eq $false -and $value.certified -is [bool] -and $value.certified -eq $false -and ($value.automaticRetries -is [int] -or $value.automaticRetries -is [long]) -and $value.automaticRetries -eq 0)
  foreach($p in $value.PSObject.Properties){
    switch -CaseSensitive ($p.Name) {
      'reason' {Ensure ($p.Value -is [string] -and $p.Value -cin @('INSPECTION_OR_SAFEGUARD_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED','WORKER_BINDING_OR_PREREQUISITE_REJECTED'))}
      'evidenceKind' {Ensure ($p.Value -is [string] -and $p.Value -cin @('accepted-read-only','synthetic-offline'))}
      'encryptedInventorySha256' {Ensure ($p.Value -is [string] -and $p.Value -cmatch '^[a-f0-9]{64}$')}
      {$_ -cin @('foreignKeyCount','projectionCount')} {Ensure (($p.Value -is [int] -or $p.Value -is [long]) -and $p.Value -ge 0 -and $p.Value -le 1000000)}
      'holdCodes' {Ensure ($p.Value -is [Array] -and $p.Value.Count -le 64);foreach($code in $p.Value){Ensure ($code -is [string] -and $code -cmatch '^[-A-Z0-9_]{1,100}$')}}
      {$_ -cin @('complete','plaintextPublished')} {Ensure ($p.Value -is [bool] -and $p.Value -eq $false)}
      'terminationVerified' {Ensure ($p.Value -is [bool])}
      'encryptedPublication' {Ensure ($p.Value -is [string] -and $p.Value -cin @('MAY_HAVE_OCCURRED','NOT_STARTED'))}
    }
  }
  Ensure ([Text.Encoding]::UTF8.GetByteCount(($value|ConvertTo-Json -Depth 6 -Compress)) -le 4096)
}
function FileHash([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
function SafeFile([string]$path) {
  Ensure ($path -cmatch '^[A-Za-z]:[\\/][^\r\n\x00]+$')
  $full=[IO.Path]::GetFullPath($path);$item=Get-Item -LiteralPath $full -Force
  Ensure (-not $item.PSIsContainer)
  Ensure (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)
  for($cursor=$item.Directory;$null -ne $cursor;$cursor=$cursor.Parent){Ensure (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)}
  $full
}
try {
  # Observe the Windows host directly, never Docker's guest memory or payload flags.
  Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class H444HostMemory {
 [StructLayout(LayoutKind.Sequential)] sealed class Status {public uint Length=(uint)Marshal.SizeOf(typeof(Status)),Load;public ulong TotalPhysical,AvailablePhysical,TotalPage,AvailablePage,TotalVirtual,AvailableVirtual,AvailableExtended;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GlobalMemoryStatusEx([In,Out] Status s);
 public static ulong Available(){var s=new Status();if(!GlobalMemoryStatusEx(s)||s.TotalPhysical==0||s.AvailablePhysical>s.TotalPhysical)throw new Exception();return s.AvailablePhysical;}
}
'@
  $receipt.hostReserveBytes=2147483648;$receipt.initialHostAvailableBytes=RequireHostReserve
  # Bounded stream read avoids an unbounded ReadToEnd before validation.
  $inputStream=[Console]::OpenStandardInput();$inputBytes=New-Object IO.MemoryStream;$inputChunk=New-Object byte[] 4096;$inputDeadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
  while($true){$remaining=[int]($inputDeadline-[DateTimeOffset]::UtcNow).TotalMilliseconds;Ensure ($remaining -gt 0);$task=$inputStream.ReadAsync($inputChunk,0,$inputChunk.Length);Ensure ($task.Wait($remaining));$n=$task.Result;if($n -eq 0){break};Ensure ($inputBytes.Length+$n -le 524288);$inputBytes.Write($inputChunk,0,$n)}
  try{$decoder=New-Object Text.UTF8Encoding($false,$true);$config=$decoder.GetString($inputBytes.ToArray()) | ConvertFrom-Json}finally{$inputBytes.Dispose();[Array]::Clear($inputChunk,0,$inputChunk.Length)}
  $receipt.phase='CONFIG'
  Ensure ($config.schema -eq $receipt.schema -and $config.candidate -eq '2205f33d080581bea019728b64e63358b2a769f3')
  Ensure ($config.operationId -cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
  Ensure ($config.maximumAttempts -eq 1 -and $config.automaticRetries -eq 0)
  foreach($key in @('packageSha256','independentReviewSha256','programClosureSha256','moduleGraphProofSha256')){Ensure ($config.$key -cmatch '^[a-f0-9]{64}$')}
  $receipt.operationId=$config.operationId;$receipt.candidate=$config.candidate;$receipt.programClosureSha256=$config.programClosureSha256
  foreach($key in @('notBefore','dispatchBefore','expiresAt')){Ensure ($config.window.$key -cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$')}
  $start=[DateTimeOffset]::Parse($config.window.notBefore);$cutoff=[DateTimeOffset]::Parse($config.window.dispatchBefore);$expires=[DateTimeOffset]::Parse($config.window.expiresAt)
  Ensure ($cutoff -gt $start -and ($cutoff-$start).TotalMinutes -le 25 -and ($expires-$start).TotalMinutes -le 30 -and ($expires-$cutoff).TotalMinutes -ge 5)
  Ensure ([DateTimeOffset]::UtcNow -ge $start -and [DateTimeOffset]::UtcNow -lt $cutoff)
  Ensure ($config.limits.memoryBytes -eq 1073741824 -and $config.limits.activeProcesses -eq 4 -and $config.limits.maximumLogicalCpus -eq 3)
  Ensure ($config.sourceRoot -cmatch '^[A-Za-z]:[\\/][^\r\n\x00]+$')
  $root=[IO.Path]::GetFullPath($config.sourceRoot).TrimEnd('\','/')
  Ensure (Test-Path -LiteralPath $root -PathType Container)
  $receipt.phase='SOURCE_VERIFICATION'
  $typescriptTool='node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js'
  $resources=@($typescriptTool,'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json','docs/database/certification/storage-full-tail-446.json','docs/database/proposals/h444-quench-public-execute-observation.sql','docs/database/proposals/h444-temporary-role-create.sql','docs/database/proposals/h444-temporary-role-cleanup.sql','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql','supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql')
  $programs=@{};$programBytes=0;foreach($p in $config.programs){
    Ensure ($p.path -is [string] -and ($p.path -cmatch '^scripts/lib/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$' -or $p.path -cin $resources) -and $p.sha256 -cmatch '^[a-f0-9]{64}$' -and -not $programs.ContainsKey($p.path))
    $full=SafeFile ([IO.Path]::Combine($root,$p.path.Replace('/','\')));Ensure ($full.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase))
    $size=(Get-Item -LiteralPath $full -Force).Length;$maximum=if($p.path -ceq $typescriptTool){16777216}else{2097152};Ensure ($size -gt 0 -and $size -le $maximum);$programBytes+=$size;Ensure ($programBytes -le 33554432)
    Ensure ((FileHash $full) -ceq $p.sha256);$programs[$p.path]=$full
  }
  $closureEntries=@($config.programs|Sort-Object -Property path|ForEach-Object {([ordered]@{path=$_.path;sha256=$_.sha256}|ConvertTo-Json -Compress)})
  $closureBytes=[Text.Encoding]::UTF8.GetBytes('['+($closureEntries -join ',')+']');$closureHasher=[Security.Cryptography.SHA256]::Create()
  try{$actualClosure=([BitConverter]::ToString($closureHasher.ComputeHash($closureBytes))).Replace('-','').ToLowerInvariant()}finally{$closureHasher.Dispose()}
  Ensure ($actualClosure -ceq $config.programClosureSha256)
  foreach($key in @('node','bootstrap','supervisor','processor')){Ensure ($config.executables.$key.sha256 -cmatch '^[a-f0-9]{64}$');$full=SafeFile $config.executables.$key.absolutePath;Ensure ((FileHash $full) -ceq $config.executables.$key.sha256)}
  Ensure ($config.executables.node.sha256 -ceq 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0')
  Ensure ($config.executables.bootstrap.path -ceq 'scripts/lib/h444-er1-confidential-worker.mjs' -and $config.executables.supervisor.path -ceq 'scripts/lib/h444-er1-confidential-supervisor.ps1')
  Ensure ([IO.Path]::GetFullPath($PSCommandPath) -ieq [IO.Path]::GetFullPath($config.executables.supervisor.absolutePath))
  foreach($key in @('bootstrap','supervisor','processor')){Ensure ($programs.ContainsKey($config.executables.$key.path));Ensure ([IO.Path]::GetFullPath($config.executables.$key.absolutePath) -ieq $programs[$config.executables.$key.path])}
  if($config.evidenceKind -eq 'accepted-read-only'){Ensure ($config.executables.processor.path -ceq 'scripts/lib/h444-er1-confidential-inspection-worker.mjs')}
  else {Ensure ($config.evidenceKind -eq 'synthetic-offline' -and $config.executables.processor.path -ceq 'scripts/lib/h444-er1-confidential-synthetic-worker.mjs')}
  $receipt.phase='PUBLIC_JOB_COMPILATION'
  Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
public sealed class H444BoundedPump {
 public volatile bool Ended,Overflow;private long count;public long Count {get{return System.Threading.Interlocked.Read(ref count);}}private ConcurrentQueue<string> q=new ConcurrentQueue<string>();
 public H444BoundedPump(Stream s,int maximum){Task.Run(()=>{try{var b=new byte[512];var line=new MemoryStream();int n;
 while((n=s.Read(b,0,b.Length))>0){System.Threading.Interlocked.Add(ref count,n);if(Count>maximum){Overflow=true;continue;}
 for(int i=0;i<n;i++){if(b[i]==10){var text=new UTF8Encoding(false,true).GetString(line.ToArray()).TrimEnd('\r');q.Enqueue(text);line.SetLength(0);}else{line.WriteByte(b[i]);if(line.Length>8192)Overflow=true;}}}
 if(line.Length!=0)Overflow=true;}catch{Overflow=true;}finally{Ended=true;}});}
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
'@
  $logical=[Environment]::ProcessorCount;$rate=[uint32][Math]::Min(10000,[Math]::Floor(30000/$logical));Ensure ($rate -ge 1)
  $receipt.precreationHostAvailableBytes=RequireHostReserve
  $job=[H444OwnedJob]::new($rate);$receipt.phase='JOB_CREATED'
  $receipt.logicalProcessors=$logical;$receipt.cpuRate=$rate;$receipt.jobFlags=0x2208;$receipt.jobMemoryLimit=1073741824;$receipt.jobProcessLimit=4
  $info=New-Object Diagnostics.ProcessStartInfo;$info.FileName=$config.executables.node.absolutePath
  Ensure ($config.executables.bootstrap.absolutePath -notmatch '"')
  $info.Arguments='"'+$config.executables.bootstrap.absolutePath+'"';$info.UseShellExecute=$false;$info.CreateNoWindow=$true
  $info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true;$info.WorkingDirectory=$root
  $info.EnvironmentVariables.Clear()
  foreach($k in @('SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP')){$v=[Environment]::GetEnvironmentVariable($k);if($null -ne $v){$info.EnvironmentVariables[$k]=$v}}
  $info.EnvironmentVariables['PATH']=[IO.Path]::GetDirectoryName($info.FileName)+';'+$env:SystemRoot+'\System32;'+$env:SystemRoot+'\System32\WindowsPowerShell\v1.0'
  $receipt.preworkerHostAvailableBytes=RequireHostReserve
  $receipt.phase='WORKER_STARTING';$child=New-Object Diagnostics.Process;$child.StartInfo=$info;Ensure ($child.Start());$receipt.workerCreated=$true;$receipt.workerPid=$child.Id;$receipt.phase='WORKER_STARTED'
  $outPump=[H444BoundedPump]::new($child.StandardOutput.BaseStream,65536);$errPump=[H444BoundedPump]::new($child.StandardError.BaseStream,4096)
  function SendPrivate([string]$line) {
    Ensure ([Text.Encoding]::UTF8.GetByteCount($line) -le 524288)
    $remaining=[int][Math]::Min(5000,($cutoff-[DateTimeOffset]::UtcNow).TotalMilliseconds);Ensure ($remaining -gt 0)
    $write=$child.StandardInput.WriteLineAsync($line);Ensure ($write.Wait($remaining))
    $remaining=[int][Math]::Min(5000,($cutoff-[DateTimeOffset]::UtcNow).TotalMilliseconds);Ensure ($remaining -gt 0)
    $flush=$child.StandardInput.FlushAsync();Ensure ($flush.Wait($remaining))
  }
  # The reviewed bootstrap can only send READY/wait until assignment succeeds.
  $job.Assign($child.Handle);$receipt.jobAssigned=$true;$receipt.phase='JOB_ASSIGNED'
  $ready=$false;$gateDeadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
  while(-not $ready){Ensure ([DateTimeOffset]::UtcNow -lt $gateDeadline -and [DateTimeOffset]::UtcNow -lt $cutoff -and -not $child.HasExited -and -not $outPump.Overflow -and $errPump.Count -eq 0);$line=$outPump.Next();if($null -ne $line){$event=$line|ConvertFrom-Json;Ensure ($event.type -ceq 'READY' -and $event.schema -ceq $receipt.schema);$ready=$true}else{Start-Sleep -Milliseconds 10}}
  $pids=@($job.Pids());Ensure ($job.Active() -eq 1 -and $pids.Count -eq 1 -and $pids[0] -eq $child.Id);$receipt.phase='READY'
  $gateBinding=@{jobAssignedBeforeImport=$true;nonBreakawayJob=$true;sourceRoot=$root;programClosureSha256=$config.programClosureSha256;packageSha256=$config.packageSha256;independentReviewSha256=$config.independentReviewSha256;moduleGraphProofSha256=$config.moduleGraphProofSha256}
  if($config.evidenceKind -eq 'accepted-read-only'){$gateBinding.outputDirectory=$config.payload.outputDirectory}
  $packet=@{type='OPEN_GATE';schema=$receipt.schema;processor=$config.executables.processor;payload=$config.payload;binding=$gateBinding}|ConvertTo-Json -Depth 60 -Compress
  SendPrivate $packet;$receipt.gateOpened=$true;$receipt.phase='GATED'
  $lastSequence=0
  while($true){
    if([DateTimeOffset]::UtcNow -ge $cutoff){$receipt.deadlineReached=$true;throw 'DISPATCH_DEADLINE_REACHED'}
    Ensure (-not $outPump.Overflow -and -not $errPump.Overflow -and $errPump.Count -eq 0)
    $line=$outPump.Next()
    if($null -ne $line){
      $event=$line|ConvertFrom-Json
      if($event.type -ceq 'DRAIN_CHECK'){
        Ensure ($null -eq $result)
        Ensure ($event.sequence -eq $lastSequence+1 -and $event.sequence -le 16);$lastSequence=$event.sequence
        $ids=@($job.Pids());$active=$job.Active();$receipt.drainCheckCount++;$receipt.maximumDrainActiveProcessesObserved=[Math]::Max($receipt.maximumDrainActiveProcessesObserved,$active)
        Ensure ($active -eq 1 -and $ids.Count -eq 1 -and $ids[0] -eq $child.Id)
        $observation=@{operationId=$config.operationId;workerPid=$child.Id;sequence=$lastSequence;activeProcesses=$active;processIds=$ids;observedAt=[DateTimeOffset]::UtcNow.ToString('o')}
        $bytes=[Text.Encoding]::UTF8.GetBytes(($observation|ConvertTo-Json -Compress));$hasher=[Security.Cryptography.SHA256]::Create();try{$digest=([BitConverter]::ToString($hasher.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose();[Array]::Clear($bytes,0,$bytes.Length)}
        $reply=@{type='DRAIN_RECEIPT';sequence=$lastSequence;receipt=@{scope='all-owned-confidential-children';allClosed=$true;observation='actual-close';sha256=$digest}}|ConvertTo-Json -Depth 10 -Compress
        SendPrivate $reply
      }elseif($event.type -ceq 'RESULT'){Ensure ($null -eq $result);try{ValidatePublicResult $event.result}catch{$receipt.publicResultRejected=$true;throw};$result=$event.result;$receipt.phase='PUBLIC_RESULT'}
      else {throw 'PRIVATE_PROTOCOL_REJECTED'}
    }elseif($child.HasExited -and $outPump.Ended){break}else{Start-Sleep -Milliseconds 10}
  }
  Ensure ($child.WaitForExit(1000) -and $child.ExitCode -eq 0 -and $null -ne $result -and $errPump.Ended -and $errPump.Count -eq 0 -and -not $outPump.Overflow)
  Ensure ($result.restored -eq $false -and $result.certified -eq $false -and $result.automaticRetries -eq 0)
  # A naturally closed worker with a surviving descendant is a fault. Terminate
  # the owned Job and prove zero BEFORE disposing the accounting handle.
  $receipt.orphanActiveProcessesObserved=$job.Active();Ensure ($receipt.orphanActiveProcessesObserved -eq 0)
  $natural=$true;$receipt.reason='NATURAL_CLOSE';$receipt.phase='NATURAL_CLOSE'
}catch { $receipt.status='HOLD';$receipt.reason='CONFIDENTIAL_EXECUTION_REJECTED' }
finally {
  if($null -ne $outPump){$receipt.stdoutOverflowObserved=$outPump.Overflow;$receipt.stdoutBytesObserved=$outPump.Count}
  if($null -ne $errPump){$receipt.stderrBytesObserved=$errPump.Count}
  if($null -ne $child -and $receipt.workerCreated){
    if(-not $natural){if($null -ne $job -and $receipt.jobAssigned){$receipt.jobKillRequested=$true;try{[void]$job.Kill()}catch{}}else{try{if(-not $child.HasExited){$child.Kill()}}catch{}}}
    # Bounded cleanup reserve, actual observations only. No claim from kill/close.
    $cleanupUntil=[DateTimeOffset]::UtcNow.AddSeconds(10);if($null -ne $config){try{$absolute=[DateTimeOffset]::Parse($config.window.expiresAt);if($absolute -lt $cleanupUntil){$cleanupUntil=$absolute}}catch{}}
    $closed=$false;$zero=$false
    do {try{$closed=$child.WaitForExit(20)}catch{};try{if($null -ne $job -and $receipt.jobAssigned){$zero=($job.Active() -eq 0);$receipt.activeProcessesAtClose=$job.Active()}}catch{};if($closed -and $zero){break};Start-Sleep -Milliseconds 10}while([DateTimeOffset]::UtcNow -lt $cleanupUntil)
    $receipt.workerExitObserved=$closed;if($closed){try{$receipt.workerExitCode=$child.ExitCode}catch{}}
    $receipt.terminationVerified=($closed -and $zero -and $receipt.jobAssigned)
    if($natural -and $receipt.terminationVerified){$receipt.status='COMPLETED_WITH_HOLDS';$receipt.result=$result}
    elseif(-not $receipt.terminationVerified){$receipt.status='HOLD';$receipt.reason='CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'}
    try{$child.StandardInput.Close()}catch{};try{$child.Dispose()}catch{}
  }
  if(-not $receipt.workerCreated){$receipt.noWorkerCreated=($null -eq $child);if($null -ne $job){try{$receipt.activeProcessesAtClose=$job.Active()}catch{}}}
  if($null -ne $job){try{$job.Dispose()}catch{}}
}
# The only outward output is sanitized status, reviewed low-cardinality result,
# encrypted-output digest and actual process observations. Never raw diagnostics.
[Console]::Out.WriteLine(($receipt | ConvertTo-Json -Depth 12 -Compress))
