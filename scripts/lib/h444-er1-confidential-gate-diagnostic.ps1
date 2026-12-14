# SYNTHETIC GATE-ONLY public startup diagnostic. No OPEN_GATE is ever sent.
# Exact existing public Job/Pump source is compiled, not PowerShell-invoked.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$r=[ordered]@{schema='forge.h444-er1-gate-only-job-diagnostic.v1';status='HOLD';phase='INPUT';readyObserved=$false;readyDeadlineElapsed=$false;workerCreated=$false;jobAssigned=$false;workerExitObserved=$false;naturalWorkerExitObserved=$false;jobActiveAtClose=$null;terminationVerified=$false;forcedJobTerminationRequested=$false;gateOpened=$false;processorImported=$false;authenticInputRead=$false;dpapiExecuted=$false;certified=$false}
$job=$null;$child=$null;$outPump=$null;$errPump=$null;$config=$null;$expires=$null;$outText='';$errCount=0;$messageCount=0
function Require($value){if(-not $value){throw 'GATE_DIAGNOSTIC_REJECTED'}}
function RequireHostReserve {$available=[H444GateHostMemory]::Available();Require ($available -ge [uint64]2147483648);$available}
function HashFile([string]$file){(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()}
function PublicFile([string]$file){
 Require ($file -is [string] -and $file -cmatch '^[A-Za-z]:[\\/][^:\r\n\x00]+$')
 $item=Get-Item -LiteralPath $file -Force;Require (-not $item.PSIsContainer -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)
 for($dir=$item.Directory;$null -ne $dir;$dir=$dir.Parent){Require (($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)}
 [IO.Path]::GetFullPath($file)
}
function ObserveLine([string]$line){
 $script:messageCount++;Require ($script:messageCount -le 4 -and $line.Length -le 1024)
 $message=$line|ConvertFrom-Json
 if($message.type -ceq 'READY'){Require ($message.schema -ceq 'forge.h444-er1-confidential-job.v1');$r.readyObserved=$true;$r.readyObservedAt=[DateTimeOffset]::UtcNow.ToString('o')}
 elseif($message.type -ceq 'FAULT'){Require ($message.reason -ceq 'CONFIDENTIAL_WORKER_REJECTED');$r.expectedEofFaultObserved=$true}
 else{throw 'UNEXPECTED_GATE_DIAGNOSTIC_OUTPUT'}
}
try{
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class H444GateHostMemory {
 [StructLayout(LayoutKind.Sequential)] sealed class Status {public uint Length=(uint)Marshal.SizeOf(typeof(Status)),Load;public ulong TotalPhysical,AvailablePhysical,TotalPage,AvailablePage,TotalVirtual,AvailableVirtual,AvailableExtended;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GlobalMemoryStatusEx([In,Out] Status s);
 public static ulong Available(){var s=new Status();if(!GlobalMemoryStatusEx(s)||s.TotalPhysical==0||s.AvailablePhysical>s.TotalPhysical)throw new Exception();return s.AvailablePhysical;}
}
'@
 $r.hostReserveBytes=2147483648;$r.initialHostAvailableBytes=RequireHostReserve
 $inputStream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$inputUntil=[DateTimeOffset]::UtcNow.AddSeconds(10)
 while($true){$left=[int]($inputUntil-[DateTimeOffset]::UtcNow).TotalMilliseconds;Require ($left -gt 0);$read=$inputStream.ReadAsync($chunk,0,$chunk.Length);Require ($read.Wait($left));$n=$read.Result;if($n -eq 0){break};Require ($all.Length+$n -le 65536);$all.Write($chunk,0,$n)}
 try{$decoder=New-Object Text.UTF8Encoding($false,$true);$config=$decoder.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose()}
 Require ($config.schema -is [string] -and $config.schema -ceq 'forge.h444-er1-gate-only-diagnostic-request.v1' -and $config.mode -is [string] -and $config.mode -cin @('pump','peek'))
 Require ($config.entryPathMode -is [string] -and $config.entryPathMode -cin @('absolute','relative'));$r.entryPathMode=$config.entryPathMode
 Require ($config.operationId -is [string] -and $config.operationId -cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
 $r.operationId=$config.operationId;$r.mode=$config.mode;$r.inputVerifiedAt=[DateTimeOffset]::UtcNow.ToString('o')
 Require ($config.expiresAt -is [string] -and $config.expiresAt -cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$')
 $expires=[DateTimeOffset]::Parse($config.expiresAt);Require ($expires -gt [DateTimeOffset]::UtcNow -and ($expires-[DateTimeOffset]::UtcNow).TotalSeconds -le 60)
 $node=PublicFile $config.nodePath;$bootstrap=PublicFile $config.bootstrapPath;$supervisor=PublicFile $config.supervisorPath
 Require ((HashFile $node) -ceq 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0')
 Require ($bootstrap -ieq 'D:\nursery\nursery\scripts\lib\h444-er1-confidential-worker.mjs' -and (HashFile $bootstrap) -ceq 'd2d72c95807d56bf0f6d314b660347cc4a5600f233f6bda5386f5d7627979bcd')
 Require ($supervisor -ieq 'D:\nursery\nursery\scripts\lib\h444-er1-confidential-supervisor.ps1' -and (HashFile $supervisor) -ceq 'f5b8ff1b8fbc21474b700fe4d54d2896f0d192003bd868f84d85bafea2db12a5')
 $text=[IO.File]::ReadAllText($supervisor)
 $marker="  Add-Type -TypeDefinition @'";$compilation=$text.IndexOf("  `$receipt.phase='PUBLIC_JOB_COMPILATION'");Require ($compilation -ge 0)
 $markerStart=$text.IndexOf($marker,$compilation);Require ($markerStart -ge 0);$start=$markerStart+$marker.Length
 $end=$text.IndexOf("'@",$start);Require ($end -gt $start)
 $classSource=$text.Substring($start,$end-$start)
 $peekSource=@"
public static class H444GatePeek {
 [System.Runtime.InteropServices.DllImport("kernel32.dll",SetLastError=true)]
 static extern bool PeekNamedPipe(System.IntPtr h,System.IntPtr b,uint n,System.IntPtr read,out uint available,System.IntPtr left);
 static System.IntPtr Handle(System.IO.Stream stream) {
  var file=stream as System.IO.FileStream;if(file!=null)return file.SafeFileHandle.DangerousGetHandle();
  var pipe=stream as System.IO.Pipes.PipeStream;if(pipe!=null)return pipe.SafePipeHandle.DangerousGetHandle();
  throw new System.Exception();
 }
 public static uint Available(System.IO.Stream stream) {
  uint count;if(PeekNamedPipe(Handle(stream),System.IntPtr.Zero,0,System.IntPtr.Zero,out count,System.IntPtr.Zero))return count;
  if(System.Runtime.InteropServices.Marshal.GetLastWin32Error()==109)return 0;throw new System.Exception();
 }
 public static byte[] ReadAvailable(System.IO.Stream stream) {
  uint count=Available(stream);if(count==0)return new byte[0];if(count>8192)throw new System.Exception();
  var bytes=new byte[count];int read=stream.Read(bytes,0,bytes.Length);if(read!=bytes.Length)System.Array.Resize(ref bytes,read);return bytes;
 }
}
"@
 $r.phase='PUBLIC_COMPILATION';Add-Type -TypeDefinition ($classSource+$peekSource);$r.compilationCompletedAt=[DateTimeOffset]::UtcNow.ToString('o')
 $logical=[Environment]::ProcessorCount;$rate=[uint32][Math]::Min(10000,[Math]::Floor(30000/$logical));$r.precreationHostAvailableBytes=RequireHostReserve;$job=[H444OwnedJob]::new($rate)
 $r.logicalProcessors=$logical;$r.cpuRate=$rate;$r.jobFlags=8712;$r.jobMemoryLimit=1073741824;$r.jobProcessLimit=4
 $argument=if($config.entryPathMode -ceq 'relative'){'scripts/lib/h444-er1-confidential-worker.mjs'}else{$bootstrap}
 $info=New-Object Diagnostics.ProcessStartInfo;$info.FileName=$node;$info.Arguments='"'+$argument+'"';$info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true;$info.WorkingDirectory='D:\nursery\nursery'
 $info.EnvironmentVariables.Clear();foreach($key in @('SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP')){$value=[Environment]::GetEnvironmentVariable($key);if($null -ne $value){$info.EnvironmentVariables[$key]=$value}}
 $info.EnvironmentVariables['PATH']=[IO.Path]::GetDirectoryName($node)+';'+$env:SystemRoot+'\System32;'+$env:SystemRoot+'\System32\WindowsPowerShell\v1.0'
 Require (($expires-[DateTimeOffset]::UtcNow).TotalSeconds -ge 20)
 $r.preworkerHostAvailableBytes=RequireHostReserve
 $child=New-Object Diagnostics.Process;$child.StartInfo=$info;Require ($child.Start());$r.workerCreated=$true;$r.workerPid=$child.Id;$r.workerStartedAt=[DateTimeOffset]::UtcNow.ToString('o')
 if($config.mode -ceq 'pump'){$outPump=[H444BoundedPump]::new($child.StandardOutput.BaseStream,8192);$errPump=[H444BoundedPump]::new($child.StandardError.BaseStream,4096)}
 $job.Assign($child.Handle);$r.jobAssigned=$true;$r.phase='JOB_ASSIGNED';$r.jobAssignedAt=[DateTimeOffset]::UtcNow.ToString('o');$readyUntil=[DateTimeOffset]::UtcNow.AddSeconds(10)
 while(-not $r.readyObserved){
  if([DateTimeOffset]::UtcNow -ge $readyUntil){$r.readyDeadlineElapsed=$true;break}
  Require ([DateTimeOffset]::UtcNow -lt $expires -and -not $child.HasExited)
  if($config.mode -ceq 'pump'){Require (-not $outPump.Overflow -and -not $errPump.Overflow -and $errPump.Count -eq 0);$line=$outPump.Next();if($null -ne $line){ObserveLine $line}}
  else{
   $incoming=[H444GatePeek]::ReadAvailable($child.StandardOutput.BaseStream);$errCount+=[H444GatePeek]::ReadAvailable($child.StandardError.BaseStream).Length;Require ($errCount -eq 0)
   if($incoming.Length){$outText+=[Text.Encoding]::UTF8.GetString($incoming);Require ($outText.Length -le 8192);$split=$outText.IndexOf([char]10);if($split -ge 0){ObserveLine $outText.Substring(0,$split).TrimEnd([char]13);$outText=$outText.Substring($split+1)}}
  }
  Start-Sleep -Milliseconds 10
 }
 $r.stdoutBytesAvailableBeforeTermination=[H444GatePeek]::Available($child.StandardOutput.BaseStream)
 $r.stderrBytesAvailableBeforeTermination=[H444GatePeek]::Available($child.StandardError.BaseStream)
 if($r.readyObserved){
  $r.phase='READY_EOF_SENT';$child.StandardInput.Close();$exitUntil=[DateTimeOffset]::UtcNow.AddSeconds(5)
  while(-not $child.HasExited -and [DateTimeOffset]::UtcNow -lt $exitUntil -and [DateTimeOffset]::UtcNow -lt $expires){Start-Sleep -Milliseconds 10}
  if($child.HasExited){$r.naturalWorkerExitObserved=$true;$r.naturalExitObservedAt=[DateTimeOffset]::UtcNow.ToString('o')}
 }
} catch { $r.status='HOLD' }
finally{
 if($null -ne $outPump){$r.pumpStdoutCount=$outPump.Count;$r.pumpStdoutEnded=$outPump.Ended;$r.pumpStdoutOverflow=$outPump.Overflow;$r.pumpStderrCount=$errPump.Count;$r.pumpStderrEnded=$errPump.Ended;$r.pumpStderrOverflow=$errPump.Overflow}
 if($null -ne $child -and $r.workerCreated){
  if(-not $r.naturalWorkerExitObserved){$r.forcedJobTerminationRequested=$true;try{if($r.jobAssigned){[void]$job.Kill()}else{$child.Kill()}}catch{}}
  $until=[DateTimeOffset]::UtcNow.AddSeconds(5);if($null -ne $expires -and $expires -lt $until){$until=$expires};$closed=$false;$zero=$false
  do{try{$closed=$child.WaitForExit(20)}catch{};try{$r.jobActiveAtClose=$job.Active();$zero=($r.jobActiveAtClose -eq 0)}catch{};if($closed -and $zero){break};Start-Sleep -Milliseconds 10}while([DateTimeOffset]::UtcNow -lt $until)
  $r.workerExitObserved=$closed;if($closed){$r.workerExitCode=$child.ExitCode}
  $r.terminationVerified=($closed -and $zero -and $r.jobAssigned)
  if($r.readyObserved -and $r.naturalWorkerExitObserved -and $r.terminationVerified -and $r.workerExitCode -eq 2){$r.status='PUBLIC_READY_OBSERVED'}
  try{$child.StandardInput.Close()}catch{};try{$child.Dispose()}catch{}
 }
 if($null -ne $job){try{$job.Dispose()}catch{}}
 $r.finishedAt=[DateTimeOffset]::UtcNow.ToString('o')
}
[Console]::Out.WriteLine(($r|ConvertTo-Json -Depth 8 -Compress))
