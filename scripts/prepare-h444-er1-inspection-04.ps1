# Future owner-approved metadata preparation only. This command never opens an
# acquisition/inventory, performs DPAPI, starts a Job, deletes, or retries.
# All four hashes are supplied from independently reviewed immutable records.
param(
 [Parameter(Mandatory=$true)][string]$ApprovedPackageSha256,
 [Parameter(Mandatory=$true)][string]$OwnerApprovalSha256,
 [Parameter(Mandatory=$true)][string]$ChoiceSha256,
 [Parameter(Mandatory=$true)][string]$IndependentReviewSha256
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$base='D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213'
$target=Join-Path $base 'accepted-inspection-04'
$packagePath='D:\nursery\nursery\docs\database\proposals\h444-er1-inspection-04-decision-package.json'
$bindingPath='D:\nursery\nursery\docs\database\proposals\h444-er1-inspection-04-source-bindings.json'
$priorRisk='182931a1e49c202c569162c6acd175d951898bd71a4a0a8d716e5c7acbd54b7d'
$created=$false;$creationInvoked=$false
function Require($v){if(-not $v){throw 'EXACT_04_PREPARATION_REJECTED'}}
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
function VerifyPublicSource($binding){Require ($binding.worker.programCount-eq 44-and $binding.parent.programCount-eq 10-and $binding.publisher.programCount-eq 6-and $binding.observer.programCount-eq 10-and $binding.fullUnion.programCount-eq 53)
 $seen=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal);$total=[int64]0
 Require (@($binding.fullUnion.programs).Count-eq 53)
 foreach($row in @($binding.fullUnion.programs)){$p=[string]$row.path;Require ($row.sha256-cmatch '^[a-f0-9]{64}$'-and $seen.Add($p)-and -not $p.Contains('..')-and $p-notmatch '[\\\r\n\x00]')
  $tool=$p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js';$toolPackage=$p-ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json'
  Require ($p-cmatch '^scripts/(?:lib/|fixtures/)?[a-z0-9._-]+\.(?:mjs|ps1)$'-or $p-cmatch '^docs/database/[A-Za-z0-9_./-]+\.(?:json|sql)$'-or $p-cmatch '^supabase/tests/[A-Za-z0-9_./-]+\.sql$'-or $tool-or $toolPackage)
  $file=Join-Path 'D:\nursery\nursery' $p;$item=Get-Item -LiteralPath $file -Force;NoReparse $item;$max=if($tool){16777216}else{2097152};Require (-not $item.PSIsContainer-and $item.Length-gt 0-and $item.Length-le $max);$total+=$item.Length;Require ($total-le 33554432)
  $b=[IO.File]::ReadAllBytes($file);try{Require ((HashBytes $b)-ceq $row.sha256)}finally{[Array]::Clear($b,0,$b.Length)}
 }
 Require ($binding.runtimePins.node.version-ceq '20.20.0'-and $binding.runtimePins.node.sha256-ceq 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0')
 Require ($binding.runtimePins.node.absolutePath-ieq 'C:\Users\Iam11\AppData\Local\Volta\tools\image\node\20.20.0\node.exe')
 Require ($binding.runtimePins.powershell.version-ceq '5.1'-and $binding.runtimePins.powershell.sha256-ceq '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961'-and $binding.runtimePins.typescript.version-ceq '5.9.3')
 $nodeFile=Get-Item -LiteralPath 'C:\Users\Iam11\AppData\Local\Volta\tools\image\node\20.20.0\node.exe' -Force;NoReparse $nodeFile;Require (-not $nodeFile.PSIsContainer-and $nodeFile.Length-gt 0-and $nodeFile.Length-le 134217728)
 $b=[IO.File]::ReadAllBytes($nodeFile.FullName);try{Require ((HashBytes $b)-ceq $binding.runtimePins.node.sha256)}finally{[Array]::Clear($b,0,$b.Length)}
}
try{
 Require ($PSVersionTable.PSVersion.Major-eq 5-and $PSVersionTable.PSVersion.Minor-eq 1)
 $creatorPath='D:\nursery\nursery\scripts\prepare-h444-er1-inspection-04.ps1';Require ([IO.Path]::GetFullPath($PSCommandPath)-ceq $creatorPath)
 $creatorItem=Get-Item -LiteralPath $creatorPath -Force;NoReparse $creatorItem;Require (-not $creatorItem.PSIsContainer-and $creatorItem.Length-gt 0-and $creatorItem.Length-le 262144)
 $canonicalPs='C:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe';$actualPs=[Diagnostics.Process]::GetCurrentProcess().MainModule.FileName
 Require ([IO.Path]::GetFullPath($actualPs)-ieq $canonicalPs);$binary=Get-Item -LiteralPath $canonicalPs -Force;NoReparse $binary;Require ($binary.Length-gt 0-and $binary.Length-le 4194304)
 $binaryBytes=[IO.File]::ReadAllBytes($canonicalPs);try{Require ((HashBytes $binaryBytes)-ceq '95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961')}finally{[Array]::Clear($binaryBytes,0,$binaryBytes.Length)}
 $script:approvedSid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;[void](PrivateAcl $base $script:approvedSid $true)
 foreach($h in @($ApprovedPackageSha256,$OwnerApprovalSha256,$ChoiceSha256,$IndependentReviewSha256)){Require ($h-cmatch '^[a-f0-9]{64}$')}
 $package=ReadMetadata $packagePath $ApprovedPackageSha256
 Require ($package.schema-ceq 'forge.h444-er1-inspection-04-decision-package.v1'-and $package.status-ceq 'OWNER_DECISION_REQUIRED')
 Require ($null-eq $package.operationId-and $null-eq $package.window)
 $bindings=ReadMetadata $bindingPath $package.sourceBinding.sha256
 Require ($bindings.schema-ceq 'forge.h444-er1-inspection-04-source-bindings.v1')
 VerifyPublicSource $bindings
 $ownerPath=Join-Path $base 'inspection04-owner-approval.json';$choicePath=Join-Path $base 'inspection04-precreation-choice.json';$reviewPath=Join-Path $base 'inspection04-precreation-independent-review.json'
 $owner=ReadMetadata $ownerPath $OwnerApprovalSha256;$choice=ReadMetadata $choicePath $ChoiceSha256;$review=ReadMetadata $reviewPath $IndependentReviewSha256
 Require ($owner.schema-ceq 'forge.h444-er1-inspection-operator-approval.v2'-and $owner.profile-ceq 'accepted-inspection04-v1'-and $owner.scope-ceq 'read-only-dependency-inspection')
 Require ($owner.approvedPackageSha256-ceq $ApprovedPackageSha256-and $owner.operationId-cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
 Require ($owner.sourceCiphertextSha256-ceq '9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea'-and $owner.sourceCiphertextSha256-ceq $package.source.ciphertextSha256)
 Require ($owner.maximumAttempts-eq 1-and $owner.automaticRetries-eq 0-and $owner.abandonedSlotDisposalApproved-eq $true)
 Require ($owner.inventoryProfile-ceq 'full-source-v2'-and $owner.inventoryRepresentation-ceq 'lossless-deflate-v1')
 foreach($n in @('restorationAuthorized','productionAccessAuthorized','hostedChangesAuthorized','externalSpendingAuthorized','financialActivationAuthorized','deploymentAuthorized','certificationPassAuthorized')){Require ($owner.$n-eq $false)}
 Require ($owner.outputDirectorySha256-ceq (HashText $target)-and $owner.programClosureSha256-ceq $bindings.worker.programClosureSha256)
 $launcher=@($bindings.parent.programs|Where-Object {$_.path-ceq 'scripts/run-h444-er1-inspection-dispatch.mjs'});Require ($launcher.Count-eq 1-and $owner.operatorProgramSha256-ceq $launcher[0].sha256)
 Require ($owner.ownerApprovalReference-is [string]-and $owner.ownerApprovalReference.Length-gt 0-and $owner.rawOwnerApprovalText-is [string]-and $owner.rawOwnerApprovalText.Length-gt 0)
 $now=[DateTimeOffset]::UtcNow;$recorded=Utc $owner.recordedAt;$approvalObserved=Utc $owner.ownerApprovalObservedAt
 $start=Utc $owner.window.notBefore;$cutoff=Utc $owner.window.dispatchBefore;$end=Utc $owner.window.expiresAt
 Require ($approvalObserved-le $recorded-and $recorded-le $start-and $recorded-le $now)
 Require ($cutoff-gt $start-and ($cutoff-$start).TotalMinutes-le 25-and ($end-$start).TotalMinutes-le 30-and ($end-$cutoff).TotalMinutes-ge 5-and $end-le (Utc '2026-12-21T02:23:21.0365844Z')-and $now-ge $start-and $now-lt $cutoff)
 Require ($choice.schema-ceq 'forge.h444-er1-inspection04-precreation-choice.v1'-and $choice.status-ceq 'OWNER_APPROVED_PREPARATION_ONLY'-and $choice.profile-ceq 'accepted-inspection04-v1')
 $minted=Utc $choice.windowMintedAt;Require ($minted-le $start-and ($start-$minted).TotalMinutes-le 5-and $minted-le $now-and $choice.operationIssued-eq $true-and $choice.windowIssued-eq $true)
 Require ($choice.approvedPackageSha256-ceq $ApprovedPackageSha256-and $choice.sourceBindingSha256-ceq $package.sourceBinding.sha256-and $choice.ownerApprovalSha256-ceq $OwnerApprovalSha256)
 Require ($choice.outputDirectory-ceq $target-and $choice.outputDirectorySha256-ceq (HashText $target)-and $choice.operationId-ceq $owner.operationId)
 Require ($owner.moduleGraphProofSha256-cmatch '^[a-f0-9]{64}$'-and $choice.moduleGraphProofSha256-ceq $owner.moduleGraphProofSha256)
 $graph=ReadMetadata (Join-Path $base 'inspection04-module-graph-proof.json') $owner.moduleGraphProofSha256
 Require ($graph.programClosureSha256-ceq $bindings.worker.programClosureSha256-and @($graph.programs).Count-eq 44)
 $graphNames=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal);foreach($row in @($graph.programs)){Require ($graphNames.Add([string]$row.path));$expected=@($bindings.worker.programs|Where-Object {$_.path-ceq $row.path});Require ($expected.Count-eq 1-and $expected[0].sha256-ceq $row.sha256)}
 Require ($choice.pathControlMode-ceq 'owner-amended-unknown-exposures'-and $choice.priorRiskTermsSha256-ceq $priorRisk-and $choice.sourcePathPolicy-ceq 'ACCEPTED_ATTEMPT02_ONLY')
 Require ($choice.automaticFallbackAllowed-eq $false-and $choice.relaxedProfileAllowed-eq $false-and $choice.plaintextFilePermission-eq $false)
 $pathProof=ReadMetadata (Join-Path $base 'inspection04-path-evidence.json') $choice.pathEvidenceSha256
 Require ($pathProof.schema-ceq 'forge.h444-er1-inspection04-path-evidence.v1'-and $pathProof.outputDirectorySha256-ceq $choice.outputDirectorySha256)
 foreach($n in @('gitExcluded','servingExcluded','deploymentExcluded')){Require ($pathProof.$n-eq $true)}
 Require ($pathProof.syncExclusionState-ceq 'UNVERIFIED_OWNER_AMENDMENT'-and $pathProof.backupExclusionState-ceq 'UNVERIFIED_OWNER_AMENDMENT')
 Require ((Utc $pathProof.observedAt)-le $now-and (Utc $pathProof.observedAt)-ge $approvalObserved)
 $classes=@('paging','hibernation','crash-dumps','volume-protection-unknown','host-logging-telemetry','same-account-elevated-access','incomplete-memory-erasure','sync-backup-exposure')
 Require (@($choice.residualClasses).Count-eq 8);foreach($n in $classes){Require ($n-cin @($choice.residualClasses))}
 foreach($n in @('notBefore','dispatchBefore','expiresAt')){Require ($choice.window.$n-ceq $owner.window.$n)}
 $risk=ReadMetadata (Join-Path $base 'inspection04-risk-preparation.json') $choice.riskPreparationSha256
 Require ($risk.schema-ceq 'forge.h444-er1-inspection04-risk-preparation.v1'-and $risk.preparationOnly-eq $true-and $risk.canonicalCustodyNotYetIssued-eq $true)
 Require ($risk.operationId-ceq $owner.operationId-and $risk.ownerApprovalSha256-ceq $OwnerApprovalSha256-and $risk.approved-eq $true-and $risk.pathControlMode-ceq $choice.pathControlMode-and $risk.priorAcceptedRiskTermsSha256-ceq $priorRisk)
 Require ((Utc $risk.approvedAt)-eq $approvalObserved-and (Utc $risk.approvedAt)-le $start-and (Utc $risk.approvedAt)-le $now)
 Require ($review.schema-ceq 'forge.h444-er1-inspection04-precreation-review.v1'-and $review.verdict-ceq 'APPROVED_EXACT_PROTECTED_04_PREPARATION'-and $review.reviewAgent-ceq '/root/final_stage_review')
 Require ($review.approvedPackageSha256-ceq $ApprovedPackageSha256-and $review.ownerApprovalSha256-ceq $OwnerApprovalSha256-and $review.choiceSha256-ceq $ChoiceSha256-and $review.sourceBindingSha256-ceq $package.sourceBinding.sha256-and $review.riskPreparationSha256-ceq $choice.riskPreparationSha256-and $review.pathEvidenceSha256-ceq $choice.pathEvidenceSha256-and $review.moduleGraphProofSha256-ceq $owner.moduleGraphProofSha256)
 Require ((Utc $review.reviewedAt)-le $now-and ($now-(Utc $review.reviewedAt)).TotalMinutes-lt 5)
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;$account=HashText ('forge.h444-er1-account-context.v1'+[char]0+$sid)
 $guid=Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid;$hostHash=HashText ('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+[Environment]::MachineName)
 foreach($v in @($owner,$choice.context,$review.context,$pathProof.context)){Require ($v.accountContextSha256-ceq $account-and $v.hostContextSha256-ceq $hostHash)}
 $baseAcl=PrivateAcl $base $sid $true;foreach($p in @($ownerPath,$choicePath,$reviewPath,(Join-Path $base 'inspection04-risk-preparation.json'),(Join-Path $base 'inspection04-path-evidence.json'))){[void](PrivateAcl $p $sid $false)}
 $self=[IO.File]::ReadAllBytes($creatorPath);try{$selfSha=HashBytes $self}finally{[Array]::Clear($self,0,$self.Length)}
 Require ($choice.creatorProgramSha256-ceq $selfSha-and $review.creatorProgramSha256-ceq $selfSha-and $package.preparation.creatorProgramSha256-ceq $selfSha)
 Require (-not (Test-Path -LiteralPath $target))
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
  $creationInvoked=$true;if(-not [ForgeInspection04Preparation]::CreateDirectoryW($target,[ref]$sa)){throw 'EXACT_04_EXCLUSIVE_CREATE_REJECTED'};$created=$true
 }finally{[Runtime.InteropServices.Marshal]::FreeHGlobal($pointer);[Array]::Clear($descriptor,0,$descriptor.Length)}
 $item=Get-Item -LiteralPath $target -Force;NoReparse $item;Require ($item.PSIsContainer-and @(Get-ChildItem -LiteralPath $target -Force).Count-eq 0)
 $targetAcl=PrivateAcl $target $sid $true;Require ([DateTimeOffset]::UtcNow-lt $cutoff)
 [Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1-inspection04-directory-created.v1';operationId=$owner.operationId;outputDirectory=$target;outputDirectorySha256=(HashText $target);created=$true;exclusiveProtectedCreation=$true;ownerAndSystemOnly=$true;directoryEmpty=$true;creatorProgramSha256=$selfSha;approvedPackageSha256=$ApprovedPackageSha256;ownerApprovalSha256=$OwnerApprovalSha256;choiceSha256=$ChoiceSha256;independentReviewSha256=$IndependentReviewSha256;baseAclSha256=$baseAcl;directoryAclSha256=$targetAcl;observedAt=[DateTime]::UtcNow.ToString('o');acceptedSourceOpened=$false;inventoryContentRead=$false;certified=$false}|ConvertTo-Json -Depth 4 -Compress));exit 0
}catch{[Console]::Out.WriteLine(([ordered]@{schema='forge.h444-er1-inspection04-preparation-hold.v1';status='HOLD';creationInvoked=$creationInvoked;creationAcknowledged=$created;unknownCreationMustBePreserved=$creationInvoked;automaticRetries=0;acceptedSourceOpened=$false;inventoryContentRead=$false;certified=$false}|ConvertTo-Json -Compress));exit 1}
