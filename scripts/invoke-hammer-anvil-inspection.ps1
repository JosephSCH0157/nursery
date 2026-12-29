[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(469,470)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Preflight','PostVerify','Apply')][string]$Action,
  [string]$ExpectedProtectedSha256
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Action -eq 'Apply') { throw 'Apply held pending genuine H upgrade evidence, reviewed parity and certified version-specific release authority.' }
if (($Action -eq 'PostVerify' -or $Stage -eq 470) -and $ExpectedProtectedSha256 -cnotmatch '^[a-f0-9]{64}$') {
  throw 'Supply the protected state digest from the preceding successful check.'
}
$repo=Split-Path -Parent $PSScriptRoot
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
$plan=node "$PSScriptRoot/prepare-hammer-anvil-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
$expected=$Stage
if ($Action -eq 'Preflight') { $expected-- }
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column
}
Invoke-WithForgeManagedDatabaseCredential -Operation {
  & "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | Out-Null
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  $tables=@('canonical_recordings','recording_revisions','episodes','hammer_workpiece_state','hammer_take_adoption_receipts',
    'owner_operating_budgets','owner_operating_budget_revisions','owner_cost_operations','owner_cost_provider_attempts',
    'owner_cost_attempt_events','owner_cost_valuations','account_balances','accounting_journal_entries','accounting_journal_events',
    'ai_credit_ledger','ai_credit_reservations','funding_reservations','aggregate_exposure_opening_commitments')
  $parts=foreach ($table in $tables) {
    "(select coalesce(string_agg(h,'' order by h),'') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from tongs.$table t) rows_to_check)"
  }
  $sql="select encode(sha256(convert_to(concat_ws('|',"+($parts -join ',')+"),'UTF8')),'hex') as protected"
  $digest=(Read-InspectionRows $sql 'protected').protected
  if ($digest -cnotmatch '^[a-f0-9]{64}$' -or ($ExpectedProtectedSha256 -and $ExpectedProtectedSha256 -cne $digest)) { throw 'Protected state changed. Stop for reconciliation.' }
  if ($expected -ge 469) {
    $hammer=@'
select case when (select relrowsecurity from pg_class where oid='tongs.hammer_parked_revisions'::regclass)
 and not has_table_privilege('authenticated','tongs.hammer_parked_revisions','select,insert,update,delete')
 and not has_table_privilege('anon','tongs.hammer_parked_revisions','select,insert,update,delete')
 and bool_and(has_function_privilege('authenticated',fn,'execute') and not has_function_privilege('anon',fn,'execute'))
 then 1 else 0 end as verified from unnest(array['tongs.list_hammer_retained_takes(uuid,uuid)',
 'tongs.select_hammer_retained_take(uuid,uuid,uuid,uuid,text)','tongs.adopt_latest_kept_take_for_hammer(uuid,uuid,text)']) fn
'@
    if ((Read-InspectionRows $hammer 'verified').verified -ne '1') { throw 'Hammer surface differs.' }
  }
  if ($expected -eq 470) {
    $asr=@'
select case when has_function_privilege('service_role',reader,'execute')
 and not has_function_privilege('service_role',guard,'execute')
 and not has_function_privilege('authenticated',reader,'execute')
 and not has_function_privilege('anon',reader,'execute')
 and not has_function_privilege('authenticated',guard,'execute')
 and not has_function_privilege('anon',guard,'execute')
 and position('anvil-single-block-v1' in pg_get_functiondef(reader))>0
 then 1 else 0 end as verified from (select 'tongs.read_anvil_operating_allowance(uuid,text,text,text)'::regprocedure reader,
 'tongs._assert_anvil_operating_allowance(uuid,uuid,uuid,text,text,text,numeric,bigint,uuid)'::regprocedure guard) f
'@
    if ((Read-InspectionRows $asr 'verified').verified -ne '1') { throw 'ASR surface differs.' }
  }
  if ($Action -eq 'Preflight') {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
  [ordered]@{action=$Action;stage=$Stage;candidate=$plan.head;project=$plan.project;installed=$expected;head=$history[-1].version;
    protectedSha256=$digest;migration=$plan.migration;applyAuthorized=$false} | ConvertTo-Json -Compress
}
