# Extract only the reviewed functions. Never load the credential or hosted entrypoint.
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$ast=[Management.Automation.Language.Parser]::ParseFile("$PSScriptRoot/invoke-hammer-475-release.ps1",[ref]$null,[ref]$null)
foreach($name in 'Invoke-Hammer475Sequence','Test-Hammer475State','Open-Hammer475Lock','Write-Hammer475Stop'){
  $fn=$ast.Find({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name},$false)
  Set-Item -LiteralPath "function:$name" -Value $fn.Body.GetScriptBlock()
}
. "$PSScriptRoot/lib/forge-supabase-cli.ps1"
$Candidate='a'*40
$plan=[pscustomobject]@{project='wtvdjndyxegudufrompx';versions=(1..475);migration=@{path='supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql'}}
$evidence=[IO.Directory]::CreateTempSubdirectory('hammer475-').FullName
$dir=$evidence
function Read-Hammer475Lineage {
  @{ok=$true;cliVersion='2.84.2';databaseMarker=$(if($case -eq 'lineage'){'baseline-v1'}else{'historical-v1'});migrationCount=475}
}
function Read-InspectionRows($sql,$column){
  switch($column){
    'version' {foreach($n in 1..$script:count){[pscustomobject]@{version=$(if($case -eq 'order' -and $n -eq 22){0}else{$n})}}}
    'protected' {@{protected=$(if($case -eq 'changed' -and $script:count -eq 475){'c'*64}else{'d'*64})}}
    'surface' {
      if($sql.Contains('henry')){
        if($case -eq 'surface' -and $script:count -eq 475){@{surface='drift'}}
        else{@{surface='259:1:3:3ce2e8c9cd44e77678cd7fc8884035986f953de5e7fcaf9333495d2ebd17471d'}}
      }else{@{surface='138b762f164d68bf2744129b2c23c725036c1227a19b8fd130a198885b89271b'}}
    }
    'hammer' {@{hammer=$(if($case -eq 'routine' -or ($case -eq 'postRoutine' -and $script:count -eq 475)){'unexpected'}else{[string]$script:count})}}
    default {@{$column='1'}}
  }
}
function Read-Hammer475Gate($phase){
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
  $script:count=475
  if($case -eq 'ambiguous'){throw 'No acknowledgement'}
  return @{ExitCode=0}
}
try{
  $lock=Open-Hammer475Lock
  try{
    $blocked=$false
    try{$second=Open-Hammer475Lock;$second.Dispose()}catch [IO.IOException]{$blocked=$true}
    if(!$blocked){throw 'Lock not exclusive'}
  }finally{$lock.Dispose()}
  foreach($case in 'ok','lineage','order','pending','routine','failed','ambiguous','changed','surface','postRoutine'){
    $script:count=474;$script:steps=@();$script:claimed=$false;$script:pushes=0
    $Action='Apply'
    $errorText=''
    try{$receipt=Invoke-Hammer475Sequence | ConvertFrom-Json}catch{$errorText=$_.Exception.Message}
    if($case -eq 'ok'){
      if($errorText -or !$receipt.verified -or ($script:steps -join ',') -ne 'check,consume,close'){throw "Good dispatch failed $errorText"}
      if($receipt.history.count -ne 475 -or $receipt.history.versionsSha256.Length -ne 64){throw 'Missing history evidence'}
    }elseif(!$errorText){throw "Expected refusal $case"}
    if($case -in 'lineage','order','pending','routine'){
      if($script:claimed -or $script:pushes){throw "Preflight bypass $case"}
      continue
    }
    if($script:pushes -ne 1){throw "Expected one dispatch $case $errorText"}
    if($case -ne 'ok' -and $errorText -notmatch 'Window spent'){throw "Unexpected failure $errorText"}
    if($case -in 'failed','ambiguous'){
      $Action='PostVerify'
      try{$receipt=Invoke-Hammer475Sequence | ConvertFrom-Json;if($case -eq 'failed'){throw 'Incorrect success'}}
      catch{if($case -ne 'failed' -or $_.Exception.Message -notmatch '474 remains installed'){throw}}
      if($script:pushes -ne 1){throw 'Unexpected retry'}
    }
  }
  if(@(Get-ChildItem -LiteralPath $evidence -Filter 'stop-*.json').Count -ne 6){throw 'Failure evidence missing'}
  '475 wrapper passed'
}finally{
  Get-ChildItem -LiteralPath $evidence -File | ForEach-Object {Remove-Item -LiteralPath $_.FullName}
  Remove-Item -LiteralPath $evidence
}
