# Future owner-approved inspection09 metadata creation only. No acquisition,
# inventory, DPAPI, Job, deletion, ACL repair, retry, or arbitrary target path.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$root='D:\nursery\nursery';$base=Join-Path $root '.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213';$target=Join-Path $base 'accepted-inspection-09'
$created=$false;$creationInvoked=$false
function Require($v){if(-not $v){throw 'EXACT_09_PREPARATION_REJECTED'}}
function HashBytes([byte[]]$b){$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($b))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
function HashText([string]$s){HashBytes ([Text.Encoding]::UTF8.GetBytes($s))}
function NoReparse($i){Require (($i.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0);$p=if($i.PSIsContainer){$i}else{$i.Directory};while($p){Require (($p.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0);$p=$p.Parent}}
function Utc([string]$s){Require ($s-cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$');[DateTimeOffset]::Parse($s,[Globalization.CultureInfo]::InvariantCulture)}
function Keys($v,$names){Require ($v-is [pscustomobject]-and @($v.PSObject.Properties).Count-eq $names.Count);foreach($p in $v.PSObject.Properties){Require ($p.Name-cin $names-and $p.MemberType-eq [Management.Automation.PSMemberTypes]::NoteProperty)}}
function PrivateAcl([string]$path,[string]$sid,[bool]$protected){$i=Get-Item -LiteralPath $path -Force;NoReparse $i;$a=Get-Acl -LiteralPath $path;Require ($a.GetOwner([Security.Principal.SecurityIdentifier]).Value-ceq $sid);if($protected){Require $a.AreAccessRulesProtected}
 $rights=@{};$rights[$sid]=[int64]0;$rights['S-1-5-18']=[int64]0;foreach($r in @($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))){$p=$r.IdentityReference.Value;Require ($p-cin @($sid,'S-1-5-18')-and $r.AccessControlType-eq 'Allow');Require (($r.PropagationFlags-band [Security.AccessControl.PropagationFlags]::InheritOnly)-eq 0);$rights[$p]=$rights[$p]-bor [int64]$r.FileSystemRights}
 foreach($p in @($sid,'S-1-5-18')){Require (($rights[$p]-band [int64][Security.AccessControl.FileSystemRights]::FullControl)-eq [int64][Security.AccessControl.FileSystemRights]::FullControl)}
 HashText ($a.GetSecurityDescriptorSddlForm([Security.AccessControl.AccessControlSections]::Owner -bor [Security.AccessControl.AccessControlSections]::Group -bor [Security.AccessControl.AccessControlSections]::Access))}
function Read([string]$path,[string]$digest,[bool]$private=$false){Require ($digest-cmatch '^[a-f0-9]{64}$');$i=Get-Item -LiteralPath $path -Force;NoReparse $i;Require (-not $i.PSIsContainer-and $i.Length-gt 0-and $i.Length-le 1048576);if($private){[void](PrivateAcl $path $script:sid $false)};$b=[IO.File]::ReadAllBytes($path);try{Require ((HashBytes $b)-ceq $digest);$d=New-Object Text.UTF8Encoding($false,$true);$d.GetString($b)|ConvertFrom-Json}finally{[Array]::Clear($b,0,$b.Length)}}
try{
 Require ($PSVersionTable.PSVersion.Major-eq 5-and $PSVersionTable.PSVersion.Minor-eq 1)
 $canonicalPs='C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe';Require ([IO.Path]::GetFullPath([Diagnostics.Process]::GetCurrentProcess().MainModule.FileName)-ieq $canonicalPs);Require ((HashBytes ([IO.File]::ReadAllBytes($canonicalPs)))-ceq '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961')
 $all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$stream=[Console]::OpenStandardInput();$deadline=[DateTime]::UtcNow.AddSeconds(5)
 try{while($true){$left=[int]($deadline-[DateTime]::UtcNow).TotalMilliseconds;Require ($left-gt 0);$p=$stream.ReadAsync($chunk,0,$chunk.Length);Require ($p.Wait($left));$n=$p.Result;if($n-eq 0){break};Require ($all.Length+$n-le 262144);$all.Write($chunk,0,$n)};$d=New-Object Text.UTF8Encoding($false,$true);$r=$d.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose();[Array]::Clear($chunk,0,$chunk.Length)}
 Keys $r @('schema','approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256','precreationReviewSha256','operationId','window','context','nativeCreatorProgramSha256','creatorProgramSha256','sourcePrograms');Require ($r.schema-ceq 'forge.h444-er1.inspection09-directory-request.v1')
 $self=Join-Path $root 'scripts\lib\h444-er1-inspection09-directory.ps1';Require ((HashBytes ([IO.File]::ReadAllBytes($self)))-ceq $r.nativeCreatorProgramSha256)
 $package=Read (Join-Path $root 'docs\database\proposals\h444-er1-inspection09-one-shot-package.json') $r.approvedPackageSha256
 Require ($package.schema-ceq 'forge.h444-er1.inspection09-one-shot-package.v1'-and $package.profile-ceq 'accepted-inspection09-one-shot-v1'-and $null-eq $package.operationId-and $null-eq $package.window-and $package.authorityIssued-eq $false-and $package.certified-eq $false)
 Require (@($r.sourcePrograms).Count-gt 0-and @($r.sourcePrograms).Count-le 100);$seen=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal);$total=[int64]0
 foreach($row in @($r.sourcePrograms)){$p=[string]$row.path;Require ($seen.Add($p)-and -not $p.Contains('..')-and $p-notmatch '[\\\r\n\x00]'-and ($p-cmatch '^scripts/(?:lib/|fixtures/)?[a-z0-9._-]+\.(?:mjs|ps1)$'-or $p-cmatch '^docs/database/[A-Za-z0-9_./-]+\.(?:json|sql)$'-or $p-cmatch '^supabase/tests/[A-Za-z0-9_./-]+\.sql$'-or $p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js'-or $p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json'))
  $match=@($package.sourceBindings.programs|Where-Object {$_.path-ceq $p});Require ($match.Count-eq 1-and $match[0].sha256-ceq $row.sha256);$file=Join-Path $root $p;$i=Get-Item -LiteralPath $file -Force;NoReparse $i;$maximum=if($p.EndsWith('/typescript.js')){16777216}else{2097152};Require (-not $i.PSIsContainer-and $i.Length-gt 0-and $i.Length-le $maximum);$total+=$i.Length;Require ($total-le 33554432);Require ((HashBytes ([IO.File]::ReadAllBytes($file)))-ceq $row.sha256)}
 Require (@($package.sourceBindings.programs).Count-eq $seen.Count)
 Require ($seen.Contains('scripts/prepare-h444-er1-inspection09.mjs')-and $seen.Contains('scripts/lib/h444-er1-inspection09-directory.ps1'))
 $script:sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;$sid=$script:sid;$baseAcl=PrivateAcl $base $sid $true
 $account=HashText ('forge.h444-er1-account-context.v1'+[char]0+$sid);$guid=Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid;$hostHash=HashText ('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+[Environment]::MachineName);Require ($r.context.accountContextSha256-ceq $account-and $r.context.hostContextSha256-ceq $hostHash)
 $grant=Read (Join-Path $base 'inspection09-one-shot-grant.json') $r.grantSha256 $true;$issue=Read (Join-Path $base 'inspection09-one-shot-issuance.json') $r.issuanceSha256 $true;$review=Read (Join-Path $base 'inspection09-one-shot-precreation-review.json') $r.precreationReviewSha256 $true;$terminal=Read (Join-Path $base 'inspection08-minimum-independent-terminal.json') $r.closureTerminalSha256 $true
 Require ($grant.schema-ceq 'forge.h444-er1.inspection09-one-shot-grant.v1'-and $grant.profile-ceq 'accepted-inspection09-one-shot-v1'-and $grant.approvedPackageSha256-ceq $r.approvedPackageSha256-and (HashText $grant.rawOwnerApprovalText)-ceq $grant.ownerApprovalTextSha256-and $grant.inspectionOrdinal-eq 9-and $grant.maximumAttempts-eq 1-and $grant.automaticRetries-eq 0)
 Require ($grant.rawOwnerApprovalText.ToLowerInvariant().Contains([string]$r.approvedPackageSha256))
 Require ($grant.sourceIntakeNotAfter-ceq '2026-12-20T20:50:28Z'-and $grant.recordingNotAfter-ceq '2026-12-20T21:50:28Z'-and $package.sourceIntakeNotAfter-ceq $grant.sourceIntakeNotAfter-and $package.recordingNotAfter-ceq $grant.recordingNotAfter)
 Require ($issue.schema-ceq 'forge.h444-er1.inspection09-one-shot-issuance.v1'-and $issue.profile-ceq 'accepted-inspection09-one-shot-v1'-and $issue.grantSha256-ceq $r.grantSha256-and $issue.closureTerminalSha256-ceq $r.closureTerminalSha256-and $issue.namespace-ceq 'accepted-inspection-09'-and $issue.operationId-ceq $r.operationId-and $issue.maximumAttempts-eq 1-and $issue.automaticRetries-eq 0)
 Require ($terminal.schema-ceq 'forge.inspection08.minimum-audit-independent-terminal.v1'-and $terminal.status-ceq 'CURRENT_CESSATION_INDEPENDENTLY_ACCEPTED'-and $terminal.originalStatus-ceq 'HOLD'-and $terminal.originalTimeliness-ceq 'LATE'-and $null-eq $terminal.originalJobZeroVerified-and $terminal.certified-eq $false)
 Require ($review.schema-ceq 'forge.h444-er1.inspection09-precreation-review.v1'-and $review.reviewAgent-ceq '/root/final_stage_review'-and $review.verdict-ceq 'APPROVED_EXACT_PROTECTED_09_CREATION'-and $review.namespaceUnused-eq $true-and $review.currentHostControlsVerified-eq $true-and $review.certified-eq $false)
 foreach($k in @('approvedPackageSha256','grantSha256','issuanceSha256','closureTerminalSha256','creatorProgramSha256','nativeCreatorProgramSha256')){Require ($review.$k-ceq $r.$k)}
 foreach($flag in @('restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized')){Require ($grant.$flag-eq $false-and $package.$flag-eq $false)}
 $now=[DateTimeOffset]::UtcNow;$start=Utc $r.window.notBefore;$cutoff=Utc $r.window.dispatchBefore;$end=Utc $r.window.expiresAt
 Require ($start-le $now-and $now-lt $cutoff-and $cutoff-gt $start-and ($cutoff-$start).TotalSeconds-le 1500-and ($end-$start).TotalSeconds-le 1800-and ($end-$cutoff).TotalSeconds-ge 300-and $cutoff-le (Utc $grant.sourceIntakeNotAfter)-and $end-le (Utc $grant.recordingNotAfter))
 Require ((Utc $grant.ownerApprovalObservedAt)-le (Utc $grant.recordedAt)-and (Utc $grant.recordedAt)-le (Utc $issue.issuedAt)-and (Utc $issue.issuedAt)-le $start-and ($start-(Utc $issue.issuedAt)).TotalSeconds-le 300-and (Utc $review.reviewedAt)-ge (Utc $issue.issuedAt)-and (Utc $review.reviewedAt)-le $now)
 foreach($k in @('notBefore','dispatchBefore','expiresAt')){Require ($r.window.$k-ceq $issue.window.$k)}
 # Exact unused09 checks only. No old evidence, acquisition or slot is opened.
 Require (-not (Test-Path -LiteralPath $target)-and -not (Test-Path -LiteralPath (Join-Path $base 'autonomous-attempt-05-reservation.json'))-and -not (Test-Path -LiteralPath (Join-Path $base 'autonomous-attempt-05-terminal.json')))
 # Byte-identical protected exclusive-create primitive retained from reviewed04.
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class ForgeInspection04Preparation {
 [StructLayout(LayoutKind.Sequential)] public struct SA {public int nLength;public IntPtr lpSecurityDescriptor;[MarshalAs(UnmanagedType.Bool)]public bool bInheritHandle;}
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Auto)] public class MEMORYSTATUSEX {public uint dwLength=(uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));public uint dwMemoryLoad;public ulong ullTotalPhys,ullAvailPhys,ullTotalPageFile,ullAvailPageFile,ullTotalVirtual,ullAvailVirtual,ullAvailExtendedVirtual;}
 [DllImport("kernel32.dll",SetLastError=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool GlobalMemoryStatusEx([In,Out]MEMORYSTATUSEX value);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true,ExactSpelling=true)] [return:MarshalAs(UnmanagedType.Bool)] public static extern bool CreateDirectoryW(string path,ref SA security);
}
'@
 $memory=New-Object ForgeInspection04Preparation+MEMORYSTATUSEX;Require ([ForgeInspection04Preparation]::GlobalMemoryStatusEx($memory)-and $memory.ullAvailPhys-ge 2147483648)
 Require ([DateTimeOffset]::UtcNow-lt $cutoff)
 $acl=New-Object Security.AccessControl.DirectorySecurity;$ownerSid=New-Object Security.Principal.SecurityIdentifier($sid);$systemSid=New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
 $acl.SetOwner($ownerSid);$acl.SetAccessRuleProtection($true,$false);foreach($s in @($ownerSid,$systemSid)){$acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))}
 $descriptor=$acl.GetSecurityDescriptorBinaryForm();$pointer=[Runtime.InteropServices.Marshal]::AllocHGlobal($descriptor.Length)
 try{[Runtime.InteropServices.Marshal]::Copy($descriptor,0,$pointer,$descriptor.Length);$sa=New-Object ForgeInspection04Preparation+SA;$sa.nLength=[Runtime.InteropServices.Marshal]::SizeOf([type][ForgeInspection04Preparation+SA]);$sa.lpSecurityDescriptor=$pointer;$sa.bInheritHandle=$false
  $creationInvoked=$true;if(-not [ForgeInspection04Preparation]::CreateDirectoryW($target,[ref]$sa)){throw 'EXACT_09_EXCLUSIVE_CREATE_REJECTED'};$created=$true
 }finally{[Runtime.InteropServices.Marshal]::FreeHGlobal($pointer);[Array]::Clear($descriptor,0,$descriptor.Length)}
 $item=Get-Item -LiteralPath $target -Force;NoReparse $item;Require ($item.PSIsContainer-and @(Get-ChildItem -LiteralPath $target -Force).Count-eq 0)
 $targetAcl=PrivateAcl $target $sid $true;Require ([DateTimeOffset]::UtcNow-lt $cutoff)
 [Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1.inspection09-directory-created.v1';operationId=$r.operationId;outputDirectory=$target;created=$true;exclusiveProtectedCreation=$true;ownerAndSystemOnly=$true;directoryEmpty=$true;grantSha256=$r.grantSha256;issuanceSha256=$r.issuanceSha256;baseAclSha256=$baseAcl;directoryAclSha256=$targetAcl;observedAt=[DateTime]::UtcNow.ToString('o');acceptedSourceOpened=$false;certified=$false}|ConvertTo-Json -Compress));exit 0
}catch{[Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1.inspection09-directory-hold.v1';status='HOLD';creationInvoked=$creationInvoked;creationAcknowledged=$created;unknownCreationMustBePreserved=$creationInvoked;automaticRetries=0;acceptedSourceOpened=$false;certified=$false}|ConvertTo-Json -Compress));exit 1}
