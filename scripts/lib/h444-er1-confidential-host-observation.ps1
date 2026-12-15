# Identity/metadata/DACL observation only. No evidence content read or mutation.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$result=@{schema='forge.h444-er1-windows-context.v1';verified=$false;status='HOLD';reason='CONTEXT_OR_ACL_REJECTED'}
function Require($condition){if(-not $condition){throw 'CONTEXT_OR_ACL_REJECTED'}}
function HashText([string]$s){$b=[Text.Encoding]::UTF8.GetBytes($s);$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($b))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
function NoReparse($item){
 Require (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)
 $cursor=if($item.PSIsContainer){$item.Parent}else{$item.Directory}
 while($null -ne $cursor){Require (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0);$cursor=$cursor.Parent}
}
function PrivateAcl([string]$path,[string]$sid){
 $acl=Get-Acl -LiteralPath $path;Require ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ceq $sid)
 $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]));Require ($rules.Count -ge 2)
 $combined=@{};$combined[$sid]=[int64]0;$combined['S-1-5-18']=[int64]0
 foreach($ace in $rules){
  $principal=$ace.IdentityReference.Value
  Require ($ace.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow -and ($ace.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -eq 0)
  Require ($principal -ceq $sid -or $principal -ceq 'S-1-5-18')
  $combined[$principal]=$combined[$principal] -bor [int64]$ace.FileSystemRights
 }
 $full=[int64][Security.AccessControl.FileSystemRights]::FullControl
 foreach($principal in @($sid,'S-1-5-18')){Require (($combined[$principal] -band $full) -eq $full)}
 $sections=[Security.AccessControl.AccessControlSections]::Owner -bor [Security.AccessControl.AccessControlSections]::Group -bor [Security.AccessControl.AccessControlSections]::Access
 HashText ('forge.h444-er1-object-acl.v1'+[char]0+$acl.GetSecurityDescriptorSddlForm($sections))
}
try{
 $inputStream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$deadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
 while($true){$left=[int]($deadline-[DateTimeOffset]::UtcNow).TotalMilliseconds;Require ($left -gt 0);$read=$inputStream.ReadAsync($chunk,0,$chunk.Length);Require ($read.Wait($left));$count=$read.Result;if($count -eq 0){break};Require ($all.Length+$count -le 131072);$all.Write($chunk,0,$count)}
 try{$decoder=New-Object Text.UTF8Encoding($false,$true);$request=$decoder.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose();[Array]::Clear($chunk,0,$chunk.Length)}
 Require ($request.action -is [string] -and $request.action -cin @('identity','verifyFiles'))
 $identity=[Security.Principal.WindowsIdentity]::GetCurrent();$sid=$identity.User.Value;Require ($sid -cmatch '^S-1-[0-9-]+$')
 $machine=[Environment]::MachineName;$guid=Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid
 Require ($machine -is [string] -and $machine.Length -gt 0 -and $guid -is [string] -and $guid.Length -gt 0)
 $accountHash=HashText ('forge.h444-er1-account-context.v1'+[char]0+$sid)
 $hostHash=HashText ('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+$machine)
 if($request.action -ceq 'identity'){$result=[ordered]@{schema='forge.h444-er1-windows-context.v1';verified=$true;accountContextSha256=$accountHash;hostContextSha256=$hostHash}}
 else{
  $base='D:\nursery\nursery\.git\forge-private-evidence'
  $legacy=$base+'\h444-acquisition\managed-owner-supervised-7b72ae06-attempt-02\evidence.h444enc'
  Require ($request.paths -is [Array] -and $request.paths.Count -ge 1 -and $request.paths.Count -le 80)
  $baseItem=Get-Item -LiteralPath $base -Force;Require ($baseItem.PSIsContainer);NoReparse $baseItem
  $seen=@{};$metadata=@()
  foreach($path in $request.paths){
   Require ($path -is [string] -and $path.Length -le 1024 -and $path -cmatch '^[A-Za-z]:[\\/][^:\r\n\x00]+$')
   $full=[IO.Path]::GetFullPath($path);Require ($full.StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase))
   $relative=$full.Substring($base.Length+1).Replace('\','/');$parts=$relative.Split('/')
   $allowedLegacy=$full.Equals($legacy,[StringComparison]::OrdinalIgnoreCase)
   $inventoryName=$false
   $custodyRoot=if($allowedLegacy){[IO.Path]::GetDirectoryName($legacy)}else{$base+'\'+$parts[0]}
   if(-not $allowedLegacy){
    $inventoryName=$parts[-1] -cmatch '^(?:h444-er1-inspection|partial)-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.h444enc$'
    Require ($parts.Length -ge 2 -and $parts[0] -cmatch '^h444-er1-[A-Za-z0-9._-]{1,100}$' -and ($parts[-1] -cmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.json$' -or $inventoryName))
    foreach($part in $parts){Require ($part -cmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,155}$' -and $part -cne '.' -and $part -cne '..')}
   }
   $key=$full.ToLowerInvariant();Require (-not $seen.ContainsKey($key));$seen[$key]=$true
   $item=Get-Item -LiteralPath $full -Force;Require (-not $item.PSIsContainer);NoReparse $item
   $emptyInventorySlot=$inventoryName -and $parts[-1] -cmatch '^partial-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.h444enc$'
   Require ($item.Length -ge $(if($emptyInventorySlot){0}else{1}) -and $item.Length -le $(if($allowedLegacy){139460608}elseif($inventoryName){33619968}else{4194304}))
   # The selected custody root has owner/SYSTEM-only ACLs. Ancestors outside
   # that root remain subject to no-reparse checks, never a new ACL policy.
   for($dir=$item.Directory;$null -ne $dir -and $dir.FullName.Length -ge $custodyRoot.Length;$dir=$dir.Parent){[void](PrivateAcl $dir.FullName $sid)}
   $metadata+=,[ordered]@{relativePathSha256=(HashText ('forge.h444-er1-private-path.v1'+[char]0+$relative.ToLowerInvariant()));length=$item.Length;lastWriteUtcTicks=$item.LastWriteTimeUtc.Ticks.ToString();aclSha256=(PrivateAcl $full $sid)}
  }
  $ordered=@($metadata|Sort-Object -Property relativePathSha256)
  $result=[ordered]@{schema='forge.h444-er1-file-acl-observation.v1';verified=$true;fileCount=$ordered.Count;accountContextSha256=$accountHash;metadataSha256=(HashText (ConvertTo-Json -InputObject $ordered -Depth 6 -Compress))}
 }
}catch{}
[Console]::Out.WriteLine(($result|ConvertTo-Json -Depth 8 -Compress))
