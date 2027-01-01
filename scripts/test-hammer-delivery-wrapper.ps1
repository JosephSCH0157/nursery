param([Parameter(Mandatory)][ValidateSet(476,477,478)][int]$Stage)
# Extract only the reviewed functions. Never load the credential or hosted entrypoint.
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$ast=[Management.Automation.Language.Parser]::ParseFile("$PSScriptRoot/invoke-hammer-delivery-release.ps1",[ref]$null,[ref]$null)
foreach($name in 'Invoke-HammerDeliverySequence','Test-HammerDeliveryState','Open-HammerDeliveryLock','Write-HammerDeliveryStop'){
  $fn=$ast.Find({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name},$false)
  Set-Item -LiteralPath "function:$name" -Value $fn.Body.GetScriptBlock()
}
. "$PSScriptRoot/lib/forge-supabase-cli.ps1"
$Candidate='a'*40
$plan=[pscustomobject]@{project='wtvdjndyxegudufrompx';longFormSurface='long';hostedSurfaces=@("raw1","raw2","raw3");surfaces=@("a","b","c");versions=(1..$Stage);migration=@{path=$(if($Stage -eq 476){'supabase/migrations/20270101064809_hearth_visual_group_decisions.sql'}elseif($Stage -eq 477){'supabase/migrations/20270101113000_tongs_missing_asset_metadata.sql'}else{'supabase/migrations/20270101200200_hammer_long_form_authority.sql'})}}
$evidence=[IO.Directory]::CreateTempSubdirectory('hammer475-').FullName
$dir=$evidence
function Read-HammerDeliveryLineage {
  @{ok=$true;cliVersion='2.84.2';databaseMarker=$(if($case -eq 'lineage'){'baseline-v1'}else{'historical-v1'});migrationCount=[math]::Max($Stage,477)}
}
function Read-InspectionRows($sql,$column){
  switch($column){
    'version' {foreach($n in 1..$script:count){[pscustomobject]@{version=$(if($case -eq 'order' -and $n -eq 22){0}else{$n})}}}
    'protected' {@{protected=$(if($case -eq 'changed' -and $script:count -eq $Stage){'c'*64}else{'d'*64})}}
    'surface' {
      if($sql.Contains('henry')){
        if($case -eq 'surface' -and $script:count -eq $Stage){@{surface='drift'}}
        else{@{surface='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d'}}
      }else{@{surface='138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b'}}
    }
    'hammer' {@{hammer=$(if($case -eq 'routine' -or ($case -eq 'postRoutine' -and $script:count -eq $Stage)){'unexpected'}else{'475'})}}
    'hosted' {@{hosted=$(if($case -eq 'hosted' -or !$sql.Contains("as hosted from rows")){'drift'}else{$plan.hostedSurfaces[([math]::Min($script:count,477)-475)]})}}
    'delivery' {@{delivery=$(if($case -eq 'delivery'){'drift'}else{$plan.surfaces[([math]::Min($script:count,477)-475)]})}}
    'successor' {@{successor=$(if($script:count -eq 478){'long'}else{'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'})}}
    'newrows' {@{newrows=$(if($case -eq 'rows'){'1'}else{'0'})}}
    default {@{$column='1'}}
  }
}
function Read-HammerDeliveryGate($phase){
  $script:steps+=$phase
  if($phase -eq 'consume'){
    if($script:claimed){throw 'Already claimed'}
    $script:claimed=$true
  }
  @{protectedSha256='d'*64;deadline=[DateTimeOffset]::UtcNow.AddMinutes(5).ToUnixTimeMilliseconds()}
}
function Resolve-ForgeSupabaseExecutable { 'fixture-only' }
function Invoke-ForgeSupabaseCli($Executable,$Arguments){
  if($Arguments -contains '--dry-run'){
    $stdout="Would push these migrations:`n - $(Split-Path -Leaf $plan.migration.path)`n"
    if($case -eq 'pending'){$stdout+=" - 20261231170000_unexpected.sql`n"}
    return @{ExitCode=0;StandardOutput=$stdout;StandardError=''}
  }
  if(!$script:claimed -or $Arguments -notcontains '--yes' -or $Executable -ne 'fixture-only'){throw 'Unsafe dispatch'}
  $script:pushes++
  if($case -eq 'failed'){return @{ExitCode=1}}
  $script:count=$Stage
  if($case -eq 'ambiguous'){throw 'No acknowledgement'}
  return @{ExitCode=0}
}
try{
  $lock=Open-HammerDeliveryLock
  try{
    $blocked=$false
    try{$second=Open-HammerDeliveryLock;$second.Dispose()}catch [IO.IOException]{$blocked=$true}
    if(!$blocked){throw 'Lock not exclusive'}
  }finally{$lock.Dispose()}
  foreach($case in 'ok','lineage','order','hosted','delivery','pending','routine','failed','ambiguous','changed','surface','postRoutine','rows'){
    $script:count=$Stage-1;$script:steps=@();$script:claimed=$false;$script:pushes=0
    $Action='Apply'
    $errorText=''
    try{$receipt=Invoke-HammerDeliverySequence | ConvertFrom-Json}catch{$errorText=$_.Exception.Message}
    if($case -eq 'ok'){
      if($errorText -or !$receipt.verified -or ($script:steps -join ',') -ne 'check,consume,close'){throw "Good dispatch failed $errorText"}
      if($receipt.history.count -ne $Stage -or $receipt.history.versionsSha256.Length -ne 64){throw 'Missing history evidence'}
    }elseif(!$errorText){throw "Expected refusal $case"}
    if($case -in 'lineage','order','hosted','delivery','pending','routine'){
      if($script:claimed -or $script:pushes){throw "Preflight bypass $case"}
      continue
    }
    if($script:pushes -ne 1){throw "Expected one dispatch $case $errorText"}
    if($case -ne 'ok' -and $errorText -notmatch 'Window spent'){throw "Unexpected failure $errorText"}
    if($case -in 'failed','ambiguous'){
      $Action='PostVerify'
      try{$receipt=Invoke-HammerDeliverySequence | ConvertFrom-Json;if($case -eq 'failed'){throw 'Incorrect success'}}
      catch{if($case -ne 'failed' -or $_.Exception.Message -notmatch 'Predecessor remains installed'){throw}}
      if($script:pushes -ne 1){throw 'Unexpected retry'}
    }
  }
  if(@(Get-ChildItem -LiteralPath $evidence -Filter 'stop-*.json').Count -ne 7){throw 'Failure evidence missing'}
  "$Stage wrapper passed"
}finally{
  Get-ChildItem -LiteralPath $evidence -File | ForEach-Object {Remove-Item -LiteralPath $_.FullName}
  Remove-Item -LiteralPath $evidence
}
