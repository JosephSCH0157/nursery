# Public-source AST parser and exact-file metadata verification only. Never
# dot-sources or invokes supplied source. File reads are fixed public hash inputs.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue'
$result=@{schema='forge.h444-er1-powershell-source-ast.v1';verified=$false;reason='SOURCE_PARSE_REJECTED'}
function Require($condition){if(-not $condition){throw 'SOURCE_PARSE_REJECTED'}}
function HashText([string]$s){$b=[Text.Encoding]::UTF8.GetBytes($s);$h=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($h.ComputeHash($b))).Replace('-','').ToLowerInvariant()}finally{$h.Dispose()}}
try{
 $inputStream=[Console]::OpenStandardInput();$all=New-Object IO.MemoryStream;$chunk=New-Object byte[] 4096;$deadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
 while($true){$left=[int]($deadline-[DateTimeOffset]::UtcNow).TotalMilliseconds;Require ($left -gt 0);$read=$inputStream.ReadAsync($chunk,0,$chunk.Length);Require ($read.Wait($left));$count=$read.Result;if($count -eq 0){break};Require ($all.Length+$count -le 2097152);$all.Write($chunk,0,$count)}
 try{$decoder=New-Object Text.UTF8Encoding($false,$true);$request=$decoder.GetString($all.ToArray())|ConvertFrom-Json}finally{$all.Dispose();[Array]::Clear($chunk,0,$chunk.Length)}
 Require ($request.action -is [string] -and $request.action -cin @('parse','verifySources'))
 if($request.action -ceq 'verifySources'){
  Require ($request.sourceRoot -is [string] -and $request.sourceRoot -cmatch '^[A-Za-z]:[\\/][^:\r\n\x00]+$')
  $root=[IO.Path]::GetFullPath($request.sourceRoot).TrimEnd('\','/');Require ($root.Equals('D:\nursery\nursery',[StringComparison]::OrdinalIgnoreCase))
  $extra=@('node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js','node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json','docs/database/certification/storage-full-tail-446.json','docs/database/proposals/h444-quench-public-execute-observation.sql','docs/database/proposals/h444-temporary-role-create.sql','docs/database/proposals/h444-temporary-role-cleanup.sql','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql','supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql','scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs')
  Require ($request.programs -is [Array] -and $request.programs.Count -ge 1 -and $request.programs.Count -le 100)
  $seen=@{};$observed=@();$total=[int64]0
  foreach($p in $request.programs){
   Require ($p.path -is [string] -and ($p.path -cmatch '^scripts/lib/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$' -or $p.path -cin $extra))
   Require ($p.sha256 -is [string] -and $p.sha256 -cmatch '^[a-f0-9]{64}$' -and -not $seen.ContainsKey($p.path));$seen[$p.path]=$true
   $full=[IO.Path]::GetFullPath([IO.Path]::Combine($root,$p.path.Replace('/','\')));Require ($full.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase))
   $item=Get-Item -LiteralPath $full -Force;Require (-not $item.PSIsContainer -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)
   for($cursor=$item.Directory;$null -ne $cursor;$cursor=$cursor.Parent){Require (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)}
   $maximum=if($p.path -ceq 'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js'){16777216}else{2097152}
   Require ($item.Length -gt 0 -and $item.Length -le $maximum);$total+=$item.Length;Require ($total -le 33554432)
   $actual=(Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLowerInvariant();Require ($actual -ceq $p.sha256)
   $observed+=,[ordered]@{path=$p.path;sha256=$actual}
  }
  # Report the actual verification sequence. The pinned Node caller already
  # supplies its canonical order; PS cultural sorting differs for punctuation.
  # The consumer still rejects any membership, order or byte-hash discrepancy.
  $ordered=@($observed)
  $result=[ordered]@{schema='forge.h444-er1-source-file-observation.v1';verified=$true;fileCount=$ordered.Count;sourceInventorySha256=(HashText (ConvertTo-Json -InputObject $ordered -Depth 6 -Compress));programs=$ordered}
 }else{
 Require ($request.relativePath -is [string] -and $request.relativePath -cmatch '^scripts/lib/[a-z0-9][a-z0-9._-]*\.ps1$')
 Require ($request.sourceText -is [string] -and [Text.Encoding]::UTF8.GetByteCount($request.sourceText) -le 262144)
 Require ($request.expectedSha256 -is [string] -and $request.expectedSha256 -cmatch '^[a-f0-9]{64}$' -and (HashText $request.sourceText) -ceq $request.expectedSha256)
 $errors=$null;$tokens=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($request.sourceText,[ref]$tokens,[ref]$errors)
 Require (@($errors).Count -eq 0)
 $dotSources=@($ast.FindAll({param($node) $node -is [Management.Automation.Language.CommandAst] -and $node.InvocationOperator -eq [Management.Automation.Language.TokenKind]::Dot},$true)|ForEach-Object {
   $target=$_.CommandElements[0];$entry=[ordered]@{kind='computed';expressionSha256=(HashText $_.Extent.Text);start=$_.Extent.StartOffset;end=$_.Extent.EndOffset}
   if($target -is [Management.Automation.Language.StringConstantExpressionAst] -and $target.Value.Length -le 1024 -and $target.Value -notmatch '[\r\n\x00]'){$entry.kind='literal';$entry.literal=$target.Value}
   $entry
 })
 $result=[ordered]@{schema='forge.h444-er1-powershell-source-ast.v1';verified=$true;relativePath=$request.relativePath;sourceSha256=(HashText $request.sourceText);toolVersion=$PSVersionTable.PSVersion.ToString();dotSources=$dotSources}
 }
}catch{}
[Console]::Out.WriteLine(($result|ConvertTo-Json -Depth 10 -Compress))
