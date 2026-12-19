# Create-only publication of five reviewed metadata records. No acquisition,
# inventory, existing-file mutation, process control, rename, or deletion.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$base='D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213'
$inputBase='C:\Users\Iam11\.codex\visualizations\2026\12\11\01a2664d-135c-7661-b437-4098433a12bc'
$operation='8c41ff53-f8d3-47e5-a803-786b831511da'
$names=@(
 @('h444-inspection05-late-audit-plan-20261219-r2.json','autonomous-attempt-01-late-audit-plan-20261219.json'),
 @('h444-inspection05-late-audit-preflight-review-20261219-r2.json','autonomous-attempt-01-late-audit-preflight-review-20261219.json'),
 @('h444-inspection05-late-audit-result-20261219.json','autonomous-attempt-01-late-audit-result-20261219.json'),
 @('h444-inspection05-late-audit-post-review-20261219.json','autonomous-attempt-01-independent-terminal-review.json'),
 @('h444-inspection05-late-terminal-20261219.json','autonomous-attempt-01-terminal.json')
)
function Require($ok){if(-not $ok){throw 'LATE05_PUBLICATION_HOLD'}}
function Digest([byte[]]$bytes){$hasher=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($hasher.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose()}}
function NoReparse([string]$path){$parents=New-Object 'Collections.Generic.List[string]';$parent=[IO.Path]::GetDirectoryName($path);while($parent){$parents.Add($parent);$parent=[IO.Path]::GetDirectoryName($parent)};for($index=$parents.Count-1;$index-ge 0;$index--){$ancestor=Get-Item -LiteralPath $parents[$index] -Force;Require ($ancestor.PSIsContainer-and (($ancestor.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0))};$item=Get-Item -LiteralPath $path -Force;Require (($item.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0);return $item}
function PrivateAcl([string]$path,[string]$sid){
 $acl=Get-Acl -LiteralPath $path;Require ($acl.AreAccessRulesProtected-and $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value-ceq $sid)
 $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]));Require ($rules.Count-ge 2-and $rules.Count-le 4);$rights=@{};$rights[$sid]=[int64]0;$rights['S-1-5-18']=[int64]0
 foreach($rule in $rules){$id=$rule.IdentityReference.Value;Require (($id-ceq $sid-or $id-ceq 'S-1-5-18')-and $rule.AccessControlType-eq 'Allow'-and -not $rule.IsInherited-and ($rule.PropagationFlags-band [Security.AccessControl.PropagationFlags]::InheritOnly)-eq 0);$rights[$id]=$rights[$id]-bor [int64]$rule.FileSystemRights}
 foreach($id in @($sid,'S-1-5-18')){Require (($rights[$id]-band [int64][Security.AccessControl.FileSystemRights]::FullControl)-eq [int64][Security.AccessControl.FileSystemRights]::FullControl)}
}
function Stamp([string]$value){Require ($value-cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z$');return [DateTimeOffset]::Parse($value,[Globalization.CultureInfo]::InvariantCulture)}
$published=New-Object 'Collections.Generic.List[object]'
try{
 Require ($PSVersionTable.PSVersion.Major-eq 5-and $PSVersionTable.PSVersion.Minor-eq 1)
 Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;using Microsoft.Win32.SafeHandles;
public static class Late05PublicationMetadata {
 [StructLayout(LayoutKind.Sequential)] public struct Info {public uint Attributes;public System.Runtime.InteropServices.ComTypes.FILETIME Created,Accessed,Written;public uint Volume,SizeHigh,SizeLow,Links,IndexHigh,IndexLow;}
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern SafeFileHandle CreateFileW(string path,uint access,uint share,IntPtr security,uint creation,uint flags,IntPtr template);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetFileInformationByHandle(SafeFileHandle handle,out Info value);
 public static uint Links(string path){using(var handle=CreateFileW(path,128,7,IntPtr.Zero,3,0x02200000,IntPtr.Zero)){Info value;if(handle.IsInvalid||!GetFileInformationByHandle(handle,out value)||(value.Attributes&0x400)!=0)throw new InvalidOperationException();return value.Links;}}
}
'@
 $inputStream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 1024;$inputDeadline=[DateTime]::UtcNow.AddSeconds(5)
 try{while($true){$left=[int]($inputDeadline-[DateTime]::UtcNow).TotalMilliseconds;Require ($left-gt 0);$read=$inputStream.ReadAsync($chunk,0,$chunk.Length);Require ($read.Wait($left));$count=$read.Result;if($count-eq 0){break};Require ($all.Length+$count-le 8192);$all.Write($chunk,0,$count)};$decoder=New-Object Text.UTF8Encoding($false,$true);$requestText=$decoder.GetString($all.ToArray())}finally{$all.Dispose()}
 $request=$requestText|ConvertFrom-Json;Require ($request.schema-ceq 'forge.h444-er1-inspection05-late-publication-request.v1')
 Require (((@($request.PSObject.Properties.Name)|Sort-Object)-join ',')-ceq 'planSha256,rows,schema')
 Require ($request.planSha256-cmatch '^[a-f0-9]{64}$');Require (@($request.rows).Count-eq 5)
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $account=Digest ([Text.Encoding]::UTF8.GetBytes('forge.h444-er1-account-context.v1'+[char]0+$sid.Value))
 Require ($account-ceq '9f03b159eef0f4b7516e6827c743560d2400522a7fe4a6aee8c4ac1b390650e1')
 $buffers=New-Object 'Collections.Generic.List[byte[]]'
 for($index=0;$index-lt 5;$index++){
  $row=$request.rows[$index];Require (((@($row.PSObject.Properties.Name)|Sort-Object)-join ',')-ceq 'name,sha256')
  Require ($row.name-ceq $names[$index][1]-and $row.sha256-cmatch '^[a-f0-9]{64}$')
  $source=Join-Path $inputBase $names[$index][0];$item=NoReparse $source;Require (-not $item.PSIsContainer-and $item.Length-gt 0-and $item.Length-le 1048576);Require ([Late05PublicationMetadata]::Links($source)-eq 1)
  $bytes=[IO.File]::ReadAllBytes($source);Require ((Digest $bytes)-ceq $row.sha256);$buffers.Add($bytes)
 }
 Require ((Digest $buffers[0])-ceq $request.planSha256)
 $decoder=New-Object Text.UTF8Encoding($false,$true)
 $plan=$decoder.GetString($buffers[0])|ConvertFrom-Json
 $notBefore=Stamp $plan.auditWindow.notBefore;$expiresAt=Stamp $plan.auditWindow.expiresAt
 Require (($expiresAt-$notBefore).TotalMinutes-le 30-and $expiresAt-gt $notBefore-and $expiresAt-le (Stamp '2026-12-21T02:23:21.0365844Z'))
 Require ([DateTimeOffset]::UtcNow-ge $notBefore-and [DateTimeOffset]::UtcNow-lt $expiresAt)
 Require ($plan.operationId-ceq $operation)
 $review=$decoder.GetString($buffers[3])|ConvertFrom-Json;$terminal=$decoder.GetString($buffers[4])|ConvertFrom-Json
 Require ($review.schema-ceq 'forge.h444-er1-standing-independent-terminal-review.v2'-and $terminal.schema-ceq 'forge.h444-er1-standing-inspection-terminal.v2')
 foreach($value in @($review,$terminal)){Require ($value.operationId-ceq $operation-and $value.timeliness-ceq 'LATE'-and $value.ownerApprovalSha256-ceq '331f2f474478814757d7ac9dced87d7b603b9b6210fa8f2f9984ffa3417eb6a7')}
 Require ($terminal.status-ceq 'HOLD'-and $terminal.jobLaunched-eq $false-and $null-eq $terminal.jobZeroVerified)
 Require ($review.verdict-ceq 'LATE_METADATA_CLOSURE_VERIFIED_WITH_HISTORICAL_HOLDS'-and $review.currentNamedProcessChecksVerified-eq $true-and $review.slotIdentityAndEmptyVerified-eq $true-and $review.finalAbsentVerified-eq $true-and $review.metadataHashesVerified-eq $true-and $review.historicalTimelyClosureVerified-eq $false-and $review.historicalFullPidQueryTargetsReconstructed-eq $false)
 Require ($terminal.independentReviewSha256-ceq $request.rows[3].sha256)
 $baseItem=NoReparse $base;Require ($baseItem.PSIsContainer);PrivateAcl $base $sid.Value
 for($index=0;$index-lt 5;$index++){Require ([DateTimeOffset]::UtcNow-lt $expiresAt);Require (-not [IO.File]::Exists((Join-Path $base $names[$index][1]))-and -not [IO.Directory]::Exists((Join-Path $base $names[$index][1])))}
 for($index=0;$index-lt 5;$index++){
  Require ([DateTimeOffset]::UtcNow-ge $notBefore-and [DateTimeOffset]::UtcNow-lt $expiresAt)
  $null=NoReparse $base;PrivateAcl $base $sid.Value
  $security=New-Object Security.AccessControl.FileSecurity;$security.SetOwner($sid);$security.SetAccessRuleProtection($true,$false)
  foreach($identity in @($sid,(New-Object Security.Principal.SecurityIdentifier('S-1-5-18')))){$security.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($identity,'FullControl','Allow')))}
  $target=Join-Path $base $names[$index][1]
  $stream=New-Object IO.FileStream($target,[IO.FileMode]::CreateNew,[Security.AccessControl.FileSystemRights]::Write,[IO.FileShare]::Read,4096,[IO.FileOptions]::WriteThrough,$security)
  try{$stream.Write($buffers[$index],0,$buffers[$index].Length);$stream.Flush($true)}finally{$stream.Dispose()}
  $null=NoReparse $target;PrivateAcl $target $sid.Value;Require ([Late05PublicationMetadata]::Links($target)-eq 1)
  Require ((Digest ([IO.File]::ReadAllBytes($target)))-ceq $request.rows[$index].sha256)
  $published.Add([ordered]@{name=$names[$index][1];sha256=$request.rows[$index].sha256;observedAt=[DateTime]::UtcNow.ToString('o');privateAclVerified=$true;createOnly=$true})
 }
 Require ([DateTimeOffset]::UtcNow-lt $expiresAt)
 [Console]::Out.Write(([ordered]@{schema='forge.h444-er1-inspection05-late-publication-result.v1';status='PUBLISHED';operationId=$operation;rows=$published.ToArray();recordedAt=[DateTime]::UtcNow.ToString('o');deleted=$false;overwritten=$false;certified=$false}|ConvertTo-Json -Depth 8 -Compress))
}catch{
 [Console]::Out.Write(([ordered]@{schema='forge.h444-er1-inspection05-late-publication-result.v1';status='HOLD';operationId=$operation;completedPublications=$published.ToArray();observedAt=[DateTime]::UtcNow.ToString('o');partialNewMetadataPreserved=$true;deleted=$false;overwritten=$false;certified=$false}|ConvertTo-Json -Depth 8 -Compress));exit 1
}
