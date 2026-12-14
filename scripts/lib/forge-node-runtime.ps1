Set-StrictMode -Version Latest

function Invoke-ForgeNodeDiscovery {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][string[]]$Arguments,
    [ValidateRange(100,5000)][int]$TimeoutMilliseconds = 5000,
    [string]$WorkingDirectory
  )
  $start=[Diagnostics.ProcessStartInfo]::new($Executable)
  $start.UseShellExecute=$false;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.CreateNoWindow=$true
  if($WorkingDirectory){$start.WorkingDirectory=$WorkingDirectory}
  foreach($argument in $Arguments){[void]$start.ArgumentList.Add($argument)}
  $process=[Diagnostics.Process]::new();$process.StartInfo=$start;$started=$false
  try{
    try{$started=$process.Start()}catch{return $null}
    if(-not $started){return $null}
    $started=$true
    $stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
    if(-not $process.WaitForExit($TimeoutMilliseconds)){
      # Only this newly created discovery process and its children are owned.
      return $null
    }
    if($process.ExitCode -ne 0){return $null}
    if(-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),2000)){
      throw 'Task-owned Node discovery stream termination was not verified.'
    }
    return $stdout.GetAwaiter().GetResult()
  }finally{
    try{
      if($started -and -not $process.HasExited){
        $process.Kill($true)
        if(-not $process.WaitForExit(5000)){throw 'Task-owned Node discovery cleanup did not complete.'}
      }
    }finally{$process.Dispose()}
  }
}

function Test-ForgeNodeCandidate {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][string]$ExpectedVersion
  )
  if(-not(Test-Path -LiteralPath $Executable -PathType Leaf)){return $false}
  $stdout=Invoke-ForgeNodeDiscovery -Executable $Executable -Arguments @('--version')
  return $null -ne $stdout -and $stdout.Trim() -ceq "v$ExpectedVersion"
}

function Resolve-ForgeNodeExecutable {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory)][string]$RepositoryRoot,
    [switch]$SkipPathLookup,
    [switch]$SkipVoltaFallback
  )
  $repo=[IO.Path]::GetFullPath($RepositoryRoot)
  $manifestPath=Join-Path $repo 'package.json'
  if(-not(Test-Path -LiteralPath $manifestPath -PathType Leaf)){throw 'Repository package manifest is unavailable for Node runtime resolution.'}
  $manifest=Get-Content -LiteralPath $manifestPath -Raw|ConvertFrom-Json
  $expected=[string]$manifest.volta.node
  if($expected -notmatch '^\d+\.\d+\.\d+$'){throw 'Repository Volta Node pin is missing or invalid.'}

  $candidates=[Collections.Generic.List[string]]::new()
  if(-not $SkipPathLookup){
    $command=Get-Command node -CommandType Application -ErrorAction SilentlyContinue|Select-Object -First 1
    if($null -ne $command -and -not[string]::IsNullOrWhiteSpace($command.Source)){$candidates.Add($command.Source)}
  }
  foreach($candidate in @($candidates|Select-Object -Unique)){
    if(Test-ForgeNodeCandidate -Executable $candidate -ExpectedVersion $expected){return [IO.Path]::GetFullPath($candidate)}
  }
  if($IsWindows -and -not $SkipVoltaFallback){
    $voltaHome=[Environment]::GetEnvironmentVariable('VOLTA_HOME','Process')
    if([string]::IsNullOrWhiteSpace($voltaHome)){$voltaHome=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Volta'}
    if(-not[string]::IsNullOrWhiteSpace($voltaHome)){$candidates.Add((Join-Path $voltaHome "tools\image\node\$expected\node.exe"))}
    foreach($candidate in @($candidates|Select-Object -Unique)){
      if(Test-ForgeNodeCandidate -Executable $candidate -ExpectedVersion $expected){return [IO.Path]::GetFullPath($candidate)}
    }
    $volta=Get-Command volta -CommandType Application -ErrorAction SilentlyContinue|Select-Object -First 1
    $voltaPath=if($null -ne $volta){$volta.Source}else{Join-Path $env:ProgramFiles 'Volta\volta.exe'}
    if(Test-Path -LiteralPath $voltaPath -PathType Leaf){
      $resolved=Invoke-ForgeNodeDiscovery -Executable $voltaPath -Arguments @('which','node') -WorkingDirectory $repo
      if($null -ne $resolved -and $resolved.Trim()){$candidates.Add($resolved.Trim())}
    }
  }
  foreach($candidate in @($candidates|Select-Object -Unique)){
    if(Test-ForgeNodeCandidate -Executable $candidate -ExpectedVersion $expected){return [IO.Path]::GetFullPath($candidate)}
  }
  throw "Approved repository Node runtime v$expected is unavailable."
}

function Invoke-ForgeNode {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory)][string]$RepositoryRoot,
    [Parameter(Mandatory)][string[]]$Arguments,
    [string]$Executable
  )
  if([string]::IsNullOrWhiteSpace($Executable)){$Executable=Resolve-ForgeNodeExecutable -RepositoryRoot $RepositoryRoot}
  $start=[Diagnostics.ProcessStartInfo]::new($Executable);$start.UseShellExecute=$false;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.CreateNoWindow=$true;$start.WorkingDirectory=[IO.Path]::GetFullPath($RepositoryRoot)
  foreach($argument in $Arguments){[void]$start.ArgumentList.Add($argument)}
  $process=[Diagnostics.Process]::new();$process.StartInfo=$start
  try{
    if(-not $process.Start()){throw 'Approved Node runtime did not start.'}
    $stdout=$process.StandardOutput.ReadToEnd();$stderr=$process.StandardError.ReadToEnd();$process.WaitForExit()
    if($process.ExitCode -ne 0){throw "Governed Node command failed (exit $($process.ExitCode)). Output withheld."}
    [pscustomobject]@{ExitCode=$process.ExitCode;StandardOutput=$stdout;StandardError=$stderr;Executable=$Executable}
  }finally{$process.Dispose()}
}
