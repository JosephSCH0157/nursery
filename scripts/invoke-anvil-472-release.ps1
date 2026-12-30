[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(472)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Action -eq 'Apply' -and $Authorization -cne 'APPLY-ANVIL-472-5af0f120') { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/anvil-472'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-Anvil472Evidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-Anvil472Gate([string]$Phase){
  Confirm-Anvil472Evidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $binding=if($Phase -eq 'consume'){$ObservedSha256}else{'unused'}
  $gate=node "$PSScriptRoot/verify-anvil-472-release.mjs" $Stage $Phase $dir $binding | ConvertFrom-Json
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
$plan=node "$PSScriptRoot/prepare-anvil-472-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
$phase=if($Action -eq 'PostVerify'){'verify'}elseif($Action -eq 'Preflight'){'inspect'}else{'check'}
$gate=Read-Anvil472Gate $phase
$ExpectedProtectedSha256=$gate.protectedSha256
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column
}
function Test-Anvil472State([int]$expected,[bool]$dryRun) {
  & "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | Out-Null
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  $tables=@('canonical_recordings','recording_revisions','episodes','hammer_workpiece_state','hammer_take_adoption_receipts','owner_operating_budgets','owner_operating_budget_revisions','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','owner_cost_valuations','account_balances','accounting_journal_entries','accounting_journal_events','ai_credit_ledger','ai_credit_reservations','funding_reservations','aggregate_exposure_opening_commitments','account_authority_classifications','account_admissions','billing_subscriptions','funding_reservation_events','workpiece_files','hammer_parked_revisions','workspaces','workspace_members','subscription_cycle_receipts','subscription_cycle_adjustments','subscription_service_periods','subscription_refresh_commits','anvil_recording_completion_requests','platform_owner_budget_scopes','hammer_transcription_operations')
  $parts=foreach ($table in $tables) {
    "(select coalesce(string_agg(h,'' order by h),'') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from tongs.$table t) rows_to_check)"
  }
  $parts+="(select coalesce(string_agg(h,'' order by h),'') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from storage.objects t) storage_meta)"
  $sql="select encode(sha256(convert_to(concat_ws('|',"+($parts -join ',')+"),'UTF8')),'hex') as protected"
  $digest=(Read-InspectionRows $sql 'protected').protected
  if ($digest -cnotmatch '^[a-f0-9]{64}$' -or ($ExpectedProtectedSha256 -and $ExpectedProtectedSha256 -cne $digest)) { throw 'Protected state changed. Stop for reconciliation.' }
  $surface="set search_path=pg_catalog;"+(Get-Content -Raw "$PSScriptRoot/lib/anvil-472-surface.sql")
  $pin=if($expected -eq 471){'0f6787e59921387d560bea61a537d4cff49537e2aed5b6cb2606e71077f1419d'}else{'4fb09b15766d6e0f6d58d6f346d3fbd4bf4fc1b58113b0519cd392cfe22e2825'}
  if ((Read-InspectionRows $surface 'surface').surface -cne $pin){throw 'Accounting dependency, grant or policy drift.'}
  $control=@'
select (tongs._platform_owner_entitled('42c3de1d-bd24-41fe-abd9-640f17518b2c')
 and tongs._current_financial_environment()='test'
 and not exists(select from pg_locks where not granted and database=(select oid from pg_database where datname=current_database())))::int as ok
'@
  if ((Read-InspectionRows $control 'ok').ok -ne '1'){throw 'Owner, financial or lock checks failed.'}
  if ($expected -eq 472) {
    $inactive=@'
select (not has_column_privilege('authenticated','tongs.hammer_transcription_operations','complete_wholesale_ceiling_micros','SELECT')
 and not exists(select from tongs.anvil_terms)
 and not exists(select from tongs.anvil_sponsors)
 and not exists(select from tongs.anvil_periods)
 and not exists(select from tongs.anvil_holds)
 and not exists(select from tongs.anvil_notices)
 and not exists(select from tongs.anvil_capacity)
 and not exists(select from tongs.anvil_sessions)
 and not exists(select from tongs.anvil_reporting_boundaries)
 and not exists(select from tongs.anvil_observations))::int as inactive
'@
    if ((Read-InspectionRows $inactive 'inactive').inactive -ne '1'){throw 'Unexpected exposure or activation.'}
  }
  $script:ObservedSha256=$digest
  if ($dryRun) {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
}
$previousOptions=$env:PGOPTIONS
try {
$env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
Invoke-WithForgeManagedDatabaseCredential -Operation {
  if($Action -ne 'PostVerify'){Test-Anvil472State ($Stage-1) $true}
  if($Action -eq 'Preflight'){
    $receipt=Join-Path $evidence 'APPLY-ANVIL-472-5af0f120-preflight.json'
    $record=@{identity=$gate.identity;checkedAt=[DateTime]::UtcNow.ToString('o');protectedSha256=$ObservedSha256} | ConvertTo-Json -Depth 5
    $stream=[IO.File]::Open($receipt,[IO.FileMode]::CreateNew)
    try { $bytes=[Text.Encoding]::UTF8.GetBytes($record); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
  }
  if($Action -eq 'Apply'){
    # Claim once before dispatch. Any subsequent failure requires reconciliation.
    Read-Anvil472Gate 'consume' | Out-Null
    $push=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
    if($push.ExitCode -ne 0){throw 'Apply uncertain. Stop and inspect history.'}
  }
  if($Action -ne 'Preflight'){
    Test-Anvil472State $Stage $false
    if($Action -eq 'Apply'){Read-Anvil472Gate 'close' | Out-Null}
  }
  [ordered]@{action=$Action;stage=$Stage;candidate=$Candidate;project=$plan.project;
    protectedSha256=$ObservedSha256;migration=$plan.migration;verified=$true} | ConvertTo-Json -Compress
}
} finally { $env:PGOPTIONS=$previousOptions }
