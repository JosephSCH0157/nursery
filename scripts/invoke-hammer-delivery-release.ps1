[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(476,477,478)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Observe','Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
# Preserve the superseded Supabase-only procedure and its offline tests for audit.
# Neither proposal has a promoted, executable successor at the hosted predecessor.
if ($Stage -eq 478) { throw '478 withheld. Provider-aware promotion, pins and a new exact authorization required.' }
if ($Action -ne 'Apply' -and $Authorization){throw 'Authorization only belongs to Apply.'}
$required=if($Stage -eq 476){'APPLY-HEARTH-476-52903cf2'}elseif($Stage -eq 477){'APPLY-TONGS-477-e6d1c0f0'}else{'APPLY-HAMMER-478-c2f4fd18'}
if ($Action -eq 'Apply' -and $Authorization -cne $required) { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/hammer-delivery'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-HammerDeliveryEvidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-HammerDeliveryGate([string]$Phase){
  Confirm-HammerDeliveryEvidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $binding=if($Phase -in @('preflight','consume','close','confirm')){$script:ObservedSha256}else{'unused'}
  $token=if($Phase -eq 'consume'){$Authorization}else{'unused'}
  $gate=node "$PSScriptRoot/verify-hammer-delivery-release.mjs" $Stage $Phase $dir $binding $Candidate $token | ConvertFrom-Json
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
$plan=node "$PSScriptRoot/prepare-hammer-delivery-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
if($plan.head -cne $Candidate -or $plan.project -cne 'wtvdjndyxegudufrompx'){throw 'Unverified prefix.'}
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  $rows=@(ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column)
  if($Column -ne 'version' -and $rows.Count -ne 1){throw "Unexpected $Column cardinality."}
  return $rows
}
function Read-HammerDeliveryLineage {
  & "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | ConvertFrom-Json
}
function Test-HammerDeliveryState {
  param([int]$expected,[bool]$dryRun)
  $lineage=Read-HammerDeliveryLineage
  if(!$lineage.ok -or $lineage.cliVersion -ne '2.84.2' -or $lineage.databaseMarker -cne 'historical-v1' -or $lineage.migrationCount -ne [math]::Max($Stage,477)){throw 'Historical lineage mismatch.'}
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if ($expected -notin @(($Stage-1),$Stage)) { throw 'Unexpected stage.' }
  $script:ObservedCount=$history.Count
  if ($Action -eq 'PostVerify' -and $history.Count -eq ($Stage-1)) { $expected=$Stage-1 }
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  if($dryRun) {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
  $script:HistoryEvidence=[ordered]@{
    lineage='historical-v1';cliVersion=$lineage.cliVersion;count=$history.Count
    first=$history[0].version;last=$history[-1].version
    versionsSha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes(($history.version -join ',')))).ToLowerInvariant()
    dryRunOrder=@(if($dryRun){Split-Path -Leaf $plan.migration.path})
  }
  $sql=Get-Content -Raw "$PSScriptRoot/lib/hammer-475-protected.sql"
  $extra=Get-Content "$PSScriptRoot/lib/hammer-delivery-extra.sql"
  if ($Stage -eq 476) { $extra=$extra[0..($extra.Length-2)] }
  if ($Stage -eq 478) {
    foreach($table in 'asset_metadata_repairs','workpiece_jobs','hammer_video_render_attempts','hammer_video_render_operations'){
      $extra+="union all select 'tongs.$table',encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') from tongs.$table t"
    }
  }
  $match=[regex]::Match($sql,'\)\s*select encode\(sha256\(convert_to\(coalesce\(string_agg')
  if(!$match.Success){throw 'Invalid protected query.'}
  $sql='set search_path=pg_catalog;'+$sql.Insert($match.Index,($extra -join "`n")+"`n")
  $digest=(Read-InspectionRows $sql 'protected').protected
  if ($digest -cnotmatch '^[a-f0-9]{64}$' -or ($ExpectedProtectedSha256 -and $ExpectedProtectedSha256 -cne $digest)) { throw 'Protected state changed. Stop for reconciliation.' }
  $surface="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/anvil-472-surface.sql")
  $pin='138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b'
  if($expected -eq 478){
    # Preserve the original financial projection. The additional trigger
    # itself is covered by the separately pinned successor surface.
    $surface=$surface.Replace('and not t.tgisinternal',"and not t.tgisinternal and not (r.relname='hammer_video_render_operations' and t.tgname='hammer_operation_transition')")
  }
  if ((Read-InspectionRows $surface 'surface').surface -cne $pin){throw 'Accounting dependency, grant or policy drift.'}
  $control=@'
select (tongs._platform_owner_entitled('42c3de1d-bd24-41fe-abd9-640f17518b2c')
 and tongs._current_financial_environment()='test'
 and not exists(select from pg_locks where not granted and database=(select oid from pg_database where datname=current_database())))::int as ok
'@
  if ((Read-InspectionRows $control 'ok').ok -ne '1'){throw 'Owner, financial or lock checks failed.'}
  $henry="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/henry-473-surface.sql")
  $target='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d'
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
  $prior=Get-Content -Raw "$PSScriptRoot/lib/hammer-475-predecessor.sql"
  if ((Read-InspectionRows $prior 'verified').verified -ne '1'){throw '474 identity or financial permissions changed.'}
  $hammer="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/hammer-475-surface.sql")
  if ((Read-InspectionRows $hammer 'hammer').hammer -cne '475'){throw 'Hammer routine, grants or installed statements changed.'}
  $delivery="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/hammer-delivery-surface.sql")
  # Require the exact hosted byte representation AND the original Linux
  # fingerprint. Change only the old text-array overload for the latter.
  $deliveryIndex=[math]::Min($expected,477)-475
  $raw=$delivery.Replace(' as delivery from rows',' as hosted from rows')
  if((Read-InspectionRows $raw 'hosted').hosted -cne $plan.hostedSurfaces[$deliveryIndex]){throw 'Hosted delivery bytes changed.'}
  $delivery=$delivery.Replace('pg_get_functiondef(p.oid)',"case when p.oid='tongs.has_workspace_role(uuid,text[])'::regprocedure then replace(pg_get_functiondef(p.oid),chr(13)||chr(10),chr(10)) else pg_get_functiondef(p.oid) end")
  if((Read-InspectionRows $delivery 'delivery').delivery -cne $plan.surfaces[$deliveryIndex]){throw 'Installed statements or access controls changed.'}
  if($Stage -eq 478){
    $scoped="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/hammer-478-surface.sql")
    $pin478=if($expected -eq 478){$plan.longFormSurface}else{'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}
    if((Read-InspectionRows $scoped 'successor').successor -cne $pin478){throw 'Long-form registration or access drift.'}
    if($expected -eq 478){
      if((Read-InspectionRows 'select (select count(*) from tongs.hammer_picture_checkpoints)+(select count(*) from tongs.hammer_import_transfers) as newrows' 'newrows').newrows -cne '0'){throw 'Unexpected transfer records.'}
    }
  }elseif($expected -eq $Stage){
    $table=if($Stage -eq 476){'visual_group_decisions'}else{'asset_metadata_repairs'}
    if((Read-InspectionRows "select count(*) as newrows from tongs.$table" 'newrows').newrows -cne '0'){throw 'Unexpected initial data.'}
  }
  $script:ObservedSha256=$digest
}
# The lock covers repeat inspection, the exclusive claim, push and automatic
# postflight. Lock release never releases a consumed authorization.
function Invoke-HammerDeliverySequence {
  $phase=switch ($Action) {
    'Observe' {'observe'}
    'Preflight' {'inspect'}
    'Apply' {'check'}
    'PostVerify' {'verify'}
    default {throw 'Unknown phase.'}
  }
  $gate=Read-HammerDeliveryGate $phase
  $ExpectedProtectedSha256=$gate.protectedSha256
  $script:ObservedSha256=$null
  $script:ObservedCount=0
  $script:HistoryEvidence=$null
  if($Action -ne 'PostVerify'){
    Test-HammerDeliveryState ($Stage-1) ($Action -ne 'Observe')
  }
  if($Action -eq 'Observe'){
    Read-HammerDeliveryGate 'observe' | Out-Null
  }
  if($Action -eq 'Preflight'){
    Read-HammerDeliveryGate 'preflight' | Out-Null
  }
  if($Action -eq 'Apply'){
    $cli=Resolve-ForgeSupabaseExecutable
    $claim=Read-HammerDeliveryGate 'consume'
    $readOnly=$env:PGOPTIONS
    try {
      if (!$claim -or !$claim.deadline -or $claim.protectedSha256 -cne $ExpectedProtectedSha256) {throw 'Claim mismatch.'}
      $env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
      if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge [long]$claim.deadline){throw 'Window closed.'}
      $push=Invoke-ForgeSupabaseCli -Executable $cli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
      if($push.ExitCode -ne 0){throw 'Dispatch failed.'}
    } catch {
      $diagnostic=$_.Exception.Message
      if ($diagnostic -cnotmatch '^Supabase command failed \(exit -?\d+; diagnostics: [a-zA-Z0-9_, -]*\)\. Output withheld\.$'){$diagnostic='No safe CLI diagnostic available.'}
      Write-HammerDeliveryStop 'dispatch-unconfirmed' $diagnostic
      throw 'Window spent. Inspect with PostVerify. Never retry.'
    } finally { $env:PGOPTIONS=$readOnly }
  }
  if($Action -in @('Apply','PostVerify')){
    try {
      Test-HammerDeliveryState $Stage $false
      if($script:ObservedCount -ne $Stage){throw 'Predecessor remains installed. No retry.'}
      if($Action -eq 'Apply'){Read-HammerDeliveryGate 'close' | Out-Null}else{Read-HammerDeliveryGate 'confirm' | Out-Null}
    } catch {
      Write-HammerDeliveryStop 'post-verification-incomplete'
      throw "Window spent. Post-verification incomplete. Reconcile without retry. $($_.Exception.Message)"
    }
  }
  [ordered]@{action=$Action;stage=$script:ObservedCount;candidate=$Candidate;project=$plan.project;
    history=$script:HistoryEvidence;protectedSha256=$script:ObservedSha256;migration=$plan.migration;verified=$true;
    observedAt=[DateTime]::UtcNow.ToString('o')
  } | ConvertTo-Json -Depth 5 -Compress
}

function Write-HammerDeliveryStop {
  param([string]$Reason,[string]$Diagnostic='')
  $record=@{action=$Action;candidate=$Candidate;reason=$Reason;diagnostic=$Diagnostic;history=$script:HistoryEvidence;at=[DateTime]::UtcNow.ToString('o');
    observedVersionCount=$script:ObservedCount;inspection=(Split-Path -Leaf $dir)} | ConvertTo-Json -Depth 5 -Compress
  $file=Join-Path $evidence ("stop-"+[guid]::NewGuid()+".json")
  $stream=[IO.File]::Open($file,'CreateNew','Write','None')
  try{$stream.Write([Text.Encoding]::UTF8.GetBytes($record));$stream.Flush($true)}finally{$stream.Dispose()}
}
function Open-HammerDeliveryLock {
  $path=Join-Path $evidence 'execution.lock'
  return [IO.File]::Open($path,'OpenOrCreate','ReadWrite','None')
}
Confirm-HammerDeliveryEvidence
$lock=Open-HammerDeliveryLock
$previousOptions=$env:PGOPTIONS
try {
  $env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000 -c default_transaction_read_only=on'
  Invoke-WithForgeManagedDatabaseCredential -Operation { Invoke-HammerDeliverySequence }
} finally { $env:PGOPTIONS=$previousOptions; $lock.Dispose() }
