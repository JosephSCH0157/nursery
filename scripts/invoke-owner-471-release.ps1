[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(471)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Action -eq 'Apply' -and $Authorization -cne 'APPLY-OWNER-471-79513527') { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/hammer-469-20261229T191300Z'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-Owner471Evidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-Owner471Gate([string]$Phase){
  Confirm-Owner471Evidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $gate=node "$PSScriptRoot/verify-owner-471-release.mjs" $Stage $Phase $dir | ConvertFrom-Json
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
$plan=node "$PSScriptRoot/prepare-owner-471-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
$phase=if($Action -eq 'PostVerify'){'verify'}else{'check'}
$gate=Read-Owner471Gate $phase
$ExpectedProtectedSha256=$gate.protectedSha256
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column
}
function Test-Owner471State([int]$expected,[bool]$dryRun) {
  & "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | Out-Null
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  $tables=@('canonical_recordings','recording_revisions','episodes','hammer_workpiece_state','hammer_take_adoption_receipts','owner_operating_budgets','owner_operating_budget_revisions','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','owner_cost_valuations','account_balances','accounting_journal_entries','accounting_journal_events','ai_credit_ledger','ai_credit_reservations','funding_reservations','aggregate_exposure_opening_commitments','account_authority_classifications','account_admissions','billing_subscriptions','funding_reservation_events','workpiece_files','hammer_parked_revisions','workspaces','workspace_members')
  $parts=foreach ($table in $tables) {
    "(select coalesce(string_agg(h,'' order by h),'') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from tongs.$table t) rows_to_check)"
  }
  $sql="select encode(sha256(convert_to(concat_ws('|',"+($parts -join ',')+"),'UTF8')),'hex') as protected"
  $digest=(Read-InspectionRows $sql 'protected').protected
  if ($digest -cnotmatch '^[a-f0-9]{64}$' -or ($ExpectedProtectedSha256 -and $ExpectedProtectedSha256 -cne $digest)) { throw 'Protected state changed. Stop for reconciliation.' }
  $authority=@'
with relations as (
 select c.oid, c.relname, c.relowner::regrole::text owner_name,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text acl
 from pg_class c where c.relnamespace='tongs'::regnamespace and c.relname in ('canonical_recordings','recording_revisions','episodes','hammer_workpiece_state','hammer_take_adoption_receipts','owner_operating_budgets','owner_operating_budget_revisions','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','owner_cost_valuations','account_balances','accounting_journal_entries','accounting_journal_events','ai_credit_ledger','ai_credit_reservations','funding_reservations','aggregate_exposure_opening_commitments','account_authority_classifications','account_admissions','billing_subscriptions','funding_reservation_events','workpiece_files','hammer_parked_revisions','workspaces','workspace_members','episodes','canonical_recordings','recording_revisions','hammer_workpiece_state','hammer_preparation_attempts','workpiece_files','current_workpiece_recorded_takes','hammer_recording_import_requests','hammer_take_adoption_receipts','anvil_recording_completion_requests','recording_media_verification_receipts','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','owner_cost_valuations','owner_operating_budget_revisions','owner_operating_budgets','account_balances','accounting_journal_events','accounting_journal_entries')
), items as (
 select (to_jsonb(r)-'oid')::text val from relations r
 union all select jsonb_build_array(r.relname,a.attnum,a.attname,a.atttypid::regtype::text,a.attnotnull,a.attacl::text)::text from relations r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 union all select jsonb_build_array(r.relname,c.conname,pg_get_constraintdef(c.oid))::text from relations r join pg_constraint c on c.conrelid=r.oid
 union all select jsonb_build_array(r.relname,t.tgname,pg_get_triggerdef(t.oid),case when t.tgfoid in (select oid from pg_proc where pronamespace='tongs'::regnamespace and proname in ('_platform_owner_entitled','_resolve_membership_entitlement_internal','_storage_capacity_entitlement','_enforce_storage_capacity','read_my_storage_capacity','read_anvil_operating_allowance','_assert_anvil_operating_allowance','resolve_transition_owner_authority','_resolve_spending_authority','_platform_owner_quote_budget','_quote_owner_budget_allows','_select_customer_funding_for_quote','_validate_owner_budget_reservation','_guard_platform_owner_dispatch')) then t.tgfoid::text else pg_get_functiondef(t.tgfoid) end)::text from relations r join pg_trigger t on t.tgrelid=r.oid and not t.tgisinternal and t.tgname not in ('guard_platform_owner_cost_dispatch','guard_platform_owner_funding_dispatch')
 union all select to_jsonb(p)::text from pg_policies p join relations r on r.relname=p.tablename where p.schemaname='tongs'
 union all select pg_get_viewdef('tongs.current_workpiece_recorded_takes'::regclass)
 union all select jsonb_build_array(p.proowner::regrole::text,p.proacl::text,pg_get_functiondef(p.oid))::text from pg_proc p where p.pronamespace='tongs'::regnamespace and proname in ('has_workspace_role','_require_accounting_service_role','_owner_operating_budget_effective_consumed','establish_owner_cost_operation','authorize_owner_cost_provider_attempt','append_owner_cost_attempt_event','record_owner_cost_valuation','revise_anvil_operating_allowance')
) select encode(sha256(convert_to(string_agg(val,chr(10) order by val collate "C"),'UTF8')),'hex') as authority from items where (select count(*) from relations)=31
'@
  if ((Read-InspectionRows $authority 'authority').authority -cne '7f68aa74c3b85a2acd20c34251f11f8ef39fb1ab4aba62d6162bc5dc560aa1e6'){throw 'Relevant hosted dependencies drifted.'}
  $functions=@'
select json_agg(json_build_array(proname,pg_get_userbyid(proowner),prosecdef,proconfig,
  has_function_privilege('anon',oid,'execute'),has_function_privilege('authenticated',oid,'execute'),
  has_function_privilege('service_role',oid,'execute'),encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex')) order by proname)::text as surface
from pg_proc where pronamespace='tongs'::regnamespace and proname in
 ('_platform_owner_entitled','_resolve_membership_entitlement_internal','_storage_capacity_entitlement','_enforce_storage_capacity','read_my_storage_capacity','resolve_transition_owner_authority','_resolve_spending_authority','_platform_owner_quote_budget','_quote_owner_budget_allows','_select_customer_funding_for_quote','_validate_owner_budget_reservation','_guard_platform_owner_dispatch','adopt_latest_kept_take_for_hammer','list_hammer_retained_takes','select_hammer_retained_take','read_anvil_operating_allowance','_assert_anvil_operating_allowance')
'@
  if ($expected -eq 470) {
    $pre="select encode(sha256(convert_to(surface,'UTF8')),'hex') as pred from ($functions) x"
    if ((Read-InspectionRows $pre 'pred').pred -cne '440aaee0cefa44c5ccb3a61b6b6d5f6db4e4804f7dc9afe06b88321053254898'){throw 'Unexpected predecessor functions.'}
    $absence=@'
select (to_regclass('tongs.platform_owner_budget_scopes') is null and not exists(
 select from pg_trigger where tgrelid in ('tongs.owner_cost_attempt_events'::regclass,'tongs.funding_reservation_events'::regclass)
 and tgname in ('guard_platform_owner_cost_dispatch','guard_platform_owner_funding_dispatch')))::int as absent
'@
    if ((Read-InspectionRows $absence 'absent').absent -ne '1'){throw 'Unexpected owner objects.'}
  } else {
    $observed=ConvertFrom-Json -NoEnumerate -InputObject (Read-InspectionRows $functions 'surface').surface
    $want=@{}
    foreach($surface in $gate.functions){foreach($row in $surface){$want[$row[0]]=$row}}
    if($want.Count -ne 17){throw 'Unexpected proof size.'}
    foreach($row in $observed){
      if ((ConvertTo-Json -Compress -Depth 6 -InputObject $row) -cne (ConvertTo-Json -Compress -Depth 6 -InputObject $want[$row[0]])){throw 'Unexpected function body, owner or execution rights.'}
      $want.Remove($row[0])
    }
    if($want.Count){throw 'Missing reviewed function.'}
    $scope=@'
select (relowner='postgres'::regrole and relrowsecurity and relforcerowsecurity
 and not exists(select from tongs.platform_owner_budget_scopes)
 and not exists(select from pg_policy where polrelid=c.oid)
 and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) where grantee<>c.relowner)
 and (select array_agg(attname::text||':'||atttypid::regtype::text order by attnum)=
 array['budget_id:uuid','financial_environment:text','approval_reference:text','created_at:timestamp with time zone']
 and bool_and(attnotnull and attacl is null) from pg_attribute where attrelid=c.oid and attnum>0 and not attisdropped)
 and (select count(*)=5 and bool_and(convalidated) and count(*) filter(where contype='f' and confrelid='tongs.owner_operating_budgets'::regclass and confdeltype='r')=1
 and count(*) filter(where contype='p')=1 and count(*) filter(where contype='u')=1 and count(*) filter(where contype='c')=2 from pg_constraint where conrelid=c.oid and contype<>'n')
 and (select count(*)=3 from pg_trigger where not tgisinternal and tgenabled='O' and tgqual is null and
 ((tgrelid=c.oid and tgtype=27 and tgname='immutable_owner_budget_scope' and tgfoid='tongs._reject_accounting_mutation()'::regprocedure)
 or (tgtype=7 and tgfoid='tongs._guard_platform_owner_dispatch()'::regprocedure and
 ((tgrelid='tongs.owner_cost_attempt_events'::regclass and tgname='guard_platform_owner_cost_dispatch')
 or (tgrelid='tongs.funding_reservation_events'::regclass and tgname='guard_platform_owner_funding_dispatch')))))
 and tongs._platform_owner_entitled('42c3de1d-bd24-41fe-abd9-640f17518b2c'))::int as verified
 from pg_class c where oid='tongs.platform_owner_budget_scopes'::regclass
'@
    if ((Read-InspectionRows $scope 'verified').verified -ne '1'){throw 'Unexpected owner scope or dispatch guards.'}
  }
  $control=@'
select case when (select count(*) from tongs.owner_operating_budgets where route='anvil.realtime_transcription')=2
 and (select count(*) from tongs.owner_cost_operations where anvil_account_budget_id is not null)=2
 and exists(select from tongs.account_authority_classifications c join tongs.account_admissions a using(user_id)
 where c.account_class='owner' and a.effective_state='admitted' and c.user_id='42c3de1d-bd24-41fe-abd9-640f17518b2c')
 and not exists(select from pg_locks where not granted and database=(select oid from pg_database where datname=current_database()))
 then 1 else 0 end as ok
'@
  if ((Read-InspectionRows $control 'ok').ok -ne '1'){throw 'Owner, financial or lock checks failed.'}
  if ($dryRun) {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
}
$previousOptions=$env:PGOPTIONS
try {
$env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
Invoke-WithForgeManagedDatabaseCredential -Operation {
  if($Action -ne 'PostVerify'){Test-Owner471State ($Stage-1) $true}
  if($Action -eq 'Apply'){
    # Claim once before dispatch. Any subsequent failure requires reconciliation.
    Read-Owner471Gate 'consume' | Out-Null
    $push=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
    if($push.ExitCode -ne 0){throw 'Apply uncertain. Stop and inspect history.'}
  }
  if($Action -ne 'Preflight'){
    Test-Owner471State $Stage $false
    if($Action -eq 'Apply'){Read-Owner471Gate 'close' | Out-Null}
  }
  [ordered]@{action=$Action;stage=$Stage;candidate=$Candidate;project=$plan.project;
    protectedSha256=$ExpectedProtectedSha256;migration=$plan.migration;verified=$true} | ConvertTo-Json -Compress
}
} finally { $env:PGOPTIONS=$previousOptions }
