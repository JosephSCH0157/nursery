# Metadata-only fixed standing namespace creator. No source acquisition, slot,
# inventory, DPAPI, Job, process termination, ACL repair or retry.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$base='D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213'
$root='D:\nursery\nursery';$created=$false;$creationInvoked=$false
function Require($v){if(-not $v){throw 'STANDING_PREPARATION_REJECTED'}}
function HashBytes([byte[]]$bytes){$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
function HashText([string]$s){$b=[Text.Encoding]::UTF8.GetBytes($s);try{HashBytes $b}finally{[Array]::Clear($b,0,$b.Length)}}
function NoReparse($item){Require (($item.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0);$p=if($item.PSIsContainer){$item}else{$item.Directory};while($p){Require (($p.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0);$p=$p.Parent}}
function Utc([string]$s){Require ($s-cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z$');[DateTimeOffset]::Parse($s,[Globalization.CultureInfo]::InvariantCulture)}
function ReadMetadata([string]$path,[string]$digest){Require ($digest-cmatch '^[a-f0-9]{64}$');$item=Get-Item -LiteralPath $path -Force;NoReparse $item;Require (-not $item.PSIsContainer-and $item.Length-gt 0-and $item.Length-le 1048576);if($path.StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase)){[void](PrivateAcl $path $script:approvedSid $false)};$b=[IO.File]::ReadAllBytes($path);try{Require ((HashBytes $b)-ceq $digest);$decoder=New-Object Text.UTF8Encoding($false,$true);$decoder.GetString($b)|ConvertFrom-Json}finally{[Array]::Clear($b,0,$b.Length)}}
function PrivateAcl([string]$path,[string]$sid,[bool]$protected){$i=Get-Item -LiteralPath $path -Force;NoReparse $i;$a=Get-Acl -LiteralPath $path;Require ($a.GetOwner([Security.Principal.SecurityIdentifier]).Value-ceq $sid);if($protected){Require $a.AreAccessRulesProtected}
 $rights=@{};$rights[$sid]=[int64]0;$rights['S-1-5-18']=[int64]0;foreach($r in @($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))){$p=$r.IdentityReference.Value;Require ($p-cin @($sid,'S-1-5-18')-and $r.AccessControlType-eq 'Allow');Require (($r.PropagationFlags-band [Security.AccessControl.PropagationFlags]::InheritOnly)-eq 0);$rights[$p]=$rights[$p]-bor [int64]$r.FileSystemRights}
 foreach($p in @($sid,'S-1-5-18')){Require (($rights[$p]-band [int64][Security.AccessControl.FileSystemRights]::FullControl)-eq [int64][Security.AccessControl.FileSystemRights]::FullControl)}
 HashText ($a.GetSecurityDescriptorSddlForm([Security.AccessControl.AccessControlSections]::Owner -bor [Security.AccessControl.AccessControlSections]::Group -bor [Security.AccessControl.AccessControlSections]::Access))
}
try{
 Require ($PSVersionTable.PSVersion.Major-eq 5-and $PSVersionTable.PSVersion.Minor-eq 1)
 $canonicalPs='C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe';Require ([IO.Path]::GetFullPath([Diagnostics.Process]::GetCurrentProcess().MainModule.FileName)-ieq $canonicalPs)
 $psItem=Get-Item -LiteralPath $canonicalPs -Force;NoReparse $psItem;Require (-not $psItem.PSIsContainer-and $psItem.Length-gt 0-and $psItem.Length-le 4194304)
 $psBytes=[IO.File]::ReadAllBytes($canonicalPs);try{Require ((HashBytes $psBytes)-ceq '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961')}finally{[Array]::Clear($psBytes,0,$psBytes.Length)}
 $inputStream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$inputDeadline=[DateTime]::UtcNow.AddSeconds(5)
 try{while($true){$left=[int]($inputDeadline-[DateTime]::UtcNow).TotalMilliseconds;Require ($left-gt 0);$pendingRead=$inputStream.ReadAsync($chunk,0,$chunk.Length);Require ($pendingRead.Wait($left));$count=$pendingRead.Result;if($count-eq 0){break};Require ($all.Length+$count-le 262144);$all.Write($chunk,0,$count)};$decoder=New-Object Text.UTF8Encoding($false,$true);$r=$decoder.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose();[Array]::Clear($chunk,0,$chunk.Length)}
 Require ($r.schema-ceq 'forge.h444-er1-standing-directory-creation-request.v1')
 $a=$r.standingAuthority;Require ($a.orderSha256-ceq '33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca')
 Require (($a.attemptOrdinal-is [int]-or $a.attemptOrdinal-is [long])-and $a.attemptOrdinal-ge 1-and $a.attemptOrdinal-le 6-and $a.revisionOrdinal-ge 1-and $a.revisionOrdinal-le 12)
 $target=Join-Path $base ('accepted-inspection-'+([int]$a.attemptOrdinal+4).ToString('00'))
 Require ($r.operationId-cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
 $script:approvedSid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;$sid=$script:approvedSid
 $account=HashText ('forge.h444-er1-account-context.v1'+[char]0+$sid);$guid=Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid;$hostHash=HashText ('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+[Environment]::MachineName)
 Require ($r.context.accountContextSha256-ceq $account-and $r.context.hostContextSha256-ceq $hostHash)
 $baseAcl=PrivateAcl $base $sid $true;$records=@{};Require (@($r.ledgerRecords).Count-ge 6-and @($r.ledgerRecords).Count-le 67)
 foreach($row in @($r.ledgerRecords)){$name=[string]$row.name;Require ($name-ceq 'autonomous-standing-session.json'-or $name-cmatch '^autonomous-revision-(?:0[1-9]|1[0-2])(?:-package|-source-bindings|-independent-code-review)?\.json$'-or $name-cmatch '^autonomous-attempt-0[1-6]-(?:reservation|terminal|precreation-review|independent-terminal-review)\.json$');Require (-not $records.ContainsKey($name));$records[$name]=ReadMetadata (Join-Path $base $name) $row.sha256}
 $session=$records['autonomous-standing-session.json'];Require ($null-ne $session-and $session.orderSha256-ceq $a.orderSha256-and (HashText $session.rawOwnerOrderText)-ceq $a.orderSha256-and $session.ownerApprovalObservedAt-ceq '2026-12-16T00:26:58Z'-and $session.maximumAttempts-eq 6-and $session.maximumToolingRevisions-eq 12-and $session.automaticRetries-eq 0)
 Require ($session.workDeadline-ceq '2026-12-16T12:26:58Z'-and $session.cleanupDeadline-ceq '2026-12-16T13:26:58Z'-and $session.baselineCandidate-ceq '10d9158a6eaa15d43eb09420ac86f1cc9b0b0f6f')
 $sessionRow=@($r.ledgerRecords|Where-Object {$_.name-ceq 'autonomous-standing-session.json'});Require ($sessionRow.Count-eq 1-and $sessionRow[0].sha256-ceq $a.sessionSha256)
 $attemptName='autonomous-attempt-'+([int]$a.attemptOrdinal).ToString('00')+'-reservation.json';$reservation=$records[$attemptName];$attemptRow=@($r.ledgerRecords|Where-Object {$_.name-ceq $attemptName});Require ($attemptRow.Count-eq 1-and $attemptRow[0].sha256-ceq $a.reservationSha256-and $reservation.operationId-ceq $r.operationId-and $reservation.revisionSha256-ceq $a.revisionSha256)
 $revisionName='autonomous-revision-'+([int]$a.revisionOrdinal).ToString('00')+'.json';$revision=$records[$revisionName];$revisionRow=@($r.ledgerRecords|Where-Object {$_.name-ceq $revisionName});Require ($revisionRow.Count-eq 1-and $revisionRow[0].sha256-ceq $a.revisionSha256)
 $prefix='autonomous-revision-'+([int]$a.revisionOrdinal).ToString('00');foreach($pair in @(@('-package.json','packageSha256'),@('-source-bindings.json','sourceBindingSha256'),@('-independent-code-review.json','independentCodeReviewSha256'))){$match=@($r.ledgerRecords|Where-Object {$_.name-ceq ($prefix+$pair[0])});Require ($match.Count-eq 1-and $match[0].sha256-ceq $revision.($pair[1]))}
 $reviewName='autonomous-attempt-'+([int]$a.attemptOrdinal).ToString('00')+'-precreation-review.json';$review=$records[$reviewName];$reviewRow=@($r.ledgerRecords|Where-Object {$_.name-ceq $reviewName});Require ($reviewRow.Count-eq 1-and $reviewRow[0].sha256-ceq $r.precreationReviewSha256-and $review.reviewAgent-ceq '/root/final_stage_review'-and $review.verdict-ceq 'APPROVED_PROTECTED_DIRECTORY_CREATION_ONLY'-and $review.operationId-ceq $r.operationId-and $review.outputDirectorySha256-ceq (HashText $target))
 for($i=1;$i-le 6;$i++){$res=Join-Path $base ('autonomous-attempt-'+$i.ToString('00')+'-reservation.json');if($i-gt $a.attemptOrdinal){Require (-not (Test-Path -LiteralPath $res))};if($i-eq $a.attemptOrdinal){Require (-not (Test-Path -LiteralPath (Join-Path $base ('autonomous-attempt-'+$i.ToString('00')+'-terminal.json'))))}}
 for($i=1;$i-le 12;$i++){if($i-gt $a.revisionOrdinal){Require (-not (Test-Path -LiteralPath (Join-Path $base ('autonomous-revision-'+$i.ToString('00')+'.json'))))}}
 $start=Utc $r.window.notBefore;$cutoff=Utc $r.window.dispatchBefore;$end=Utc $r.window.expiresAt;$now=[DateTimeOffset]::UtcNow
 Require (($cutoff-$start).TotalMinutes-eq 25-and ($end-$cutoff).TotalMinutes-eq 5-and $now-ge $start-and $now-lt $cutoff-and $cutoff-le (Utc '2026-12-16T12:26:58Z')-and $end-le (Utc '2026-12-16T13:26:58Z')-and $end-le (Utc '2026-12-21T02:23:21.0365844Z'))
 Require ((Utc $review.reviewedAt)-ge $start-and (Utc $review.reviewedAt)-le $now-and ($now-(Utc $review.reviewedAt)).TotalMinutes-lt 5)
 foreach($k in @('notBefore','dispatchBefore','expiresAt')){Require ($reservation.window.$k-ceq $r.window.$k-and $review.window.$k-ceq $r.window.$k)}
 $selfPath=Join-Path $root 'scripts/lib/h444-er1-standing-directory-creation.ps1';Require ([IO.Path]::GetFullPath($PSCommandPath)-ceq $selfPath)
 $seen=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal);$total=[int64]0;Require (@($r.sourcePrograms).Count-gt 0-and @($r.sourcePrograms).Count-le 160)
 foreach($row in @($r.sourcePrograms)){$p=[string]$row.path;Require (-not $p.Contains('..')-and $p-notmatch '[\\\r\n\x00]'-and $seen.Add($p)-and $row.sha256-cmatch '^[a-f0-9]{64}$');$tool=$p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';Require ($p-cmatch '^scripts/(?:lib/|fixtures/)?[a-z0-9._-]+\.(?:mjs|ps1)$'-or $p-cmatch '^docs/database/[A-Za-z0-9_./-]+\.(?:json|sql)$'-or $p-cmatch '^supabase/tests/[A-Za-z0-9_./-]+\.sql$'-or $tool-or $p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json');$path=Join-Path $root $p;$item=Get-Item -LiteralPath $path -Force;NoReparse $item;$maximum=if($tool){16777216}else{2097152};Require (-not $item.PSIsContainer-and $item.Length-gt 0-and $item.Length-le $maximum);$total+=$item.Length;Require ($total-le 33554432);$b=[IO.File]::ReadAllBytes($path);try{Require ((HashBytes $b)-ceq $row.sha256)}finally{[Array]::Clear($b,0,$b.Length)}}
 $self=[IO.File]::ReadAllBytes($selfPath);try{$selfSha=HashBytes $self;Require ($selfSha-ceq $r.nativeCreatorProgramSha256)}finally{[Array]::Clear($self,0,$self.Length)}
 Require (-not (Test-Path -LiteralPath $target))
 $availableMemory=Get-CimInstance -ClassName Win32_OperatingSystem -Property FreePhysicalMemory;Require ([uint64]$availableMemory.FreePhysicalMemory*1024-ge 2147483648)
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class ForgeStandingInspectionPreparation {
 [StructLayout(LayoutKind.Sequential)] public struct SA {public int nLength;public IntPtr lpSecurityDescriptor;[MarshalAs(UnmanagedType.Bool)]public bool bInheritHandle;}
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Auto)] public class MEMORYSTATUSEX {public uint dwLength=(uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));public uint dwMemoryLoad;public ulong ullTotalPhys,ullAvailPhys,ullTotalPageFile,ullAvailPageFile,ullTotalVirtual,ullAvailVirtual,ullAvailExtendedVirtual;}
 [DllImport("kernel32.dll",SetLastError=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool GlobalMemoryStatusEx([In,Out]MEMORYSTATUSEX value);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true,ExactSpelling=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool CreateDirectoryW(string path,ref SA security);
}
'@
 $memory=New-Object ForgeStandingInspectionPreparation+MEMORYSTATUSEX;Require ([ForgeStandingInspectionPreparation]::GlobalMemoryStatusEx($memory)-and $memory.ullAvailPhys-ge 2147483648)
 Require ([DateTimeOffset]::UtcNow-lt $cutoff-and [DateTimeOffset]::UtcNow-lt (Utc '2026-12-16T12:26:58Z'))
 $acl=New-Object Security.AccessControl.DirectorySecurity;$ownerSid=New-Object Security.Principal.SecurityIdentifier($sid);$systemSid=New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
 $acl.SetOwner($ownerSid);$acl.SetAccessRuleProtection($true,$false);foreach($s in @($ownerSid,$systemSid)){$acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))}
 $descriptor=$acl.GetSecurityDescriptorBinaryForm();$pointer=[Runtime.InteropServices.Marshal]::AllocHGlobal($descriptor.Length)
 try{[Runtime.InteropServices.Marshal]::Copy($descriptor,0,$pointer,$descriptor.Length);$sa=New-Object ForgeStandingInspectionPreparation+SA;$sa.nLength=[Runtime.InteropServices.Marshal]::SizeOf([type][ForgeStandingInspectionPreparation+SA]);$sa.lpSecurityDescriptor=$pointer;$sa.bInheritHandle=$false
  $creationInvoked=$true;if(-not [ForgeStandingInspectionPreparation]::CreateDirectoryW($target,[ref]$sa)){throw 'EXACT_04_EXCLUSIVE_CREATE_REJECTED'};$created=$true
 }finally{[Runtime.InteropServices.Marshal]::FreeHGlobal($pointer);[Array]::Clear($descriptor,0,$descriptor.Length)}
 $item=Get-Item -LiteralPath $target -Force;NoReparse $item;Require ($item.PSIsContainer-and @(Get-ChildItem -LiteralPath $target -Force).Count-eq 0)
 $targetAcl=PrivateAcl $target $sid $true;Require ([DateTimeOffset]::UtcNow-lt $cutoff)
 [Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1-standing-directory-created.v1';operationId=$r.operationId;attemptOrdinal=$a.attemptOrdinal;outputDirectory=$target;outputDirectorySha256=(HashText $target);created=$true;exclusiveProtectedCreation=$true;ownerAndSystemOnly=$true;directoryEmpty=$true;nativeCreatorProgramSha256=$selfSha;sessionSha256=$a.sessionSha256;reservationSha256=$a.reservationSha256;revisionSha256=$a.revisionSha256;baseAclSha256=$baseAcl;directoryAclSha256=$targetAcl;observedAt=[DateTime]::UtcNow.ToString('o');acceptedSourceOpened=$false;inventoryContentRead=$false;certified=$false}|ConvertTo-Json -Depth 4 -Compress));exit 0
}catch{[Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1-standing-directory-hold.v1';status='HOLD';creationInvoked=$creationInvoked;creationAcknowledged=$created;unknownCreationMustBePreserved=$creationInvoked;automaticRetries=0;acceptedSourceOpened=$false;inventoryContentRead=$false;certified=$false}|ConvertTo-Json -Compress));exit 1}
