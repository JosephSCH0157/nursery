Set-StrictMode -Version Latest

function Assert-ForgeHistoricalManifestResult {
  [CmdletBinding()]
  param([Parameter(Mandatory)][string]$StandardOutput,[Parameter(Mandatory)][int]$ExitCode)
  if($ExitCode -ne 0){throw 'Historical migration verification failed; nonzero exit.'}
  if($StandardOutput.Length -gt 1048576){throw 'Historical migration verification result exceeds bound.'}
  try{$result=$StandardOutput|ConvertFrom-Json -ErrorAction Stop}catch{throw 'Historical migration verification result is not valid JSON.'}
  if($null -eq $result -or $result.ok -isnot [bool] -or -not $result.ok -or
     $result.migrationCount -ne 414 -or $result.cutoff -cne '20261020171522' -or
     $result.manifestSha256 -cne '66a094037af456e95b34ec0ca3fb18bcc791d296fa6c2619af9639a87f7d7f40'){
    throw 'Historical migration verification did not establish the governed414-migration contract.'
  }
  return $result
}
