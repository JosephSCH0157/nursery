[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('baseline')][string]$Lineage,
 [ValidateSet('release','recording-prefix')][string]$Scope='release',
 [string]$RepositoryRoot=(Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath($RepositoryRoot)
$recordingPrefix='20261104071802'
$currentMigrationHead=((Get-ChildItem -LiteralPath (Join-Path $repo 'supabase/migrations') -File -Filter '*.sql'|Sort-Object Name|Select-Object -Last 1).BaseName -split '_')[0]
if($Scope -eq 'release'){
 if($env:GITHUB_ACTIONS -ceq 'true'){
  & node (Join-Path $repo 'scripts/certify-anvil-current-ci.mjs')
  if($LASTEXITCODE -ne 0){throw 'Current-tail Anvil CI recording contract failed'}
  return
 }
 throw "BLOCKED: Anvil release requires governed full-tail certification through $currentMigrationHead. The separately labelled recording-prefix probe through $recordingPrefix cannot satisfy this gate. Historical certification remains separate."
}
& docker info *> $null
if($LASTEXITCODE -ne 0){throw 'Docker Desktop must be started manually'}
if((& supabase --version 2>$null|Select-Object -First 1).Trim() -cne '2.84.2'){throw 'Supabase CLI 2.84.2 required'}
$id=[guid]::NewGuid().ToString('N')
$project='forge-anvil-cert-'+$id.Substring(0,12)
$workdir=Join-Path ([IO.Path]::GetTempPath()) ('forge-baseline-v1-cert-anvil-'+$id)
$evidence=Join-Path $repo ('.git/forge-private-evidence/anvil-baseline-'+$id)
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
if($IsWindows){
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 & icacls $evidence /inheritance:r /grant:r ('*'+$sid+':(OI)(CI)F') | Out-Null
 if($LASTEXITCODE -ne 0){throw 'Private evidence ACL failed'}
}
$saved=[Environment]::GetEnvironmentVariable('SUPABASE_DB_CONTAINER','Process')
$assembled=$false
try{
 & node (Join-Path $repo 'scripts/verify-frozen-git-evidence.mjs') --scope all --require-exact-worktree-bytes *> (Join-Path $evidence 'frozen.json')
 if($LASTEXITCODE -ne 0){throw 'Frozen execution bytes differ'}
 & (Join-Path $repo 'scripts/new-forge-database-workdir.ps1') -Lineage $Lineage -OutputPath $workdir -ProjectId $project -ApiPort (Get-Random -Minimum 58000 -Maximum 59000) -RepositoryRoot $repo *> (Join-Path $evidence 'assembly.log')
 $assembled=Test-Path -LiteralPath (Join-Path $workdir 'supabase/config.toml')
 & node (Join-Path $repo 'scripts/lib/forge-storage-full-tail.mjs') --action stage --root $repo --workdir $workdir --lineage baseline --through 20261104071802 *> (Join-Path $evidence 'prefix.json')
 if($LASTEXITCODE -ne 0){throw 'Exact reviewed Anvil baseline prefix failed'}
 # This closed certification fixture deliberately stops at a pinned prefix.
 # Ordinary Start requires the entire current tail and is not used to pretend
 # that this bounded fixture is a full installation. Stage verified all source
 # bytes before selecting this scope; validate installed history independently.
 & supabase start --workdir $workdir --agent=no *> (Join-Path $evidence 'startup.log')
 if($LASTEXITCODE -ne 0){throw 'Governed baseline startup failed; private log retained'}
 $env:SUPABASE_DB_CONTAINER='supabase_db_'+$project
 $prefix=Get-Content (Join-Path $evidence 'prefix.json') -Raw|ConvertFrom-Json
 $actual=(& docker exec $env:SUPABASE_DB_CONTAINER psql -X -qAt -U postgres -d postgres -c "select string_agg(version,',' order by version) from supabase_migrations.schema_migrations;"|Out-String).Trim()
 if($LASTEXITCODE -ne 0 -or $actual -cne ($prefix.versions -join ',')){throw 'Installed Anvil certification prefix differs'}
 $marker=(& docker exec $env:SUPABASE_DB_CONTAINER psql -X -qAt -U postgres -d postgres -c 'select lineage from forge_meta.database_lineage where singleton is true;'|Out-String).Trim()
 if($LASTEXITCODE -ne 0 -or $marker -cne 'baseline-v1'){throw 'Wrong certification lineage'}
 & node (Join-Path $repo 'scripts/verify-venue-neutral-recording-authority-db.mjs') *> (Join-Path $evidence 'recording-contract.log')
 if($LASTEXITCODE -ne 0){throw 'Anvil recording database contract failed; private log retained'}
 [pscustomobject]@{ok=$true;candidate=(git -C $repo rev-parse HEAD).Trim();lineage='baseline-v1';head=$recordingPrefix;requiredReleaseHead=$currentMigrationHead;scope=$Scope;historicalCertified=$false;fullCurrentTailCertified=$false;evidence=$evidence}|ConvertTo-Json|Set-Content (Join-Path $evidence 'result.json')
 Write-Output "Anvil baseline recording contract passed; historical/full-tail certification remains separate. Evidence: $evidence"
}finally{
 [Environment]::SetEnvironmentVariable('SUPABASE_DB_CONTAINER',$saved,'Process')
 if($assembled){
  & supabase stop --workdir $workdir --no-backup --yes --agent=no *> (Join-Path $evidence 'cleanup.log')
  if($LASTEXITCODE -ne 0){throw 'Task-owned baseline cleanup failed'}
 }
}
