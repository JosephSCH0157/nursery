[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(474)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Observe','Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Action -ne 'Apply' -and $Authorization){throw 'Authorization only belongs to Apply.'}
if ($Action -eq 'Apply' -and $Authorization -cne 'APPLY-HENRY-474-6fe88916') { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/henry-474'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-Henry474Evidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-Henry474Gate([string]$Phase){
  Confirm-Henry474Evidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $binding=if($Phase -in @('preflight','consume','close','confirm')){$script:ObservedSha256}else{'unused'}
  $token=if($Phase -eq 'consume'){$Authorization}else{'unused'}
  $gate=node "$PSScriptRoot/verify-henry-474-release.mjs" $Stage $Phase $dir $binding $Candidate $token | ConvertFrom-Json
  if ($LASTEXITCODE -or !$gate -or $gate.candidate -cne $Candidate) {throw 'Release evidence rejected.'}
  return $gate
  } finally { $env:SUPABASE_DB_PASSWORD=$inherited; $inherited=$null }
}
. "$PSScriptRoot/lib/forge-managed-credential.ps1"
. "$PSScriptRoot/lib/forge-supabase-cli.ps1"
$base=Join-Path $repo '.git/forge-private-evidence'
foreach ($parent in @("$repo/.git",$base)) {
  if ((Get-Item -Force -LiteralPath $parent).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected evidence redirection.' }
}
$dir=Join-Path $base ("inspection-$Stage-"+[guid]::NewGuid())
New-Item -ItemType Directory -Path $dir | Out-Null
$acl=Get-Acl $dir
$acl.SetAccessRuleProtection($true,$false)
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
Set-Acl -LiteralPath $dir -AclObject $acl
$acl=Get-Acl $dir
if (!$acl.AreAccessRulesProtected -or @($acl.Access).Count -ne 1 -or $acl.Access[0].IdentityReference.Translate([Security.Principal.SecurityIdentifier]) -ne $sid) { throw 'Private directory required.' }
$plan=node "$PSScriptRoot/prepare-henry-474-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
if($plan.head -cne $Candidate -or $plan.project -cne 'wtvdjndyxegudufrompx'){throw 'Unverified prefix.'}
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  $rows=@(ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column)
  if($Column -ne 'version' -and $rows.Count -ne 1){throw "Unexpected $Column cardinality."}
  return $rows
}
function Read-Henry474Lineage {
  & "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | ConvertFrom-Json
}
function Test-Henry474State {
  param([int]$expected,[bool]$dryRun)
  $lineage=Read-Henry474Lineage
  if(!$lineage.ok -or $lineage.cliVersion -ne '2.84.2' -or $lineage.databaseMarker -cne 'historical-v1' -or $lineage.migrationCount -ne 474){throw 'Historical lineage mismatch.'}
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if ($expected -notin @(473,474)) { throw 'Unexpected stage.' }
  $script:ObservedCount=$history.Count
  if ($Action -eq 'PostVerify' -and $history.Count -eq 473) { $expected=473 }
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  if($dryRun) {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
  $sql=Get-Content -Raw "$PSScriptRoot/lib/henry-474-protected.sql"
  $digest=(Read-InspectionRows $sql 'protected').protected
  if ($digest -cnotmatch '^[a-f0-9]{64}$' -or ($ExpectedProtectedSha256 -and $ExpectedProtectedSha256 -cne $digest)) { throw 'Protected state changed. Stop for reconciliation.' }
  $surface="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/anvil-472-surface.sql")
  $pin='138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b'
  if ((Read-InspectionRows $surface 'surface').surface -cne $pin){throw 'Accounting dependency, grant or policy drift.'}
  $control=@'
select (tongs._platform_owner_entitled('42c3de1d-bd24-41fe-abd9-640f17518b2c')
 and tongs._current_financial_environment()='test'
 and not exists(select from pg_locks where not granted and database=(select oid from pg_database where datname=current_database())))::int as ok
'@
  if ((Read-InspectionRows $control 'ok').ok -ne '1'){throw 'Owner, financial or lock checks failed.'}
  $henry="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/henry-473-surface.sql")
  $target=if($expected -eq 473){'183:1:3:2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072'}else{'259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d'}
  $measured=(Read-InspectionRows $henry 'surface').surface
  if($measured -cne $target){throw "Henry dependency drift at $expected."}
  $inactive=@'
select (not has_column_privilege('authenticated','tongs.hammer_transcription_operations','complete_wholesale_ceiling_micros','SELECT')
 and has_column_privilege('authenticated','tongs.hammer_transcription_operations','state','SELECT')
 and not exists(select from tongs.anvil_terms)
 and exists(select from supabase_migrations.schema_migrations where version='20261231091702' and name='henry_operating_authority')
 and exists(select from tongs.account_admissions where user_id='42c3de1d-bd24-41fe-abd9-640f17518b2c' and effective_state='admitted')
 and exists(select from supabase_migrations.schema_migrations where version='20261230112521' and name='anvil_customer_accounting'))::int as inactive
'@
  if ((Read-InspectionRows $inactive 'inactive').inactive -ne '1'){throw 'Unexpected exposure, predecessor or activation.'}
  $incident=Get-Content -Raw "$PSScriptRoot/lib/henry-474-continuity.sql"
  $script:Deadline=(Read-InspectionRows $incident 'rehearsal').rehearsal
  if($script:Deadline -cne '2027-01-01T16:11:58.704Z'){throw 'Henry rehearsal continuity mismatch.'}
  if ($expected -eq 474) {
    $post=Get-Content -Raw "$PSScriptRoot/lib/henry-474-post.sql"
    if ((Read-InspectionRows $post 'verified').verified -ne '1'){throw 'Installed Henry identity, RLS, grants or terms mismatch.'}
  }
  $script:ObservedSha256=$digest
}
# The lock covers repeat inspection, the exclusive claim, push and automatic
# postflight. Lock release never releases a consumed authorization.
function Invoke-Henry474Sequence {
  $phase=switch ($Action) {
    'Observe' {'observe'}
    'Preflight' {'inspect'}
    'Apply' {'check'}
    'PostVerify' {'verify'}
    default {throw 'Unknown phase.'}
  }
  $gate=Read-Henry474Gate $phase
  $ExpectedProtectedSha256=$gate.protectedSha256
  $script:ObservedSha256=$null
  $script:ObservedCount=0
  $script:Deadline=$null
  if($Action -ne 'PostVerify'){
    Test-Henry474State 473 ($Action -ne 'Observe')
  }
  if($Action -eq 'Observe'){
    Read-Henry474Gate 'observe' | Out-Null
  }
  if($Action -eq 'Preflight'){
    Read-Henry474Gate 'preflight' | Out-Null
  }
  if($Action -eq 'Apply'){
    $cli=Resolve-ForgeSupabaseExecutable
    $claim=Read-Henry474Gate 'consume'
    $readOnly=$env:PGOPTIONS
    try {
      if (!$claim -or !$claim.deadline -or $claim.protectedSha256 -cne $ExpectedProtectedSha256) {throw 'Claim mismatch.'}
      $env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
      if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge [long]$claim.deadline){throw 'Window closed.'}
      $push=Invoke-ForgeSupabaseCli -Executable $cli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
      if($push.ExitCode -ne 0){throw 'Dispatch failed.'}
    } catch {
      Write-Henry474Stop 'dispatch-unconfirmed'
      throw 'Window spent. Inspect with PostVerify. Never retry.'
    } finally { $env:PGOPTIONS=$readOnly }
  }
  if($Action -in @('Apply','PostVerify')){
    try {
      Test-Henry474State 474 $false
      if($script:ObservedCount -ne 474){throw '473 remains installed. No retry.'}
      if($Action -eq 'Apply'){Read-Henry474Gate 'close' | Out-Null}else{Read-Henry474Gate 'confirm' | Out-Null}
    } catch {
      Write-Henry474Stop 'post-verification-incomplete'
      throw "Window spent. Post-verification incomplete. Reconcile without retry. $($_.Exception.Message)"
    }
  }
  [ordered]@{action=$Action;stage=$script:ObservedCount;candidate=$Candidate;project=$plan.project;
    protectedSha256=$script:ObservedSha256;migration=$plan.migration;verified=$true;
    rehearsal='paused';expiresAt=$script:Deadline;expired=([DateTimeOffset]::UtcNow -ge [DateTimeOffset]::Parse($script:Deadline));
    consumedAttempts=1;unusedAttempts=9;heldMicros=5120;budgetMicros=51200;observedAt=[DateTime]::UtcNow.ToString('o')
  } | ConvertTo-Json -Compress
}

function Write-Henry474Stop {
  param([string]$Reason)
  $record=@{action=$Action;candidate=$Candidate;reason=$Reason;at=[DateTime]::UtcNow.ToString('o');
    observedVersionCount=$script:ObservedCount;inspection=(Split-Path -Leaf $dir)} | ConvertTo-Json -Compress
  $file=Join-Path $evidence ("stop-"+[guid]::NewGuid()+".json")
  $stream=[IO.File]::Open($file,'CreateNew','Write','None')
  try{$stream.Write([Text.Encoding]::UTF8.GetBytes($record));$stream.Flush($true)}finally{$stream.Dispose()}
}
function Open-Henry474Lock {
  $path=Join-Path $evidence 'execution.lock'
  return [IO.File]::Open($path,'OpenOrCreate','ReadWrite','None')
}
Confirm-Henry474Evidence
$lock=Open-Henry474Lock
$previousOptions=$env:PGOPTIONS
try {
  $env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000 -c default_transaction_read_only=on'
  Invoke-WithForgeManagedDatabaseCredential -Operation { Invoke-Henry474Sequence }
} finally { $env:PGOPTIONS=$previousOptions; $lock.Dispose() }
