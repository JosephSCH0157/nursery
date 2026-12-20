# Fixed real-host metadata observation for the independently started publisher.
# No content reads, accepted-source paths, writes, process termination or DPAPI.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
function Require($v){if(-not $v){throw 'REVIEW_PUBLISHER_OBSERVATION_REJECTED'}}
function Keys($v,$wanted){
 Require ($null -ne $v -and $v -is [pscustomobject] -and $v -isnot [Array])
 $names=@($v.PSObject.Properties.Name);Require ($names.Count -eq $wanted.Count)
 foreach($n in $names){Require ($n -cin $wanted)}
}
function HashText([string]$text){$b=[Text.Encoding]::UTF8.GetBytes($text);$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($b))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose();[Array]::Clear($b,0,$b.Length)}}
function Utc([string]$v){Require ($v -cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z$');[DateTimeOffset]::Parse($v,[Globalization.CultureInfo]::InvariantCulture)}
function NoReparse($item){$cursor=if($item.PSIsContainer){$item}else{$item.Directory};Require (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0);while($null -ne $cursor){Require (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0);$cursor=$cursor.Parent}}
function PrivateAcl([string]$path,[string]$sid){
 $item=Get-Item -LiteralPath $path -Force;NoReparse $item
 $acl=Get-Acl -LiteralPath $path;Require ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ceq $sid)
 $rights=@{};$rights[$sid]=[int64]0;$rights['S-1-5-18']=[int64]0
 foreach($ace in @($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))){
  $p=$ace.IdentityReference.Value;Require ($p -cin @($sid,'S-1-5-18') -and $ace.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow)
  Require (($ace.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -eq 0)
  $rights[$p]=$rights[$p] -bor [int64]$ace.FileSystemRights
 }
 $full=[int64][Security.AccessControl.FileSystemRights]::FullControl
 foreach($p in @($sid,'S-1-5-18')){Require (($rights[$p] -band $full) -eq $full)}
 $sections=[Security.AccessControl.AccessControlSections]::Owner -bor [Security.AccessControl.AccessControlSections]::Group -bor [Security.AccessControl.AccessControlSections]::Access
 HashText ('forge.h444-er1-object-acl.v1'+[char]0+$acl.GetSecurityDescriptorSddlForm($sections))
}
try{
 $stream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$deadline=[DateTime]::UtcNow.AddSeconds(5)
 try{while($true){$left=[int]($deadline-[DateTime]::UtcNow).TotalMilliseconds;Require ($left -gt 0);$read=$stream.ReadAsync($chunk,0,$chunk.Length);Require ($read.Wait($left));$count=$read.Result;if($count -eq 0){break};Require ($all.Length+$count -le 32768);$all.Write($chunk,0,$count)};$decoder=New-Object Text.UTF8Encoding($false,$true);$r=$decoder.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose();[Array]::Clear($chunk,0,$chunk.Length)}
 Require ($r.action -cin @('capability','fresh'))
 $keys=@('schema','action','profile','operationId','outputDirectory','publisherPid','expectedAccountContextSha256','expectedHostContextSha256','slot')
 if($r.profile -ceq 'accepted-inspection-standing-v1'){$keys+='attemptOrdinal'}
 if($r.action -ceq 'fresh'){$keys+=@('rootPid','observerPid','observerBirthAt','packetPath','packetSha256','ownerApprovalSha256')}
 Keys $r $keys
 Require ($r.schema -ceq 'forge.h444-er1-review-publisher-observation-request.v1')
 Require ($r.profile -cin @('accepted-inspection04-v1','synthetic-handoff-v1','accepted-inspection-standing-v1','accepted-inspection09-one-shot-v1'))
 Require ($r.operationId -cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
 $base='D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213'
 if($r.profile -ceq 'accepted-inspection-standing-v1'){Require (($r.attemptOrdinal -is [int] -or $r.attemptOrdinal -is [long]) -and $r.attemptOrdinal -ge 1 -and $r.attemptOrdinal -le 6)}
 $expected=if($r.profile -ceq 'accepted-inspection-standing-v1'){Join-Path $base ('accepted-inspection-'+([int]$r.attemptOrdinal+4).ToString('00'))}elseif($r.profile -ceq 'accepted-inspection04-v1'){Join-Path $base 'accepted-inspection-04'}elseif($r.profile -ceq 'accepted-inspection09-one-shot-v1'){Join-Path $base 'accepted-inspection-09'}else{Join-Path $base ('offline-inspector-'+$r.operationId)}
 Require ($r.outputDirectory -is [string] -and [IO.Path]::GetFullPath($r.outputDirectory) -ceq $expected)
 Keys $r.slot @('schema','operationId','outputDirectorySha256','pendingName','finalName','deviceId','inodeId')
 Require ($r.slot.schema -ceq 'forge.h444-er1-inventory-slot.v1' -and $r.slot.operationId -ceq $r.operationId)
 Require ($r.slot.pendingName -ceq ('partial-'+$r.operationId+'.h444enc') -and $r.slot.finalName -ceq ('h444-er1-inspection-'+$r.operationId+'.h444enc'))
 Require ($r.slot.outputDirectorySha256 -ceq (HashText $expected))
 foreach($n in @('publisherPid')){Require (($r.$n -is [int] -or $r.$n -is [long]) -and $r.$n -gt 0 -and $r.$n -le 2147483647)}
 $node='C:\Users\Iam11\AppData\Local\Volta\tools\image\node\20.20.0\node.exe'
 $launcher='D:\nursery\nursery\scripts\run-h444-er1-inspection-dispatch.mjs'
 $publisher=@(Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = '+[int]$r.publisherPid))
 Require ($publisher.Count -eq 1 -and [string]$publisher[0].ExecutablePath -ieq $node)
 $publisherBirth=$publisher[0].CreationDate.ToUniversalTime().ToString('o');$publisherObservedAt=[DateTime]::UtcNow.ToString('o')
 if($r.action -ceq 'fresh'){
 foreach($n in @('rootPid','observerPid')){Require (($r.$n -is [int] -or $r.$n -is [long]) -and $r.$n -gt 0 -and $r.$n -le 2147483647)}
 Require ($r.rootPid -ne $r.observerPid -and $r.rootPid -ne $r.publisherPid -and $r.observerPid -ne $r.publisherPid)
 Require ($r.packetPath -ceq (Join-Path $expected 'operator-packet.json'))
 Require ($r.packetSha256 -cmatch '^[a-f0-9]{64}$' -and $r.ownerApprovalSha256 -cmatch '^[a-f0-9]{64}$')
 $root=@(Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = '+[int]$r.rootPid))
 $rootObservedAt=[DateTime]::UtcNow.ToString('o')
 $observer=@(Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = '+[int]$r.observerPid))
 $observerObservedAt=[DateTime]::UtcNow.ToString('o')
 Require ($root.Count -eq 1 -and $observer.Count -eq 1)
 Require ([string]$root[0].ExecutablePath -ieq $node -and [string]$observer[0].ExecutablePath -ieq $node)
 $rootBirthAt=$root[0].CreationDate.ToUniversalTime().ToString('o')
 Require ($observer[0].CreationDate.ToUniversalTime().Ticks -eq (Utc $r.observerBirthAt).UtcDateTime.Ticks)
 Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ForgeReviewCommandLine {
 [DllImport("shell32.dll",SetLastError=true,CharSet=CharSet.Unicode,ExactSpelling=true)] public static extern IntPtr CommandLineToArgvW(string line,out int count);
 [DllImport("kernel32.dll",SetLastError=true,ExactSpelling=true)] public static extern IntPtr LocalFree(IntPtr pointer);
}
'@
 $argv=[IntPtr]::Zero;$argc=0
 try{
  $argv=[ForgeReviewCommandLine]::CommandLineToArgvW([string]$root[0].CommandLine,[ref]$argc);Require ($argv -ne [IntPtr]::Zero -and $argc -ge 2 -and $argc -le 32)
  $first=[Runtime.InteropServices.Marshal]::PtrToStringUni([Runtime.InteropServices.Marshal]::ReadIntPtr($argv,0))
  $entry=[Runtime.InteropServices.Marshal]::PtrToStringUni([Runtime.InteropServices.Marshal]::ReadIntPtr($argv,[IntPtr]::Size))
  Require ([IO.Path]::GetFullPath($first) -ieq $node -and [IO.Path]::GetFullPath($entry) -ieq $launcher)
  $arguments=@();for($i=2;$i -lt $argc;$i++){$arguments += [Runtime.InteropServices.Marshal]::PtrToStringUni([Runtime.InteropServices.Marshal]::ReadIntPtr($argv,$i*[IntPtr]::Size))}
  $seen=@{};for($i=0;$i -lt $arguments.Count;$i++){
   $allowed=@('--dispatch','--profile','--packet','--packet-sha256','--owner-approval-sha256');if($r.profile -ceq 'synthetic-handoff-v1'){$allowed+='--operation-id'};if($r.profile -ceq 'accepted-inspection-standing-v1'){$allowed+='--attempt-ordinal'}
   $flag=$arguments[$i];Require ($flag -cin $allowed -and -not $seen.ContainsKey($flag))
   if($flag -ceq '--dispatch'){$seen[$flag]=$true}else{$i++;Require ($i -lt $arguments.Count);$seen[$flag]=$arguments[$i]}
  }
  $wantedCount=if($r.profile -cin @('synthetic-handoff-v1','accepted-inspection-standing-v1')){6}else{5}
  Require ($seen.Count -eq $wantedCount -and $seen['--dispatch'] -eq $true -and $seen['--profile'] -ceq $r.profile)
  if($r.profile -ceq 'synthetic-handoff-v1'){Require ($seen['--operation-id'] -ceq $r.operationId)}
  if($r.profile -ceq 'accepted-inspection-standing-v1'){Require ($seen['--attempt-ordinal'] -ceq [string]$r.attemptOrdinal)}
  Require ([IO.Path]::GetFullPath($seen['--packet']) -ceq $r.packetPath -and $seen['--packet-sha256'] -ceq $r.packetSha256 -and $seen['--owner-approval-sha256'] -ceq $r.ownerApprovalSha256)
 }finally{if($argv -ne [IntPtr]::Zero){[void][ForgeReviewCommandLine]::LocalFree($argv)}}
 }
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 $accountHash=HashText ('forge.h444-er1-account-context.v1'+[char]0+$sid)
 $machine=[Environment]::MachineName;$guid=Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid
 $hostHash=HashText ('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+$machine)
 Require ($accountHash -ceq $r.expectedAccountContextSha256 -and $hostHash -ceq $r.expectedHostContextSha256)
 $directory=Get-Item -LiteralPath $expected -Force;Require $directory.PSIsContainer;NoReparse $directory
 $directoryAcl=PrivateAcl $expected $sid
 $pending=Join-Path $expected $r.slot.pendingName;$file=Get-Item -LiteralPath $pending -Force
 Require (-not $file.PSIsContainer -and $file.Length -eq 0);NoReparse $file
 Require (-not (Test-Path -LiteralPath (Join-Path $expected $r.slot.finalName)))
 $slotAcl=PrivateAcl $pending $sid
 $result=[ordered]@{schema='forge.h444-er1-review-publisher-observation.v1';action=$r.action;publisherPid=$r.publisherPid;publisherBirthAt=$publisherBirth;publisherObservedAt=$publisherObservedAt;realHostCimAvailable=$true;slotAclVerified=$true;context=[ordered]@{accountContextSha256=$accountHash;hostContextSha256=$hostHash};directoryAclSha256=$directoryAcl;slotAclSha256=$slotAcl;acceptedCiphertextAccessed=$false;inventoryContentRead=$false;dpapiPerformed=$false}
 if($r.action -ceq 'fresh'){$result.rootPid=$r.rootPid;$result.rootBirthAt=$rootBirthAt;$result.rootObservedAt=$rootObservedAt;$result.rootAlive=$true;$result.canonicalCliVerified=$true;$result.observerPid=$r.observerPid;$result.observerBirthAt=$r.observerBirthAt;$result.observerObservedAt=$observerObservedAt;$result.observerAlive=$true}
 [Console]::Out.WriteLine(($result|ConvertTo-Json -Depth 5 -Compress));exit 0
}catch{[Console]::Out.WriteLine('{"schema":"forge.h444-er1-review-publisher-observation.v1","status":"HOLD","reason":"REAL_HOST_METADATA_UNVERIFIED","acceptedCiphertextAccessed":false,"inventoryContentRead":false,"dpapiPerformed":false}');exit 1}
