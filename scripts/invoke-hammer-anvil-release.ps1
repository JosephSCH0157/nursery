[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(469,470)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$tokens=@('APPLY-HAMMER-469-192e92da','APPLY-ANVIL-470-eef141d9')
if ($Action -eq 'Apply' -and $Authorization -cne $tokens[$Stage-469]) { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/hammer-469-20261229T191300Z'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-HammerAnvilEvidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-HammerAnvilGate([string]$Phase){
  Confirm-HammerAnvilEvidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $gate=node "$PSScriptRoot/verify-hammer-anvil-release.mjs" $Stage $Phase $dir | ConvertFrom-Json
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
$plan=node "$PSScriptRoot/prepare-hammer-anvil-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
$phase=if($Action -eq 'PostVerify'){'verify'}else{'check'}
$gate=Read-HammerAnvilGate $phase
$ExpectedProtectedSha256=$gate.protectedSha256
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column
}
function Test-HammerAnvilState([int]$expected,[bool]$dryRun) {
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
  $authority=@'
with relations as (
 select c.oid, c.relname, c.relowner::regrole::text owner_name,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text acl
 from pg_class c where c.relnamespace='tongs'::regnamespace and c.relname in ('episodes','canonical_recordings','recording_revisions','hammer_workpiece_state','hammer_preparation_attempts','workpiece_files','current_workpiece_recorded_takes','hammer_recording_import_requests','hammer_take_adoption_receipts','anvil_recording_completion_requests','recording_media_verification_receipts','owner_cost_operations','owner_cost_provider_attempts','owner_cost_attempt_events','owner_cost_valuations','owner_operating_budget_revisions','owner_operating_budgets','account_balances','accounting_journal_events','accounting_journal_entries')
), items as (
 select (to_jsonb(r)-'oid')::text val from relations r
 union all select jsonb_build_array(r.relname,a.attnum,a.attname,a.atttypid::regtype::text,a.attnotnull,a.attacl::text)::text from relations r join pg_attribute a on a.attrelid=r.oid and a.attnum>0 and not a.attisdropped
 union all select jsonb_build_array(r.relname,c.conname,pg_get_constraintdef(c.oid))::text from relations r join pg_constraint c on c.conrelid=r.oid
 union all select jsonb_build_array(r.relname,t.tgname,pg_get_triggerdef(t.oid),pg_get_functiondef(t.tgfoid))::text from relations r join pg_trigger t on t.tgrelid=r.oid and not t.tgisinternal
 union all select to_jsonb(p)::text from pg_policies p join relations r on r.relname=p.tablename where p.schemaname='tongs'
 union all select pg_get_viewdef('tongs.current_workpiece_recorded_takes'::regclass)
 union all select jsonb_build_array(p.proowner::regrole::text,p.proacl::text,pg_get_functiondef(p.oid))::text from pg_proc p where p.pronamespace='tongs'::regnamespace and proname in ('has_workspace_role','_require_accounting_service_role','_owner_operating_budget_effective_consumed','establish_owner_cost_operation','authorize_owner_cost_provider_attempt','append_owner_cost_attempt_event','record_owner_cost_valuation','revise_anvil_operating_allowance')
) select encode(sha256(convert_to(string_agg(val,chr(10) order by val collate "C"),'UTF8')),'hex') as authority from items where (select count(*) from relations)=20
'@
  if ((Read-InspectionRows $authority 'authority').authority -cne '60a49154d52f9d6586a01616d74dee45226fa1cf230992c6ac87b4e05d204ad2'){throw 'Relevant hosted dependencies drifted.'}
  $functions=@'
select json_agg(json_build_array(proname,pg_get_userbyid(proowner),prosecdef,proconfig,
  has_function_privilege('anon',oid,'execute'),has_function_privilege('authenticated',oid,'execute'),
  has_function_privilege('service_role',oid,'execute'),encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex')) order by proname)::text as surface
from pg_proc where pronamespace='tongs'::regnamespace and proname in
 ('adopt_latest_kept_take_for_hammer','list_hammer_retained_takes','select_hammer_retained_take','read_anvil_operating_allowance','_assert_anvil_operating_allowance')
'@
  $observed=ConvertFrom-Json -NoEnumerate -InputObject (Read-InspectionRows $functions 'surface').surface
  $want=@{}
  $want['adopt_latest_kept_take_for_hammer']=@('adopt_latest_kept_take_for_hammer','postgres',$true,@('search_path=pg_catalog, tongs'),$false,$true,$true,'95d6a788ede9efd2313aa8f1ac3ef805fad8e530477aaef59be5af7e77c94464')
  $want['read_anvil_operating_allowance']=@('read_anvil_operating_allowance','postgres',$true,@('search_path=pg_catalog'),$false,$false,$true,'a86deabc0903fc995b598f3c3d5d6eb118030619e7a5092b506a660cc0b0d497')
  $want['_assert_anvil_operating_allowance']=@('_assert_anvil_operating_allowance','postgres',$true,@('search_path=pg_catalog'),$false,$false,$false,'3dbcfc7fbd62bfd5dd398075f74422e9dc63d3c03bedf79382dd0f428d708c6f')
  for($i=469;$i -le $expected;$i++){foreach($row in $gate.functions[$i-469]){$want[$row[0]]=$row}}
  foreach($row in $observed){
    if ((ConvertTo-Json -Compress -InputObject $row) -cne (ConvertTo-Json -Compress -InputObject $want[$row[0]])){throw 'Unexpected function body, owner or execution rights.'}
    $want.Remove($row[0])
  }
  if($want.Count){throw 'Missing reviewed function.'}
  $control=@'
select case when not exists(select from tongs.owner_operating_budgets where route='anvil.realtime_transcription')
 and not exists(select from tongs.owner_cost_operations where anvil_account_budget_id is not null)
 and not exists(select from pg_locks where not granted and database=(select oid from pg_database where datname=current_database()))
 and (select count(*) from tongs.current_workpiece_recorded_takes where keep_id is not null)=5
 and (select count(*) from tongs.canonical_recordings)=16
 and (select count(*) from tongs.recording_revisions)=17
 and (select affected=1 and verified=1 from (select count(*) affected, count(*) filter (where c.sealed_at is not null and h.state='committed' and h.workspace_id=c.workspace_id and h.workpiece_id=c.workpiece_id and h.media_path=c.media_path and f.storage_bucket='forge-workpieces' and f.storage_bucket=h.storage_bucket and f.storage_key=h.storage_key and f.storage_key='workpieces/'||c.workpiece_id||'/'||c.media_path and f.hash_algo='sha256' and lower(f.hash_value) ~ '^[0-9a-f]{64}$' and lower(f.hash_value)=h.verified_media_hash and h.verified_media_hash=lower(r.media_hash) and f.bytes=c.media_bytes and f.bytes=h.verified_media_bytes and f.bytes=r.media_bytes and f.bytes>0) verified from tongs.canonical_recordings c join tongs.current_workpiece_recorded_takes r on r.workspace_id=c.workspace_id and r.workpiece_id=c.workpiece_id and r.source_kind=c.source_kind and r.source_authority_id=c.source_authority_id left join tongs.hammer_recording_import_requests h on h.id=c.source_authority_id left join tongs.workpiece_files f on f.workpiece_id=c.workpiece_id and f.path=c.media_path where c.source_kind='hammer_import' and c.media_signature is null and c.status='sealed' and r.keep_id is not null) legacy)
 then 1 else 0 end as ok
'@
  if ((Read-InspectionRows $control 'ok').ok -ne '1'){throw 'Predecessor or lock checks failed.'}
  if($expected -eq 468){
    if((Read-InspectionRows "select (to_regclass('tongs.hammer_parked_revisions') is null)::int as absent" 'absent').absent -ne '1'){throw 'Unexpected table.'}
  }
  if ($expected -ge 469) {
    $hammer=@'
select case when (select relrowsecurity from pg_class where oid='tongs.hammer_parked_revisions'::regclass)
 and not has_table_privilege('service_role','tongs.hammer_parked_revisions','select,insert,update,delete')
 and not exists(select from tongs.hammer_parked_revisions)
 and (select array_agg(attname::text||':'||atttypid::regtype::text||':'||attnotnull::text order by attnum)
      from pg_attribute where attrelid='tongs.hammer_parked_revisions'::regclass and attnum>0 and not attisdropped)
     = array['recording_id:uuid:true','revision_id:uuid:true','projection:jsonb:false']
 and (select count(*)=3 and count(*) filter(where contype='p' and conkey=array[1]::smallint[])=1
      and count(*) filter(where contype='f' and conkey=array[1]::smallint[] and confrelid='tongs.canonical_recordings'::regclass and confdeltype='c')=1
      and count(*) filter(where contype='f' and conkey=array[2]::smallint[] and confrelid='tongs.recording_revisions'::regclass and confdeltype='c')=1
      and bool_and(convalidated) from pg_constraint where conrelid='tongs.hammer_parked_revisions'::regclass and contype in ('p','f','c','u'))
 and not exists(select from pg_policy where polrelid='tongs.hammer_parked_revisions'::regclass)
 and (select relowner='postgres'::regrole from pg_class where oid='tongs.hammer_parked_revisions'::regclass)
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
  if ($dryRun) {
    $result=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--dry-run','--workdir',$dir,'--agent=no')
    Assert-ForgeSupabaseDryRunPlan -Result $result -ExpectedMigrationFiles @((Split-Path -Leaf $plan.migration.path)) | Out-Null
  }
}
$previousOptions=$env:PGOPTIONS
try {
$env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
Invoke-WithForgeManagedDatabaseCredential -Operation {
  if($Action -ne 'PostVerify'){Test-HammerAnvilState ($Stage-1) $true}
  if($Action -eq 'Apply'){
    # Claim once before dispatch. Any subsequent failure requires reconciliation.
    Read-HammerAnvilGate 'consume' | Out-Null
    $push=Invoke-ForgeSupabaseCli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
    if($push.ExitCode -ne 0){throw 'Apply uncertain. Stop and inspect history.'}
  }
  if($Action -ne 'Preflight'){
    Test-HammerAnvilState $Stage $false
    if($Action -eq 'Apply'){Read-HammerAnvilGate 'close' | Out-Null}
  }
  [ordered]@{action=$Action;stage=$Stage;candidate=$Candidate;project=$plan.project;
    protectedSha256=$ExpectedProtectedSha256;migration=$plan.migration;verified=$true} | ConvertTo-Json -Compress
}
} finally { $env:PGOPTIONS=$previousOptions }
