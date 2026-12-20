# Dedicated, private-stdin Windows Job supervisor. No accepted-input paths are
# read here. No system configuration, credentials, logging or dump policy changes.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$receipt = [ordered]@{schema='forge.h444-er1-confidential-job.v1';status='HOLD';reason='PRE_GATE_REJECTED';phase='INPUT';workerCreated=$false;jobAssigned=$false;gateOpened=$false;workerExitObserved=$false;activeProcessesAtClose=$null;terminationVerified=$false;restored=$false;certified=$false;automaticRetries=0}
$job=$null;$child=$null;$outPump=$null;$errPump=$null;$result=$null;$natural=$false;$config=$null
$receipt.deadlineReached=$false;$receipt.stdoutOverflowObserved=$false;$receipt.stdoutBytesObserved=0;$receipt.stderrBytesObserved=0
$receipt.drainCheckCount=0;$receipt.maximumDrainActiveProcessesObserved=0;$receipt.orphanActiveProcessesObserved=$null;$receipt.publicResultRejected=$false;$receipt.jobKillRequested=$false
$receipt.resourcePressureObserved=$false;$receipt.resourcePressureInjected=$false;$receipt.runtimeHostCheckCount=0;$receipt.runtimeHostAvailableBytesMinimum=$null
$receipt.resourceAdmissionRejected=$false;$receipt.resourceAdmissionRequiredBytes=$null;$receipt.resourceAdmissionAvailableBytes=$null
$syntheticPressureFixture=$false
function Ensure($condition) { if (-not $condition) { throw 'CONFIDENTIAL_POLICY_REJECTED' } }
function RequireHostReserve {
  $available=[H444HostMemory]::Available();$receipt.initialHostAvailableBytes=$available;$receipt.resourceAdmissionRequiredBytes=2147483648;$receipt.resourceAdmissionAvailableBytes=$available
  if($available -lt [uint64]2147483648){$receipt.resourceAdmissionRejected=$true;throw 'RESOURCE_ADMISSION_REJECTED'}
  $available
}
function RequireJobAdmission {
  # Admission includes the full one-GiB Job ceiling as well as the unchanged
  # two-GiB supervisor/termination reserve. It does not raise the Job cap.
  $available=[H444HostMemory]::Available();$receipt.resourceAdmissionRequiredBytes=3221225472;$receipt.resourceAdmissionAvailableBytes=$available
  if($available -lt [uint64]3221225472){$receipt.resourceAdmissionRejected=$true;throw 'RESOURCE_ADMISSION_REJECTED'}
  $available
}
function CheckRuntimeHostReserve {
  $available=[H444HostMemory]::Available();$receipt.runtimeHostCheckCount++
  if($null -eq $receipt.runtimeHostAvailableBytesMinimum -or $available -lt $receipt.runtimeHostAvailableBytesMinimum){$receipt.runtimeHostAvailableBytesMinimum=$available}
  # A generated-fixture fault only reduces permission and is labeled. The real
  # observed host bytes remain truthful, and all real resource checks still run.
  $injected=($syntheticPressureFixture -and $receipt.gateOpened -and $available -ge [uint64]2147483648)
  if($available -lt [uint64]2147483648 -or $injected){$receipt.resourcePressureObserved=$true;$receipt.resourcePressureInjected=$injected;throw 'RESOURCE_PRESSURE'}
}
function ValidateInspectionStageReceipts($value) {
  Ensure ($null -ne $value -and $value -is [System.Management.Automation.PSCustomObject] -and $value -isnot [Array])
  $keys=@('schema','authentication','inventory','publication','cleanup')
  $names=@($value.PSObject.Properties.Name);Ensure ($names.Count -eq 5)
  foreach($key in $names){Ensure ($key -cin $keys)}
  Ensure ($value.schema -is [string] -and $value.schema -ceq 'forge.h444-er1-inspection-stage-receipts.v1')
  foreach($key in @('authentication','inventory','publication')){Ensure ($value.$key -is [string] -and $value.$key -cin @('NOT_STARTED','STARTED','COMPLETED','REJECTED'))}
  Ensure ($value.cleanup -is [string] -and $value.cleanup -cin @('NOT_REQUIRED','VERIFIED','UNVERIFIED'))
  Ensure ($value.inventory -ceq 'NOT_STARTED' -or $value.authentication -ceq 'COMPLETED')
  Ensure ($value.publication -ceq 'NOT_STARTED' -or $value.inventory -ceq 'COMPLETED')
}
function ValidateSecretScreenDiagnostic($value) {
  Ensure ($null -ne $value -and $value -is [System.Management.Automation.PSCustomObject] -and $value -isnot [Array])
  $keys=@('schema','rule','member','valueKind');$names=@($value.PSObject.Properties.Name)
  Ensure ($names.Count -eq 4)
  foreach($p in $value.PSObject.Properties){Ensure ($p.Name -cin $keys -and $p.MemberType -eq [System.Management.Automation.PSMemberTypes]::NoteProperty)}
  Ensure ($value.schema -is [string] -and $value.schema -ceq 'forge.h444-er1-secret-screen-diagnostic.v1')
  Ensure ($value.rule -is [string] -and $value.rule -cin @('SENSITIVE_FIELD_VALUE','PRIVATE_KEY_PEM','PROVIDER_KEY_TOKEN','BEARER_TOKEN','JWT_TOKEN','POSTGRES_CREDENTIAL_URI','SQL_PASSWORD_LITERAL','QUOTED_SECRET_ASSIGNMENT'))
  Ensure ($value.member -is [string] -and $value.member -cin @('LOGICAL_SCHEMA_SQL','LOGICAL_MIGRATIONS_SCHEMA_SQL','LOGICAL_DATA_SQL','LOGICAL_MIGRATIONS_DATA_SQL','LOGICAL_ROLE_ACL_JSON','LOGICAL_SNAPSHOT_JSON','SOURCE_OBSERVATION_BYTES','EXPORT_RECEIPT','SOURCE_OBSERVATION_OBJECT','SNAPSHOT_CONSISTENCY_OBJECT','ROLE_ACL_OBJECT','PROJECTION_ROW','STORAGE_IDENTITIES','BODY_RECEIPTS','COMPLETE_INVENTORY'))
  Ensure ($value.valueKind -is [string] -and $value.valueKind -cin @('STRING','UTF8_BUFFER','OBJECT','ARRAY','BOOLEAN','NUMBER','BIGINT','UNDEFINED','SYMBOL','FUNCTION','NULL'))
}
function ValidateInventoryDiagnostics($value,$hasStages) {
  $names=@($value.PSObject.Properties.Name)
  if($names -ccontains 'inventoryRejectionCode'){
    $phases=@('BASE_INVENTORY','EXPANDED_EXTRACTION','COMPLETE_INVENTORY_BINDING','ENCODING','ENCODED_OUTPUT_BOUND')
    $assertions=@('ARTIFACT_BUFFER','ARTIFACT_RECEIPT_HASH','ARTIFACT_RECEIPT_SIZE','AUTHENTICATED_BUNDLE_FILES','AUXILIARY_BYTES','BASE_INVENTORY','BASE_INVENTORY_SCHEMA','BASE_INVENTORY_SNAPSHOT','BODY_APPROVAL_BINDING','BODY_BYTES','BODY_HASH','BODY_OBJECT_ID','BODY_PATH_IDENTITY','BODY_RECEIPT_COMMITMENT','BODY_SNAPSHOT_BINDING','BODY_VERSION_IDENTITY','BOUNDED_SQL_BYTES','BOUNDED_SQL_TEXT','CANONICAL_DECODED_INVENTORY','CANONICAL_ENCODING_WRAPPER','CANONICAL_INVENTORY_BASE64','COLUMN_NAME','COMPRESSED_INVENTORY_LIMIT','CONSISTENCY_COMMITMENT','CONTAINER_HEADER','CONTAINER_MEMBER_COLLISION','CONTAINER_MEMBER_MAPS','CONTAINER_MEMBER_SIZE','CONTAINER_SIZE','DECLARED_PROJECTION_COLUMN_ORDER','DECODED_INVENTORY_COMMITMENT','DECODED_INVENTORY_132MIB_LIMIT','DUPLICATE_BODY_RECEIPT','DUPLICATE_COLUMN','DUPLICATE_OBJECT_IDENTITY','DUPLICATE_PROJECTION','EXACT_AUXILIARY_MEMBERSHIP','EXISTING_METADATA_CIPHER_OUTPUT_LIMIT','ENCODED_INVENTORY_32MIB_LIMIT','EXPANDED_INVENTORY_SCHEMA','EXPORT_RECEIPT_REQUIRED','INVENTORY_ARRAY_DATA','INVENTORY_AUTHORITY_CLOSED','INVENTORY_BASE64_LENGTH','INVENTORY_COMMITMENT','INVENTORY_DENSE_ARRAY','INVENTORY_ENCODING_SCHEMA','INVENTORY_EVIDENCE_KIND','INVENTORY_FIELDS','INVENTORY_LOSSLESS_NUMBER','INVENTORY_OBJECT_DATA','INVENTORY_PLAIN_JSON_ONLY','INVENTORY_REPRESENTATION','INVENTORY_SYMBOL_OR_CYCLE','LOGICAL_ARTIFACT_BYTES','LOGICAL_EXPORT_RECEIPT_REQUIRED','LOGICAL_INPUT_LIMIT','LOSSLESS_INVENTORY_MEASUREMENT','LOSSLESS_INVENTORY_ROUNDTRIP','METADATA_32MIB_LIMIT','METADATA_BODY_SIZE','ORIGINAL_IDENTITY_COUNT','PRESERVED_AUXILIARY_MEMBERS','PRESERVED_AUXILIARY_REQUIRED','PRESERVED_BODY_COUNT','PRESERVED_BODY_MEMBER','PRESERVED_BODY_SIZE','PRESERVED_TOTAL_BODY_BYTES','PROJECTION_ALLOWLIST_REQUIRED','PROJECTION_COLUMN_SET','PROJECTION_COLUMNS','PROJECTION_NAME','PROJECTION_ROW','PROJECTION_SQL_TEXT_REQUIRED','BOUNDED_PROJECTION_SQL_TEXT','PROJECTION_DIAGNOSTIC_SINK','PROOF_SNAPSHOT_BINDING','PROOF_SOURCE_BINDING','RECEIPT_ARTIFACT_MEMBERSHIP','RECEIPT_ARTIFACTS_REQUIRED','REQUIRED_AUXILIARY_METADATA','REVIEWED_HASH_ONLY_ADAPTER_REQUIRED','ROLE_ACL_FIELDS','ROLE_ACL_MANIFEST','ROLE_OPTIONS_REQUIRED','ROLE_SNAPSHOT_BINDING','ROWS_PER_PROJECTION_LIMIT','SECRET_CONTENT_DETECTED','SEQUENCE_NON_MVCC_PROVENANCE','SEQUENCE_OBSERVATIONS_REQUIRED','SINGLE_DEFLATE_STREAM_REQUIRED','SIX_LOGICAL_ARTIFACTS','SNAPSHOT_CONSISTENCY','SOURCE_FIELD_RETENTION_BINDING','SOURCE_LOCATOR','SOURCE_LOCATOR_MISSING','SOURCE_LOCATOR_SEGMENT','SOURCE_OBSERVATION','SOURCE_OBSERVATION_BYTES','SOURCE_OBSERVATION_COMMITMENT','SOURCE_REVIEW_HOLD_REQUIRED','SOURCE_SNAPSHOT_BINDING','STORAGE_IDENTITIES','SYNTHETIC_EXPORT_RECEIPT_REQUIRED','SYNTHETIC_PROJECT_REQUIRED','SYNTHETIC_SOURCE_PROJECT_REQUIRED','SYNTHETIC_SOURCE_PROVENANCE_REQUIRED','UNDECLARED_DATA_PROJECTION','UNSUPPORTED_SQL_METACOMMAND','UNTERMINATED_SQL_TOKEN','VERSIONED_INVENTORY_REPRESENTATION','UNCLASSIFIED_ASSERTION','RANGE_ERROR','JSON_OR_UTF8_ERROR','TYPE_ERROR','UNKNOWN')
    $codes=@(foreach($phase in $phases){foreach($id in $assertions){$phase+'_'+$id}})
    Ensure ($value.inventoryRejectionCode -is [string] -and $value.inventoryRejectionCode -cin $codes)
    Ensure ($hasStages -and $value.status -ceq 'HOLD' -and $value.stageReceipts.inventory -ceq 'REJECTED')
  }
  if($names -ccontains 'legacyProjectionDiagnostic'){
    Ensure ($value.legacyProjectionDiagnostic -is [string] -and $value.legacyProjectionDiagnostic -cin @('NOT_RUN','NO_RANGE_ERROR_OBSERVED','RANGE_ERROR_REPRODUCED','INCOMPLETE'))
    Ensure ($hasStages -and $value.stageReceipts.authentication -ceq 'COMPLETED' -and $value.stageReceipts.inventory -cne 'NOT_STARTED')
  }
  if($names -ccontains 'secretScreenDiagnostic'){
    Ensure ($value.PSObject.Properties['secretScreenDiagnostic'].MemberType -eq [System.Management.Automation.PSMemberTypes]::NoteProperty)
    Ensure ($hasStages -and $value.schema -ceq 'forge.h444-er1-accepted-dependency-inspection.v1' -and $value.status -ceq 'HOLD' -and $value.reason -ceq 'INSPECTION_OR_SAFEGUARD_REJECTED')
    Ensure ($value.stageReceipts.authentication -ceq 'COMPLETED' -and $value.stageReceipts.inventory -ceq 'REJECTED' -and $value.stageReceipts.publication -ceq 'NOT_STARTED')
    Ensure ($names -ccontains 'inventoryRejectionCode' -and $value.inventoryRejectionCode -ceq 'EXPANDED_EXTRACTION_SECRET_CONTENT_DETECTED')
    ValidateSecretScreenDiagnostic $value.secretScreenDiagnostic
  }
}
function ValidatePublicResult($value) {
  Ensure ($null -ne $value -and $value -is [System.Management.Automation.PSCustomObject] -and $value -isnot [Array])
  $allowed=@('schema','status','reason','evidenceKind','encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes','complete','restored','certified','plaintextPublished','automaticRetries','terminationVerified','encryptedPublication','stageReceipts','inventoryRejectionCode','legacyProjectionDiagnostic','secretScreenDiagnostic')
  foreach($p in $value.PSObject.Properties){Ensure ($p.Name -cin $allowed)}
  Ensure ($value.schema -is [string] -and $value.schema -cin @('forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-synthetic-confidential-worker.v1','forge.h444-er1-confidential-worker.v1'))
  Ensure ($value.status -is [string] -and $value.status -cin @('INSPECTED_WITH_EXPLICIT_HOLDS','HOLD','SYNTHETIC_ONLY'))
  Ensure ($value.restored -is [bool] -and $value.restored -eq $false -and $value.certified -is [bool] -and $value.certified -eq $false -and ($value.automaticRetries -is [int] -or $value.automaticRetries -is [long]) -and $value.automaticRetries -eq 0)
  foreach($p in $value.PSObject.Properties){
    switch -CaseSensitive ($p.Name) {
      'reason' {Ensure ($p.Value -is [string] -and $p.Value -cin @('INSPECTION_OR_SAFEGUARD_REJECTED','CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED','WORKER_BINDING_OR_PREREQUISITE_REJECTED'))}
      'evidenceKind' {Ensure ($p.Value -is [string] -and $p.Value -cin @('accepted-read-only','synthetic-offline'))}
      'encryptedInventorySha256' {Ensure ($p.Value -is [string] -and $p.Value -cmatch '^[a-f0-9]{64}$')}
      {$_ -cin @('foreignKeyCount','projectionCount')} {Ensure (($p.Value -is [int] -or $p.Value -is [long]) -and $p.Value -ge 0 -and $p.Value -le 1000000)}
      'holdCodes' {Ensure ($p.Value -is [Array] -and $p.Value.Count -le 64);foreach($code in $p.Value){Ensure ($code -is [string] -and $code -cmatch '^[-A-Z0-9_]{1,100}$')}}
      {$_ -cin @('complete','plaintextPublished')} {Ensure ($p.Value -is [bool] -and $p.Value -eq $false)}
      'terminationVerified' {Ensure ($p.Value -is [bool])}
      'encryptedPublication' {Ensure ($p.Value -is [string] -and $p.Value -cin @('MAY_HAVE_OCCURRED','NOT_STARTED'))}
      'stageReceipts' {ValidateInspectionStageReceipts $p.Value}
    }
  }
  $hasStages=@($value.PSObject.Properties.Name) -ccontains 'stageReceipts'
  if($value.schema -cin @('forge.h444-er1-accepted-dependency-inspection.v1','forge.h444-er1-confidential-worker.v1')){Ensure $hasStages}
  ValidateInventoryDiagnostics $value $hasStages
  if($value.status -ceq 'INSPECTED_WITH_EXPLICIT_HOLDS'){
    Ensure ($value.schema -ceq 'forge.h444-er1-accepted-dependency-inspection.v1' -and $hasStages)
    foreach($key in @('authentication','inventory','publication')){Ensure ($value.stageReceipts.$key -ceq 'COMPLETED')}
    Ensure ($value.stageReceipts.cleanup -ceq 'VERIFIED' -and (@($value.PSObject.Properties.Name) -ccontains 'encryptedInventorySha256'))
  }
  if($value.status -ceq 'HOLD'){
    if($hasStages){Ensure ($value.stageReceipts.publication -cne 'COMPLETED')}
    foreach($key in @('encryptedInventorySha256','foreignKeyCount','projectionCount','holdCodes')){Ensure (-not (@($value.PSObject.Properties.Name) -ccontains $key))}
  }
  Ensure ([Text.Encoding]::UTF8.GetByteCount(($value|ConvertTo-Json -Depth 6 -Compress)) -le 4096)
}
function ValidateInspectionStageFrame($value,$previous) {
  Ensure ($null -ne $value -and $value -is [pscustomobject] -and $value -isnot [Array])
  $keys=@('schema','sequence','final','stageReceipts');$names=@($value.PSObject.Properties.Name)
  Ensure ($names.Count -eq 4 -and @($names | Where-Object {$_ -cnotin $keys}).Count -eq 0)
  Ensure ($value.schema -is [string] -and $value.schema -ceq 'forge.h444-er1-inspection-stage-frame.v1')
  Ensure (($value.sequence -is [int] -or $value.sequence -is [long]) -and $value.sequence -ge 1 -and $value.sequence -le 8 -and $value.final -is [bool])
  ValidateInspectionStageReceipts $value.stageReceipts
  $prior=0;if($null -ne $previous){Ensure (-not $previous.final);$prior=$previous.sequence}
  Ensure ($value.sequence -eq $prior+1)
  $milestones=@('STARTED|NOT_STARTED|NOT_STARTED','COMPLETED|NOT_STARTED|NOT_STARTED','COMPLETED|STARTED|NOT_STARTED','COMPLETED|COMPLETED|NOT_STARTED','COMPLETED|COMPLETED|STARTED')
  $s=$value.stageReceipts;$tuple=$s.authentication+'|'+$s.inventory+'|'+$s.publication
  if(-not $value.final){Ensure ($value.sequence -le 5 -and $s.cleanup -ceq 'UNVERIFIED' -and $tuple -ceq $milestones[$value.sequence-1])}
  elseif($prior -eq 0){Ensure ($tuple -ceq 'NOT_STARTED|NOT_STARTED|NOT_STARTED')}
  else{
    Ensure ($prior -le 5 -and $s.cleanup -cne 'NOT_REQUIRED')
    $expected=@('REJECTED|NOT_STARTED|NOT_STARTED','COMPLETED|NOT_STARTED|NOT_STARTED','COMPLETED|REJECTED|NOT_STARTED','COMPLETED|COMPLETED|NOT_STARTED','COMPLETED|COMPLETED|REJECTED')
    $success=($prior -eq 5 -and $tuple -ceq 'COMPLETED|COMPLETED|COMPLETED' -and $s.cleanup -ceq 'VERIFIED')
    Ensure ($success -or $tuple -ceq $expected[$prior-1])
  }
}
function FileHash([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
function SafeFile([string]$path) {
  Ensure ($path -cmatch '^[A-Za-z]:[\\/][^\r\n\x00]+$')
  $full=[IO.Path]::GetFullPath($path);$item=Get-Item -LiteralPath $full -Force
  Ensure (-not $item.PSIsContainer)
  Ensure (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)
  for($cursor=$item.Directory;$null -ne $cursor;$cursor=$cursor.Parent){Ensure (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0)}
  $full
}
try {
  # Observe the Windows host directly, never Docker's guest memory or payload flags.
  Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public static class H444HostMemory {
 [StructLayout(LayoutKind.Sequential)] sealed class Status {public uint Length=(uint)Marshal.SizeOf(typeof(Status)),Load;public ulong TotalPhysical,AvailablePhysical,TotalPage,AvailablePage,TotalVirtual,AvailableVirtual,AvailableExtended;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GlobalMemoryStatusEx([In,Out] Status s);
 public static ulong Available(){var s=new Status();if(!GlobalMemoryStatusEx(s)||s.TotalPhysical==0||s.AvailablePhysical>s.TotalPhysical)throw new Exception();return s.AvailablePhysical;}
}
'@
  $receipt.hostReserveBytes=2147483648;$receipt.initialHostAvailableBytes=RequireHostReserve
  # Bounded stream read avoids an unbounded ReadToEnd before validation.
  $inputStream=[Console]::OpenStandardInput();$inputBytes=New-Object IO.MemoryStream;$inputChunk=New-Object byte[] 4096;$inputDeadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
  while($true){$remaining=[int]($inputDeadline-[DateTimeOffset]::UtcNow).TotalMilliseconds;Ensure ($remaining -gt 0);$task=$inputStream.ReadAsync($inputChunk,0,$inputChunk.Length);Ensure ($task.Wait($remaining));$n=$task.Result;if($n -eq 0){break};Ensure ($inputBytes.Length+$n -le 524288);$inputBytes.Write($inputChunk,0,$n)}
  try{$decoder=New-Object Text.UTF8Encoding($false,$true);$config=$decoder.GetString($inputBytes.ToArray()) | ConvertFrom-Json}finally{$inputBytes.Dispose();[Array]::Clear($inputChunk,0,$inputChunk.Length)}
  $receipt.phase='CONFIG'
  Ensure ($config.schema -eq $receipt.schema -and $config.candidate -eq '2205f33d080581bea019728b64e63358b2a769f3')
  Ensure ($config.operationId -cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
  Ensure ($config.maximumAttempts -eq 1 -and $config.automaticRetries -eq 0)
  $pressureFixture=$config.payload.PSObject.Properties['resourcePressureFixture']
  if($null -ne $pressureFixture){Ensure ($config.evidenceKind -ceq 'synthetic-offline' -and $pressureFixture.Value -is [bool]);$syntheticPressureFixture=$pressureFixture.Value}
  foreach($key in @('packageSha256','independentReviewSha256','programClosureSha256','moduleGraphProofSha256')){Ensure ($config.$key -cmatch '^[a-f0-9]{64}$')}
  $receipt.operationId=$config.operationId;$receipt.candidate=$config.candidate;$receipt.programClosureSha256=$config.programClosureSha256
  foreach($key in @('notBefore','dispatchBefore','expiresAt')){Ensure ($config.window.$key -cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$')}
  $start=[DateTimeOffset]::Parse($config.window.notBefore);$cutoff=[DateTimeOffset]::Parse($config.window.dispatchBefore);$expires=[DateTimeOffset]::Parse($config.window.expiresAt)
  Ensure ($cutoff -gt $start -and ($cutoff-$start).TotalMinutes -le 25 -and ($expires-$start).TotalMinutes -le 30 -and ($expires-$cutoff).TotalMinutes -ge 5)
  Ensure ([DateTimeOffset]::UtcNow -ge $start -and [DateTimeOffset]::UtcNow -lt $cutoff)
  Ensure ($config.limits.memoryBytes -eq 1073741824 -and $config.limits.activeProcesses -eq 4 -and $config.limits.maximumLogicalCpus -eq 3)
  Ensure ($config.sourceRoot -cmatch '^[A-Za-z]:[\\/][^\r\n\x00]+$')
  $root=[IO.Path]::GetFullPath($config.sourceRoot).TrimEnd('\','/')
  Ensure (Test-Path -LiteralPath $root -PathType Container)
  $receipt.phase='SOURCE_VERIFICATION'
  $typescriptTool='node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/lib/typescript.js'
  $resources=@($typescriptTool,'node_modules/.pnpm/typescript@5.9.3/node_modules/typescript/package.json','docs/database/certification/storage-full-tail-446.json','docs/database/proposals/h444-quench-public-execute-observation.sql','docs/database/proposals/h444-temporary-role-create.sql','docs/database/proposals/h444-temporary-role-cleanup.sql','supabase/tests/catalog/canonical_baseline_v1_contract_rows.sql','supabase/tests/storage_authentic_predecessor.sql','supabase/tests/storage_successor_hosted_release_contract.sql','scripts/fixtures/h444-er1-expanded-dependency.mjs','scripts/fixtures/h444-er1-inspection-request.mjs')
  $programs=@{};$programBytes=0;foreach($p in $config.programs){
    Ensure ($p.path -is [string] -and ($p.path -cmatch '^scripts/lib/[a-z0-9][a-z0-9._-]*\.(?:mjs|ps1)$' -or $p.path -cin $resources) -and $p.sha256 -cmatch '^[a-f0-9]{64}$' -and -not $programs.ContainsKey($p.path))
    $full=SafeFile ([IO.Path]::Combine($root,$p.path.Replace('/','\')));Ensure ($full.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase))
    $size=(Get-Item -LiteralPath $full -Force).Length;$maximum=if($p.path -ceq $typescriptTool){16777216}else{2097152};Ensure ($size -gt 0 -and $size -le $maximum);$programBytes+=$size;Ensure ($programBytes -le 33554432)
    Ensure ((FileHash $full) -ceq $p.sha256);$programs[$p.path]=$full
  }
  # The reviewed Node compiler admits only its canonical wire sequence. Hash
  # those actually verified rows verbatim; culture sorting changes the digest.
  $closureEntries=@($config.programs|ForEach-Object {([ordered]@{path=$_.path;sha256=$_.sha256}|ConvertTo-Json -Compress)})
  $closureBytes=[Text.Encoding]::UTF8.GetBytes('['+($closureEntries -join ',')+']');$closureHasher=[Security.Cryptography.SHA256]::Create()
  try{$actualClosure=([BitConverter]::ToString($closureHasher.ComputeHash($closureBytes))).Replace('-','').ToLowerInvariant()}finally{$closureHasher.Dispose()}
  Ensure ($actualClosure -ceq $config.programClosureSha256)
  foreach($key in @('node','bootstrap','supervisor','processor')){Ensure ($config.executables.$key.sha256 -cmatch '^[a-f0-9]{64}$');$full=SafeFile $config.executables.$key.absolutePath;Ensure ((FileHash $full) -ceq $config.executables.$key.sha256)}
  Ensure ($config.executables.node.sha256 -ceq 'fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0')
  Ensure ($config.executables.bootstrap.path -ceq 'scripts/lib/h444-er1-confidential-worker.mjs' -and $config.executables.supervisor.path -ceq 'scripts/lib/h444-er1-confidential-supervisor.ps1')
  Ensure ([IO.Path]::GetFullPath($PSCommandPath) -ieq [IO.Path]::GetFullPath($config.executables.supervisor.absolutePath))
  foreach($key in @('bootstrap','supervisor','processor')){Ensure ($programs.ContainsKey($config.executables.$key.path));Ensure ([IO.Path]::GetFullPath($config.executables.$key.absolutePath) -ieq $programs[$config.executables.$key.path])}
  if($config.evidenceKind -eq 'accepted-read-only'){Ensure ($config.executables.processor.path -ceq 'scripts/lib/h444-er1-confidential-inspection-worker.mjs')}
  else {Ensure ($config.evidenceKind -eq 'synthetic-offline' -and $config.executables.processor.path -ceq 'scripts/lib/h444-er1-confidential-synthetic-worker.mjs')}
  $receipt.phase='PUBLIC_JOB_COMPILATION'
  Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
public sealed class H444BoundedPump {
 public volatile bool Ended,Overflow;private long count;public long Count {get{return System.Threading.Interlocked.Read(ref count);}}private ConcurrentQueue<string> q=new ConcurrentQueue<string>();
 public H444BoundedPump(Stream s,int maximum){Task.Run(()=>{try{var b=new byte[512];var line=new MemoryStream();int n;
 while((n=s.Read(b,0,b.Length))>0){System.Threading.Interlocked.Add(ref count,n);if(Count>maximum){Overflow=true;continue;}
 for(int i=0;i<n;i++){if(b[i]==10){var text=new UTF8Encoding(false,true).GetString(line.ToArray()).TrimEnd('\r');q.Enqueue(text);line.SetLength(0);}else{line.WriteByte(b[i]);if(line.Length>8192)Overflow=true;}}}
 if(line.Length!=0)Overflow=true;}catch{Overflow=true;}finally{Ended=true;}});}
 public string Next(){string v;return q.TryDequeue(out v)?v:null;}
}
public sealed class H444OwnedJob:IDisposable {
 [StructLayout(LayoutKind.Sequential)] struct Basic {public long ProcessTime,JobTime;public uint Flags;public UIntPtr MinWs,MaxWs;public uint ActiveLimit;public UIntPtr Affinity;public uint Priority,Scheduling;}
 [StructLayout(LayoutKind.Sequential)] struct Io {public ulong R,W,O,Rb,Wb,Ob;}
 [StructLayout(LayoutKind.Sequential)] struct Extended {public Basic Basic;public Io Io;public UIntPtr ProcessMemory,JobMemory,PeakProcess,PeakJob;}
 [StructLayout(LayoutKind.Sequential)] struct Accounting {public long U,K,UP,KP;public uint Faults,Total,Active,Terminated;}
 [StructLayout(LayoutKind.Sequential)] struct Cpu {public uint Flags,Rate;}
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a,string n);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr h,int c,IntPtr p,uint n);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr h,int c,IntPtr p,uint n,IntPtr r);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr h,IntPtr p);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr h,uint code);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 IntPtr handle;public readonly uint Rate;public H444OwnedJob(uint rate){Rate=rate;handle=CreateJobObject(IntPtr.Zero,null);if(handle==IntPtr.Zero)throw new Exception();
 try{var e=new Extended();e.Basic.Flags=0x2208;e.Basic.ActiveLimit=4;e.JobMemory=new UIntPtr(1073741824);Set(9,e);var c=new Cpu();c.Flags=5;c.Rate=rate;Set(15,c);
 var actual=Get<Extended>(9);var cpu=Get<Cpu>(15);if(actual.Basic.Flags!=0x2208||actual.Basic.ActiveLimit!=4||actual.JobMemory.ToUInt64()!=1073741824||cpu.Flags!=5||cpu.Rate!=rate)throw new Exception();}catch{Dispose();throw;}}
 void Set<T>(int c,T v){int n=Marshal.SizeOf(typeof(T));IntPtr p=Marshal.AllocHGlobal(n);try{Marshal.StructureToPtr(v,p,false);if(!SetInformationJobObject(handle,c,p,(uint)n))throw new Exception();}finally{Marshal.FreeHGlobal(p);}}
 T Get<T>(int c){int n=Marshal.SizeOf(typeof(T));IntPtr p=Marshal.AllocHGlobal(n);try{if(!QueryInformationJobObject(handle,c,p,(uint)n,IntPtr.Zero))throw new Exception();return (T)Marshal.PtrToStructure(p,typeof(T));}finally{Marshal.FreeHGlobal(p);}}
 public void Assign(IntPtr p){if(!AssignProcessToJobObject(handle,p))throw new Exception();}
 public uint Active(){return Get<Accounting>(1).Active;}
 public long[] Pids(){int n=8+IntPtr.Size*4;IntPtr p=Marshal.AllocHGlobal(n);try{if(!QueryInformationJobObject(handle,3,p,(uint)n,IntPtr.Zero))throw new Exception();int count=Marshal.ReadInt32(p,4);if(count<0||count>4)throw new Exception();long[] ids=new long[count];for(int i=0;i<count;i++)ids[i]=IntPtr.Size==8?Marshal.ReadInt64(p,8+i*8):Marshal.ReadInt32(p,8+i*4);return ids;}finally{Marshal.FreeHGlobal(p);}}
 public bool Kill(){return TerminateJobObject(handle,2);}
 public void Dispose(){if(handle!=IntPtr.Zero){CloseHandle(handle);handle=IntPtr.Zero;}}
}

// Console detachment does not grant Job breakaway. The worker remains suspended
// until assigned to the unchanged non-breakaway Job, with exactly three inherited pipes.
public sealed class H444SuspendedWorker:IDisposable {
 [StructLayout(LayoutKind.Sequential)] struct Security {public int Length;public IntPtr Descriptor;public int Inherit;}
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Startup {public uint Size;public string Reserved,Desktop,Title;public uint X,Y,XSize,YSize,XChars,YChars,Fill,Flags;public ushort Show,ReservedSize;public IntPtr ReservedBytes,Input,Output,Error;}
 [StructLayout(LayoutKind.Sequential)] struct StartupEx {public Startup Startup;public IntPtr Attributes;}
 [StructLayout(LayoutKind.Sequential)] struct ProcessInfo {public IntPtr Process,Thread;public uint ProcessId,ThreadId;}
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CreatePipe(out IntPtr read,out IntPtr write,ref Security security,uint size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetHandleInformation(IntPtr handle,uint mask,uint flags);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr key,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
 [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string application,StringBuilder command,IntPtr processSecurity,IntPtr threadSecurity,bool inherit,uint flags,IntPtr environment,string directory,ref StartupEx startup,out ProcessInfo process);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr process,uint milliseconds);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
 IntPtr process,thread,inputWrite,outputRead,errorRead;bool resumed;
 public bool Started{get;private set;} public uint Id{get;private set;} public IntPtr Handle{get{return process;}}
 public StreamWriter StandardInput{get;private set;}public StreamReader StandardOutput{get;private set;}public StreamReader StandardError{get;private set;}
 static void Close(ref IntPtr handle){if(handle!=IntPtr.Zero){CloseHandle(handle);handle=IntPtr.Zero;}}
 static FileStream Pipe(ref IntPtr handle,FileAccess access){var owner=new Microsoft.Win32.SafeHandles.SafeFileHandle(handle,true);handle=IntPtr.Zero;try{return new FileStream(owner,access,4096,false);}catch{owner.Dispose();throw;}}
 public bool StartSuspended(System.Diagnostics.ProcessStartInfo info){
  if(Started||info.UseShellExecute||!info.CreateNoWindow||!info.RedirectStandardInput||!info.RedirectStandardOutput||!info.RedirectStandardError||info.FileName.IndexOf('"')>=0)throw new Exception();
  IntPtr inputRead=IntPtr.Zero,outputWrite=IntPtr.Zero,errorWrite=IntPtr.Zero,attributes=IntPtr.Zero,handles=IntPtr.Zero,environment=IntPtr.Zero;bool initialized=false;
  try{
   var security=new Security();security.Length=Marshal.SizeOf(typeof(Security));security.Inherit=1;
   if(!CreatePipe(out inputRead,out inputWrite,ref security,0)||!CreatePipe(out outputRead,out outputWrite,ref security,0)||!CreatePipe(out errorRead,out errorWrite,ref security,0))throw new Exception();
   if(!SetHandleInformation(inputWrite,1,0)||!SetHandleInformation(outputRead,1,0)||!SetHandleInformation(errorRead,1,0))throw new Exception();
   IntPtr size=IntPtr.Zero;InitializeProcThreadAttributeList(IntPtr.Zero,1,0,ref size);if(size==IntPtr.Zero)throw new Exception();attributes=Marshal.AllocHGlobal(size);
   if(!InitializeProcThreadAttributeList(attributes,1,0,ref size))throw new Exception();initialized=true;handles=Marshal.AllocHGlobal(3*IntPtr.Size);
   Marshal.WriteIntPtr(handles,0,inputRead);Marshal.WriteIntPtr(handles,IntPtr.Size,outputWrite);Marshal.WriteIntPtr(handles,2*IntPtr.Size,errorWrite);
   if(!UpdateProcThreadAttribute(attributes,0,new IntPtr(0x00020002),handles,new IntPtr(3*IntPtr.Size),IntPtr.Zero,IntPtr.Zero))throw new Exception();
   var entries=new System.Collections.Generic.SortedDictionary<string,string>(StringComparer.OrdinalIgnoreCase);var allowed=new System.Collections.Generic.HashSet<string>(new string[]{"SystemRoot","WINDIR","USERPROFILE","APPDATA","LOCALAPPDATA","TEMP","TMP","PATH"},StringComparer.OrdinalIgnoreCase);
   foreach(string key in info.EnvironmentVariables.Keys){string value=info.EnvironmentVariables[key];if(!allowed.Contains(key)||key.IndexOf('=')>=0||key.IndexOf('\0')>=0||value==null||value.IndexOf('\0')>=0)throw new Exception();entries.Add(key,value);}
   var block=new StringBuilder();foreach(var item in entries){block.Append(item.Key).Append('=').Append(item.Value).Append('\0');}block.Append('\0');if(block.Length>65536)throw new Exception();environment=Marshal.StringToHGlobalUni(block.ToString());
   var startup=new StartupEx();startup.Startup.Size=(uint)Marshal.SizeOf(typeof(StartupEx));startup.Startup.Flags=0x100;startup.Startup.Input=inputRead;startup.Startup.Output=outputWrite;startup.Startup.Error=errorWrite;startup.Attributes=attributes;ProcessInfo created;
   // CREATE_SUSPENDED | DETACHED_PROCESS | CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT.
   const uint creationFlags=0x0008040C;
   if(!CreateProcess(info.FileName,new StringBuilder("\""+info.FileName+"\" "+info.Arguments),IntPtr.Zero,IntPtr.Zero,true,creationFlags,environment,info.WorkingDirectory,ref startup,out created))throw new Exception();
   process=created.Process;thread=created.Thread;Id=created.ProcessId;Started=true;
   var input=Pipe(ref inputWrite,FileAccess.Write);try{StandardInput=new StreamWriter(input,new UTF8Encoding(false));}catch{input.Dispose();throw;}
   var output=Pipe(ref outputRead,FileAccess.Read);try{StandardOutput=new StreamReader(output,new UTF8Encoding(false,true));}catch{output.Dispose();throw;}
   var error=Pipe(ref errorRead,FileAccess.Read);try{StandardError=new StreamReader(error,new UTF8Encoding(false,true));}catch{error.Dispose();throw;}
   return true;
  }catch{if(!Started)Dispose();throw;}
  finally{Close(ref inputRead);Close(ref outputWrite);Close(ref errorWrite);if(initialized)DeleteProcThreadAttributeList(attributes);if(attributes!=IntPtr.Zero)Marshal.FreeHGlobal(attributes);if(handles!=IntPtr.Zero)Marshal.FreeHGlobal(handles);if(environment!=IntPtr.Zero)Marshal.FreeHGlobal(environment);}
 }
 public bool Resume(){if(!Started||resumed||ResumeThread(thread)!=1)throw new Exception();resumed=true;Close(ref thread);return true;}
 public bool WaitForExit(int milliseconds){if(!Started||milliseconds<0)throw new Exception();uint result=WaitForSingleObject(process,(uint)milliseconds);if(result==uint.MaxValue)throw new Exception();return result==0;}
 public bool HasExited{get{return WaitForExit(0);}}public int ExitCode{get{uint value;if(!GetExitCodeProcess(process,out value))throw new Exception();return unchecked((int)value);}}
 public void Kill(){if(Started&&!TerminateProcess(process,2))throw new Exception();}
 public void Dispose(){try{if(StandardInput!=null)StandardInput.Dispose();}finally{try{if(StandardOutput!=null)StandardOutput.Dispose();}finally{try{if(StandardError!=null)StandardError.Dispose();}finally{Close(ref inputWrite);Close(ref outputRead);Close(ref errorRead);Close(ref thread);Close(ref process);}}}}
}
'@
  $logical=[Environment]::ProcessorCount;$rate=[uint32][Math]::Min(10000,[Math]::Floor(30000/$logical));Ensure ($rate -ge 1)
  $receipt.precreationHostAvailableBytes=RequireJobAdmission
  $job=[H444OwnedJob]::new($rate);$receipt.phase='JOB_CREATED'
  $receipt.logicalProcessors=$logical;$receipt.cpuRate=$rate;$receipt.jobFlags=0x2208;$receipt.jobMemoryLimit=1073741824;$receipt.jobProcessLimit=4
  $info=New-Object Diagnostics.ProcessStartInfo;$info.FileName=$config.executables.node.absolutePath
  Ensure ($config.executables.bootstrap.absolutePath -notmatch '"')
  $info.Arguments='"'+$config.executables.bootstrap.absolutePath+'"';$info.UseShellExecute=$false;$info.CreateNoWindow=$true
  $info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true;$info.WorkingDirectory=$root
  $info.EnvironmentVariables.Clear()
  foreach($k in @('SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP')){$v=[Environment]::GetEnvironmentVariable($k);if($null -ne $v){$info.EnvironmentVariables[$k]=$v}}
  $info.EnvironmentVariables['PATH']=[IO.Path]::GetDirectoryName($info.FileName)+';'+$env:SystemRoot+'\System32;'+$env:SystemRoot+'\System32\WindowsPowerShell\v1.0'
  $receipt.preworkerHostAvailableBytes=RequireJobAdmission
  $receipt.phase='WORKER_STARTING';$child=[H444SuspendedWorker]::new()
  try{Ensure ($child.StartSuspended($info))}finally{if($child.Started){$receipt.workerCreated=$true;$receipt.workerPid=$child.Id}}
  $receipt.phase='WORKER_STARTED'
  $outPump=[H444BoundedPump]::new($child.StandardOutput.BaseStream,65536);$errPump=[H444BoundedPump]::new($child.StandardError.BaseStream,4096)
  function SendPrivate([string]$line) {
    Ensure ([Text.Encoding]::UTF8.GetByteCount($line) -le 524288)
    $remaining=[int][Math]::Min(5000,($cutoff-[DateTimeOffset]::UtcNow).TotalMilliseconds);Ensure ($remaining -gt 0)
    $write=$child.StandardInput.WriteLineAsync($line);Ensure ($write.Wait($remaining))
    $remaining=[int][Math]::Min(5000,($cutoff-[DateTimeOffset]::UtcNow).TotalMilliseconds);Ensure ($remaining -gt 0)
    $flush=$child.StandardInput.FlushAsync();Ensure ($flush.Wait($remaining))
  }
  # The reviewed bootstrap can only send READY/wait until assignment succeeds.
  $job.Assign($child.Handle);$receipt.jobAssigned=$true;$receipt.phase='JOB_ASSIGNED'
  Ensure ($child.Resume())
  $ready=$false;$gateDeadline=[DateTimeOffset]::UtcNow.AddSeconds(10)
  while(-not $ready){CheckRuntimeHostReserve;Ensure ([DateTimeOffset]::UtcNow -lt $gateDeadline -and [DateTimeOffset]::UtcNow -lt $cutoff -and -not $child.HasExited -and -not $outPump.Overflow -and $errPump.Count -eq 0);$line=$outPump.Next();if($null -ne $line){$event=$line|ConvertFrom-Json;Ensure ($event.type -ceq 'READY' -and $event.schema -ceq $receipt.schema);$ready=$true}else{Start-Sleep -Milliseconds 10}}
  $pids=@($job.Pids());Ensure ($job.Active() -eq 1 -and $pids.Count -eq 1 -and $pids[0] -eq $child.Id);$receipt.phase='READY'
  $gateBinding=@{jobAssignedBeforeImport=$true;nonBreakawayJob=$true;sourceRoot=$root;programClosureSha256=$config.programClosureSha256;packageSha256=$config.packageSha256;independentReviewSha256=$config.independentReviewSha256;moduleGraphProofSha256=$config.moduleGraphProofSha256}
  if($config.evidenceKind -eq 'accepted-read-only'){$gateBinding.outputDirectory=$config.payload.outputDirectory}
  $packet=@{type='OPEN_GATE';schema=$receipt.schema;processor=$config.executables.processor;payload=$config.payload;binding=$gateBinding}|ConvertTo-Json -Depth 60 -Compress
  CheckRuntimeHostReserve;SendPrivate $packet;$receipt.gateOpened=$true;$receipt.phase='GATED'
  $lastSequence=0;$lastStageFrame=$null
  while($true){
    CheckRuntimeHostReserve
    if([DateTimeOffset]::UtcNow -ge $cutoff){$receipt.deadlineReached=$true;throw 'DISPATCH_DEADLINE_REACHED'}
    Ensure (-not $outPump.Overflow -and -not $errPump.Overflow -and $errPump.Count -eq 0)
    $line=$outPump.Next()
    if($null -ne $line){
      $event=$line|ConvertFrom-Json
      if($event.type -ceq 'DRAIN_CHECK'){
        Ensure ($null -eq $result)
        Ensure ($event.sequence -eq $lastSequence+1 -and $event.sequence -le 16);$lastSequence=$event.sequence
        $ids=@($job.Pids());$active=$job.Active();$receipt.drainCheckCount++;$receipt.maximumDrainActiveProcessesObserved=[Math]::Max($receipt.maximumDrainActiveProcessesObserved,$active)
        Ensure ($active -eq 1 -and $ids.Count -eq 1 -and $ids[0] -eq $child.Id)
        $observation=@{operationId=$config.operationId;workerPid=$child.Id;sequence=$lastSequence;activeProcesses=$active;processIds=$ids;observedAt=[DateTimeOffset]::UtcNow.ToString('o')}
        $bytes=[Text.Encoding]::UTF8.GetBytes(($observation|ConvertTo-Json -Compress));$hasher=[Security.Cryptography.SHA256]::Create();try{$digest=([BitConverter]::ToString($hasher.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose();[Array]::Clear($bytes,0,$bytes.Length)}
        $reply=@{type='DRAIN_RECEIPT';sequence=$lastSequence;receipt=@{scope='all-owned-confidential-children';allClosed=$true;observation='actual-close';sha256=$digest}}|ConvertTo-Json -Depth 10 -Compress
        SendPrivate $reply
      }elseif($event.type -ceq 'STAGE_RECEIPT'){
        Ensure ($null -eq $result)
        Ensure ($event -is [pscustomobject] -and $event -isnot [Array] -and $event.type -is [string])
        $eventNames=@($event.PSObject.Properties.Name);Ensure ($eventNames.Count -eq 2 -and @($eventNames|Where-Object {$_ -cnotin @('type','frame')}).Count -eq 0)
        try{ValidateInspectionStageFrame $event.frame $lastStageFrame}catch{$receipt.publicResultRejected=$true;throw}
        $lastStageFrame=$event.frame;$receipt.stageReceipts=$lastStageFrame.stageReceipts;$receipt.stageReceiptCount=$lastStageFrame.sequence;$receipt.stageReceiptFinal=$lastStageFrame.final
      }elseif($event.type -ceq 'RESULT'){
        Ensure ($null -eq $result)
        try{
          ValidatePublicResult $event.result
          if(@($event.result.PSObject.Properties.Name) -ccontains 'stageReceipts'){
            Ensure ($null -ne $lastStageFrame -and $lastStageFrame.final)
            foreach($key in @('schema','authentication','inventory','publication','cleanup')){Ensure ($event.result.stageReceipts.$key -ceq $lastStageFrame.stageReceipts.$key)}
          }else{Ensure ($null -eq $lastStageFrame)}
        }catch{$receipt.publicResultRejected=$true;throw}
        $result=$event.result;$receipt.phase='PUBLIC_RESULT'
      }
      else {throw 'PRIVATE_PROTOCOL_REJECTED'}
    }elseif($child.HasExited -and $outPump.Ended){break}else{Start-Sleep -Milliseconds 10}
  }
  Ensure ($child.WaitForExit(1000) -and $child.ExitCode -eq 0 -and $null -ne $result -and $errPump.Ended -and $errPump.Count -eq 0 -and -not $outPump.Overflow)
  Ensure ($result.restored -eq $false -and $result.certified -eq $false -and $result.automaticRetries -eq 0)
  # A naturally closed worker with a surviving descendant is a fault. Terminate
  # the owned Job and prove zero BEFORE disposing the accounting handle.
  $receipt.orphanActiveProcessesObserved=$job.Active();Ensure ($receipt.orphanActiveProcessesObserved -eq 0)
  $natural=$true;$receipt.reason='NATURAL_CLOSE';$receipt.phase='NATURAL_CLOSE'
}catch { $receipt.status='HOLD';$receipt.reason=if($receipt.resourcePressureObserved){'RESOURCE_PRESSURE'}elseif($receipt.resourceAdmissionRejected){'RESOURCE_ADMISSION_REJECTED'}else{'CONFIDENTIAL_EXECUTION_REJECTED'} }
finally {
  if($null -ne $outPump){$receipt.stdoutOverflowObserved=$outPump.Overflow;$receipt.stdoutBytesObserved=$outPump.Count}
  if($null -ne $errPump){$receipt.stderrBytesObserved=$errPump.Count}
  if($null -ne $child -and $receipt.workerCreated){
    if(-not $natural){if($null -ne $job -and $receipt.jobAssigned){$receipt.jobKillRequested=$true;try{[void]$job.Kill()}catch{}}else{try{if(-not $child.HasExited){$child.Kill()}}catch{}}}
    # Bounded cleanup reserve, actual observations only. No claim from kill/close.
    $cleanupUntil=[DateTimeOffset]::UtcNow.AddSeconds(10);if($null -ne $config){try{$absolute=[DateTimeOffset]::Parse($config.window.expiresAt);if($absolute -lt $cleanupUntil){$cleanupUntil=$absolute}}catch{}}
    $closed=$false;$zero=$false
    do {try{$closed=$child.WaitForExit(20)}catch{};try{if($null -ne $job -and $receipt.jobAssigned){$zero=($job.Active() -eq 0);$receipt.activeProcessesAtClose=$job.Active()}}catch{};if($closed -and $zero){break};Start-Sleep -Milliseconds 10}while([DateTimeOffset]::UtcNow -lt $cleanupUntil)
    $receipt.workerExitObserved=$closed;if($closed){try{$receipt.workerExitCode=$child.ExitCode}catch{}}
    $receipt.terminationVerified=($closed -and $zero -and $receipt.jobAssigned)
    if($natural -and $receipt.terminationVerified){$receipt.status='COMPLETED_WITH_HOLDS';$receipt.result=$result}
    elseif(-not $receipt.terminationVerified){$receipt.status='HOLD';$receipt.reason='CONFIDENTIAL_PROCESS_CLOSURE_UNVERIFIED'}
    try{$child.StandardInput.Close()}catch{};try{$child.Dispose()}catch{}
  }
  if(-not $receipt.workerCreated){$receipt.noWorkerCreated=($null -eq $child);if($null -ne $job){try{$receipt.activeProcessesAtClose=$job.Active()}catch{}}}
  if($null -ne $job){try{$job.Dispose()}catch{}}
}
# The only outward output is sanitized status, reviewed low-cardinality result,
# encrypted-output digest and actual process observations. Never raw diagnostics.
[Console]::Out.WriteLine(($receipt | ConvertTo-Json -Depth 12 -Compress))
