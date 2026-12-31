[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet(473)][int]$Stage,
  [Parameter(Mandatory)][ValidateSet('Observe','Preflight','PostVerify','Apply')][string]$Action,
  [string]$Authorization,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$Candidate
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
if ($Action -eq 'Apply' -and $Authorization -cne 'APPLY-HENRY-473-86115e22') { throw 'Exact owner authorization required.' }
$repo=Split-Path -Parent $PSScriptRoot
if ((Get-Location).Path -ne $repo -or (git rev-parse HEAD) -cne $Candidate) {throw 'Unexpected release candidate.'}
$evidence=Join-Path $repo '.git/forge-private-evidence/henry-473'
$principal=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
function Confirm-Henry473Evidence {
  foreach($item in @((Get-Item -Force -LiteralPath $evidence)) + @(Get-ChildItem -LiteralPath $evidence -Force)){
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Evidence redirection.'}
    $rules=(Get-Acl -LiteralPath $item.FullName).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $principal){throw 'Owner-only evidence required.'}
  }
}
function Read-Henry473Gate([string]$Phase){
  Confirm-Henry473Evidence
  $inherited=$env:SUPABASE_DB_PASSWORD
  try {
  $env:SUPABASE_DB_PASSWORD=$null
  $binding=if($Phase -in @('preflight','consume','close','confirm')){$script:ObservedSha256}else{'unused'}
  $token=if($Phase -eq 'consume'){$Authorization}else{'unused'}
  $gate=node "$PSScriptRoot/verify-henry-473-release.mjs" $Stage $Phase $dir $binding $Candidate $token | ConvertFrom-Json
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
$plan=node "$PSScriptRoot/prepare-henry-473-prefix.mjs" $Stage $dir | ConvertFrom-Json
if ($LASTEXITCODE -or !$plan) { throw 'Fixed prefix preparation failed.' }
$phase=if($Action -eq 'PostVerify'){'verify'}elseif($Action -eq 'Preflight'){'inspect'}else{'check'}
if($plan.head -cne $Candidate -or $plan.project -cne 'wtvdjndyxegudufrompx'){throw 'Unverified prefix.'}
$gate=if($Action -eq 'Observe'){[pscustomobject]@{protectedSha256=$null}}else{Read-Henry473Gate $phase}
$ExpectedProtectedSha256=$gate.protectedSha256
function Read-InspectionRows([string]$Sql,[string]$Column) {
  $result=Invoke-ForgeSupabaseCli -Arguments @('db','query','--linked','--agent=no','--output','csv','--workdir',$dir,'--',$Sql)
  if ($result.ExitCode -ne 0) { throw "Read-only $Column check failed." }
  $rows=@(ConvertFrom-ForgeSupabaseCsv -StandardOutput $result.StandardOutput -ExpectedColumns @($Column) -Context $Column)
  if($Column -ne 'version' -and $rows.Count -ne 1){throw "Unexpected $Column cardinality."}
  return $rows
}
function Test-Henry473State([int]$expected,[bool]$dryRun) {
  $lineage=& "$PSScriptRoot/verify-supabase-lineage.ps1" -Lineage historical -Workdir $repo -DatabaseTarget linked -Mode preflight -RepositoryRoot $repo | ConvertFrom-Json
  if(!$lineage.ok -or $lineage.cliVersion -ne '2.84.2' -or $lineage.databaseMarker -cne 'historical-v1' -or $lineage.migrationCount -ne 473){throw 'Historical lineage mismatch.'}
  $history=@(Read-InspectionRows 'select version from supabase_migrations.schema_migrations order by version' 'version')
  if (($history.version -join ',') -cne ($plan.versions[0..($expected-1)] -join ',')) { throw 'Unexpected hosted migration prefix.' }
  # Fixed identifiers only. No row content leaves the database.
  $sql=Get-Content -Raw "$PSScriptRoot/lib/henry-473-protected.sql"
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
  $target=if($expected -eq 472){'159:1:3:596319dfccf1630deba0d6aaf038d9d349f3a92c327b380837804eacbc4ed6ec'}else{'183:1:3:2a7ba34d5f9eb33bde77c7c4f017d7ad50084a942bd14f0f05de29cfcba0f072'}
  $measured=(Read-InspectionRows $henry 'surface').surface
  if ($measured -cne $target){
    # Keep failure evidence in this unique, private inspection directory.
    $inventory=$henry.Substring(0,$henry.LastIndexOf('select count(*)||'))+"select replace(encode(convert_to(json_agg(v::text order by v::text collate `"C`")::text,'UTF8'),'base64'),chr(10),'') as inventory from items"
    $payload=(Read-InspectionRows $inventory 'inventory').inventory
    $stream=[IO.File]::Open((Join-Path $dir 'catalog-mismatch.json'),[IO.FileMode]::CreateNew)
    try {
      $bytes=[Convert]::FromBase64String($payload)
      $stream.Write($bytes,0,$bytes.Length)
    } finally { $stream.Dispose() }
    if($measured -cmatch '^\d+:\d+:\d+:[a-f0-9]{64}$'){throw "Henry dependency drift at $expected. Observed $measured"}
    throw 'Invalid Henry catalog result.'
  }
  $inactive=@'
select (not has_column_privilege('authenticated','tongs.hammer_transcription_operations','complete_wholesale_ceiling_micros','SELECT')
 and has_column_privilege('authenticated','tongs.hammer_transcription_operations','state','SELECT')
 and not exists(select from tongs.anvil_terms)
 and not exists(select from tongs.owner_operating_budgets where route='henry.guide')
 and exists(select from tongs.account_admissions where user_id='42c3de1d-bd24-41fe-abd9-640f17518b2c' and effective_state='admitted')
 and exists(select from supabase_migrations.schema_migrations where version='20261230112521' and name='anvil_customer_accounting'))::int as inactive
'@
  if ((Read-InspectionRows $inactive 'inactive').inactive -ne '1'){throw 'Unexpected exposure, predecessor or activation.'}
  if ($expected -eq 473) {
    $post=Get-Content -Raw "$PSScriptRoot/lib/henry-473-post.sql"
    if ((Read-InspectionRows $post 'verified').verified -ne '1'){throw 'Installed Henry identity, RLS, grants or terms mismatch.'}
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
  $env:PGOPTIONS+=' -c default_transaction_read_only=on'
  if($Action -eq 'Observe'){
    Test-Henry473State 472 $false
    [ordered]@{action=$Action;stage=472;candidate=$Candidate;project=$plan.project;
      history='historical-v1';protectedSha256=$ObservedSha256;verified=$true} | ConvertTo-Json -Compress
    return
  }
  if($Action -ne 'PostVerify'){Test-Henry473State ($Stage-1) $true}
  if($Action -eq 'Preflight'){
    Read-Henry473Gate 'preflight' | Out-Null
  }
  if($Action -eq 'Apply'){
    # Claim once before dispatch. Any subsequent failure requires reconciliation.
    $cli=Resolve-ForgeSupabaseExecutable
    $claim=Read-Henry473Gate 'consume'
    $readOnly=$env:PGOPTIONS
    try {
      $env:PGOPTIONS='-c lock_timeout=5000 -c statement_timeout=60000'
      if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -ge [long]$claim.deadline){throw 'Window closed.'}
      $push=Invoke-ForgeSupabaseCli -Executable $cli -Arguments @('db','push','--linked','--yes','--workdir',$dir,'--agent=no')
      if($push.ExitCode -ne 0){throw 'Dispatch failed.'}
    } catch {throw 'Apply uncertain. Window spent. Stop and reconcile history without retry.'}
    finally {$env:PGOPTIONS=$readOnly}
  }
  if($Action -ne 'Preflight'){
    try {
      Test-Henry473State $Stage $false
      if($Action -eq 'Apply'){Read-Henry473Gate 'close' | Out-Null}else{Read-Henry473Gate 'confirm' | Out-Null}
    } catch {throw "Post-verification incomplete. Window spent. Reconcile without retry. $($_.Exception.Message)"}
  }
  [ordered]@{action=$Action;stage=$Stage;candidate=$Candidate;project=$plan.project;
    protectedSha256=$ObservedSha256;migration=$plan.migration;verified=$true} | ConvertTo-Json -Compress
}
} finally { $env:PGOPTIONS=$previousOptions }
