[CmdletBinding()]
param([Parameter(Mandatory)][string]$RepositoryRoot,[Parameter(Mandatory)][string]$Workdir,
 [Parameter(Mandatory)][string]$Container,[Parameter(Mandatory)][ValidateSet('permissive','restrictive')][string]$Lane,
 [Parameter(Mandatory)][string]$EvidenceDirectory)
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath($RepositoryRoot)
$project=(Get-Content (Join-Path $Workdir 'supabase/config.toml') -Raw|Select-String 'project_id = "([^\"]+)"').Matches[0].Groups[1].Value
if($Container -cne "supabase_db_$project" -or $project -notmatch '^forge-baseline-v1-[a-f0-9]{12}$'){throw 'Only the governed disposable B1 stack is supported'}
$helper=Join-Path $repo 'scripts/lib/forge-storage-full-tail.mjs'
function Sql([string]$Text){
 $result=($Text|docker exec -i $Container psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres 2>&1|Out-String)
 if($LASTEXITCODE -ne 0){throw "Disposable SQL failed: $result"};$result.Trim()
}
function Stage([string]$Through){
 & node $helper --action stage --root $repo --workdir $Workdir --lineage baseline --through $Through
 if($LASTEXITCODE -ne 0){throw 'Pinned shared-tail staging failed'}
}
function ApplyPending([string[]]$Expected){
 $dry=(& supabase db push --local --dry-run --workdir $Workdir --agent=no 2>&1|Out-String)
 if($LASTEXITCODE -ne 0){throw "Disposable migration discovery failed: $dry"}
 $actual=@([regex]::Matches($dry,'(?m)2026\d{10}')|ForEach-Object Value|Select-Object -Unique)
 if(($actual -join ',') -cne ($Expected -join ',')){throw "Unexpected pending migrations: $($actual -join ',')"}
 & supabase migration up --local --workdir $Workdir --yes --agent=no
 if($LASTEXITCODE -ne 0){throw 'Disposable CLI migration failed'}
}
if((Sql 'select lineage from forge_meta.database_lineage where singleton') -cne 'baseline-v1'){throw 'Wrong installed lineage'}
if((Sql 'select max(version) from supabase_migrations.schema_migrations') -cne '20261104143249'){throw 'Certified provider-alignment predecessor required'}
Stage '20261203234235'
$expected=@(Get-ChildItem -LiteralPath (Join-Path $Workdir 'supabase/migrations') -Filter '*.sql'|Sort-Object Name|Where-Object {$_.BaseName.Substring(0,14) -gt '20261104143249'}|ForEach-Object {$_.BaseName.Substring(0,14)})
ApplyPending $expected
$catalogRows=(Get-Content (Join-Path $repo 'supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql') -Raw).Trim().TrimEnd(';')
function Catalog {Sql ("begin read only;set local search_path=pg_catalog;select jsonb_agg(to_jsonb(r) order by category,identity) from ("+$catalogRows+") r;rollback;")}
$before=Catalog
[IO.File]::WriteAllText((Join-Path $EvidenceDirectory "$Lane-before-catalog.json"),$before,[Text.UTF8Encoding]::new($false))
Stage '20261206100519'
& (Join-Path $repo 'scripts/verify-supabase-lineage.ps1') -Lineage baseline -Workdir $Workdir -DatabaseTarget local -Mode preflight -RepositoryRoot $repo|Out-Null
ApplyPending @('20261206100519')
$after=Catalog
[IO.File]::WriteAllText((Join-Path $EvidenceDirectory "$Lane-after-catalog.json"),$after,[Text.UTF8Encoding]::new($false))
Push-Location (Join-Path $repo 'apps/nursery')
try {
 & pnpm exec tsx ../../scripts/verify-tongs-authorization-local.mts --workdir $Workdir --container $Container --lane $Lane --evidence $EvidenceDirectory
 if($LASTEXITCODE -ne 0){
   # Optional diagnostic window owns only this disposable stack. It never turns
   # a failed attempt into a pass, and the governed runner still tears it down.
   if($env:FORGE_TONGS_AUTH_DEBUG_HOLD -eq '1'){
     $hold=Join-Path $EvidenceDirectory 'debug-hold'
     [IO.File]::WriteAllText($hold,'Remove this exact marker to end the disposable diagnostic window.')
     @{workdir=$Workdir;container=$Container;lane=$Lane}|ConvertTo-Json|Set-Content (Join-Path $EvidenceDirectory 'debug-context.json')
     $deadline=[DateTime]::UtcNow.AddMinutes(20)
     while((Test-Path -LiteralPath $hold) -and [DateTime]::UtcNow -lt $deadline){Start-Sleep -Seconds 1}
   }
   throw 'Real database/Storage authorization matrix failed'
 }
} finally {Pop-Location}
