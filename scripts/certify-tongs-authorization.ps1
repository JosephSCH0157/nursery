[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('permissive','restrictive')][string]$Lane,
  [Parameter(Mandatory)][string]$EvidenceDirectory,
  [string]$RepositoryRoot=(Split-Path -Parent $PSScriptRoot)
)
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath($RepositoryRoot)
$evidence=[IO.Path]::GetFullPath($EvidenceDirectory)
if(-not (Test-Path -LiteralPath $evidence -PathType Container)){throw 'An existing private temporary evidence directory is required'}
$helper=Join-Path $repo 'scripts/lib/forge-storage-full-tail.mjs'
$generated=Join-Path $evidence ("$Lane-baseline-runner.ps1")
if(Test-Path -LiteralPath $generated){throw 'Do not overwrite a prior certification attempt'}
& node $helper --action template --root $repo --path scripts/certify-canonical-baseline-v1.ps1 --output $generated
if($LASTEXITCODE -ne 0){throw 'Exact pinned baseline runner extraction failed'}
$source=[IO.File]::ReadAllText($generated).Replace("`r`n","`n")
$needle='  [pscustomobject]@{' + "`n" + '    ok = $true' + "`n" + '    schema = "forge.$CatalogStage-baseline-successor-certification.v1"'
if(([regex]::Matches($source,[regex]::Escape($needle))).Count -ne 1){throw 'Pinned certification insertion point changed'}
function Literal([string]$Value){"'"+$Value.Replace("'","''")+"'"}
$hook='  & '+(Literal (Join-Path $repo 'scripts/certify-tongs-authorization-stage.ps1'))+' -RepositoryRoot $repo -Workdir $workdir -Container $container -Lane $DefaultPrivilegeMode -EvidenceDirectory '+(Literal $evidence)+"`n"
$source=$source.Replace($needle,$hook+$needle).Replace('$PSScriptRoot',(Literal (Join-Path $repo 'scripts')))
[IO.File]::WriteAllText($generated,$source,[Text.UTF8Encoding]::new($false))
# The existing runner supplies and certifies its guarded financial predecessors,
# owns only its disposable stack, and cleans it up on every exit.
& pwsh -NoProfile -File $generated -RepositoryRoot $repo -CatalogStage provider-alignment -DefaultPrivilegeMode $Lane
if($LASTEXITCODE -ne 0){throw "Tongs $Lane certification failed; preserve the attempt evidence"}
