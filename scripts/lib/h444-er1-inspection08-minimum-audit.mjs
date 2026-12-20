// Historical v1 limits and result validation. Only generated fixtures may run.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {win32, dirname, resolve} from 'node:path';
import {freemem, tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {MINIMUM_CLOSURE_READ_MAP as MAP, MINIMUM_CLOSURE_READ_MAP_SHA256 as MAP_SHA,
  MINIMUM_CLOSURE_RUNTIME_PINS as RUNTIMES, minimumClosureSha256 as H,
  minimumClosureBytes as bytes, makeMinimumClosureGeneratedFixture,
  evaluateMinimumClosureFacts} from './h444-er1-inspection08-minimum-closure.mjs';
import {LATE08_BINDINGS as C} from './h444-er1-inspection08-late-contract.mjs';

export const AUDIT_FILES = Object.freeze(['scripts/lib/h444-er1-inspection08-minimum-audit.mjs',
  'scripts/prepare-h444-er1-inspection08-minimum-audit.mjs', 'scripts/test-h444-er1-inspection08-minimum-audit.mjs',
  'scripts/lib/h444-er1-inspection08-minimum-closure.mjs', 'scripts/lib/h444-er1-inspection08-late-contract.mjs']);
export const AUDIT_LIMITS = Object.freeze({reserveBytes: 2147483648, collectionMs: 1800000,
  helperMs: 10000, helperWorkMs: 8000, stdoutBytes: 131072, stderrBytes: 4096,
  maximumCollections: 1, automaticRetries: 0, metadataNotAfter: '2026-12-20T18:00:00Z',
  recordingNotAfter: '2026-12-21T01:23:21.0365844Z', custodyNotAfter: C.limits.retentionNotAfter});
export const AUDIT_ADOPTIONS = Object.freeze(['REDUCED_4_CONTROL_8_ABSENCE_2_SLOT_2_DIRECTORY_1_BOOT_0_HISTORICAL_PID_GATE',
  'LATER_KERNEL_BOOT_PROVES_CURRENT_CESSATION_ONLY', 'REPLACEMENT_OF_PRIOR_METADATA_JOB_MECHANICS',
  'EXACT_REVIEWED_LAUNCHER_PROGRAM_AND_CONSOLE_HOST_ACCOUNTING', 'NARROW_EXCEPTION_TO_WINDOWS_TOOLING_HOLD_FOR_THIS_AUDIT_ONLY']);
export const AUDIT_RUNTIME_PINS = RUNTIMES;
export const AUDIT_READ_MAP = MAP;
export const AUDIT_READ_MAP_SHA256 = MAP_SHA;
export const AUDIT_PUBLIC = 'C:/Users/Iam11/.codex/visualizations/2026/12/11/01a2664d-135c-7661-b437-4098433a12bc';
const same = (a, b) => assert.deepEqual(a, b);
const hash = v => assert.match(v ?? '', /^[a-f0-9]{64}$/);
const uuid = v => assert.match(v ?? '', /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
const utc = v => { assert.match(v ?? '', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z$/); const t = Date.parse(v); assert.ok(Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === v.slice(0, 19)); return t; };
const nanos = v => {utc(v); const [whole, fraction = ''] = v.slice(0, -1).split('.'); return BigInt(Date.parse(whole + 'Z')) * 1000000n + BigInt(fraction.padEnd(9, '0'));};
const exact = (v, names) => { assert.ok(v && Object.getPrototypeOf(v) === Object.prototype); same(Object.keys(v).sort(), [...names].sort()); };
const now = () => new Date().toISOString();
const safeReason = e => /^AUDIT_[A-Z_]+$/.test(e?.message ?? '') ? e.message : 'AUDIT_REQUIRED_FACT_UNVERIFIED';
function need(v, reason) { assert.ok(v, reason); }
function parsePublic(raw, maximum = 1048576) { need(Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= maximum, 'AUDIT_PUBLIC_BOUND'); return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw)); }

export function validateAuditAuthorization(bundle, at = now()) {
  exact(bundle, ['packageBytes', 'packageSha256', 'ownerBytes', 'ownerSha256', 'amendmentBytes', 'amendmentSha256', 'preflightBytes', 'preflightSha256']);
  for (const name of ['package', 'owner', 'amendment', 'preflight']) { hash(bundle[name + 'Sha256']); need(H(bundle[name + 'Bytes']) === bundle[name + 'Sha256'], 'AUDIT_EXTERNAL_AUTHORITY_HASH'); }
  const p = parsePublic(bundle.packageBytes), o = parsePublic(bundle.ownerBytes), a = parsePublic(bundle.amendmentBytes), r = parsePublic(bundle.preflightBytes);
  exact(p, ['schema', 'candidate', 'programs', 'sourceVectorSha256', 'runtimePins', 'querySha256', 'readMapSha256', 'limits', 'adoptions', 'generatedProofSha256', 'generatedReviewSha256', 'authorityIssued', 'executionReady']);
  need(p.schema === 'forge.inspection08.minimum-audit-package.v1' && p.authorityIssued === false && p.executionReady === false, 'AUDIT_PACKAGE');
  assert.match(p.candidate, /^[a-f0-9]{40}$/); hash(p.sourceVectorSha256); hash(p.generatedProofSha256); hash(p.generatedReviewSha256);
  same(p.runtimePins, RUNTIMES); same(p.limits, AUDIT_LIMITS); same(p.adoptions, AUDIT_ADOPTIONS); need(p.readMapSha256 === MAP_SHA && p.querySha256 === AUDIT_QUERY_SHA256, 'AUDIT_SCOPE');
  same(p.programs.map(x => x.path), AUDIT_FILES); for (const x of p.programs) { exact(x, ['path', 'sha256', 'gitSha256']); hash(x.sha256); need(x.gitSha256 === x.sha256, 'AUDIT_COMMITTED_PROGRAM'); }
  need(H(Buffer.from(JSON.stringify(p.programs.map(({path, sha256}) => ({path, sha256}))))) === p.sourceVectorSha256, 'AUDIT_SOURCE_VECTOR');
  exact(a, ['schema', 'owner', 'approved', 'approvedAt', 'packageSha256', 'adoptions', 'noHistoricalReclassification', 'noReleaseGateChange']);
  need(a.schema === 'forge.inspection08.minimum-audit-adoption.v1' && a.owner === 'Joe' && a.approved === true, 'AUDIT_ADOPTION'); same(a.adoptions, AUDIT_ADOPTIONS);
  need(a.packageSha256 === bundle.packageSha256 && a.noHistoricalReclassification === true && a.noReleaseGateChange === true, 'AUDIT_ADOPTION_SCOPE');
  exact(o, ['schema', 'owner', 'approved', 'approvedAt', 'packageSha256', 'amendmentSha256', 'operationId', 'window', 'maximumCollections', 'automaticRetries', 'resourceCreation', 'prohibited']);
  need(o.schema === 'forge.inspection08.minimum-audit-owner-grant.v1' && o.owner === 'Joe' && o.approved === true, 'AUDIT_NEW_OWNER_GRANT'); uuid(o.operationId);
  need(![C.operationId, '3f70f451-4e93-4400-ae4b-83814eb890dd'].includes(o.operationId), 'AUDIT_OPERATION_ALREADY_CONSUMED');
  need(o.packageSha256 === bundle.packageSha256 && o.amendmentSha256 === bundle.amendmentSha256 && o.maximumCollections === 1 && o.automaticRetries === 0 && o.resourceCreation === 'ONE_NEW_RESTRICTED_TASK_DIRECTORY_AND_CREATE_NEW_METADATA_RECORDS', 'AUDIT_NEW_OWNER_SCOPE');
  same(o.prohibited, ['acquisition', 'inventoryContent', 'authentication', 'decryption', 'historicalPidQueries', 'deletion', 'restoration', 'hostedChanges', 'spending', 'financialActivation', 'deployment', 'certificationPass', 'authenticDispatch']);
  exact(o.window, ['notBefore', 'workEndsAt', 'cleanupEndsAt', 'metadataNotAfter', 'recordingNotAfter', 'custodyNotAfter']);
  const w = o.window, t = utc(at); need(utc(a.approvedAt) <= utc(o.approvedAt) && utc(o.approvedAt) <= utc(w.notBefore), 'AUDIT_APPROVAL_ORDER');
  need(utc(w.notBefore) <= t && t < utc(w.workEndsAt) && utc(w.workEndsAt) + 10000 <= utc(w.cleanupEndsAt) && utc(w.cleanupEndsAt) - utc(w.notBefore) <= AUDIT_LIMITS.collectionMs, 'AUDIT_WINDOW');
  need(w.custodyNotAfter === C.limits.retentionNotAfter && utc(w.cleanupEndsAt) <= utc(w.metadataNotAfter) && utc(w.metadataNotAfter) <= utc(w.recordingNotAfter) && utc(w.recordingNotAfter) <= utc(w.custodyNotAfter), 'AUDIT_CUSTODY');
  need(nanos(w.cleanupEndsAt) <= nanos(w.metadataNotAfter) && nanos(w.metadataNotAfter) <= nanos(w.recordingNotAfter) && nanos(w.recordingNotAfter) <= nanos(w.custodyNotAfter), 'AUDIT_EXACT_CUSTODY');
  need(nanos(w.metadataNotAfter) <= nanos(AUDIT_LIMITS.metadataNotAfter) && nanos(w.recordingNotAfter) <= nanos(AUDIT_LIMITS.recordingNotAfter), 'AUDIT_ADOPTED_DEADLINE_CAP');
  exact(r, ['schema', 'reviewer', 'verdict', 'reviewedAt', 'ownerSha256', 'amendmentSha256', 'packageSha256', 'operationId', 'window', 'candidate', 'sourceVectorSha256', 'runtimePins', 'launcherAccounting', 'currentHostControlsVerified']);
  need(r.schema === 'forge.inspection08.minimum-audit-preflight.v1' && r.reviewer === '/root/final_stage_review' && r.verdict === 'APPROVED_ONE_METADATA_COLLECTION', 'AUDIT_PREFLIGHT');
  need(r.ownerSha256 === bundle.ownerSha256 && r.amendmentSha256 === bundle.amendmentSha256 && r.packageSha256 === bundle.packageSha256 && r.operationId === o.operationId && r.candidate === p.candidate && r.sourceVectorSha256 === p.sourceVectorSha256, 'AUDIT_PREFLIGHT_BINDING');
  same(r.window, w); same(r.runtimePins, RUNTIMES); need(utc(o.approvedAt) <= utc(r.reviewedAt) && utc(r.reviewedAt) < utc(w.notBefore), 'AUDIT_PREFLIGHT_ORDER');
  exact(r.launcherAccounting, ['sourceSha256', 'maximumOwnedProgramActors', 'maximumConsoleHosts', 'allLaunchersIncluded', 'closureMethodReviewed']); hash(r.launcherAccounting.sourceSha256);
  need(r.launcherAccounting.sourceSha256 === p.programs[1].sha256, 'AUDIT_EXACT_PARENT_SOURCE');
  need(r.launcherAccounting.maximumOwnedProgramActors === 2 && r.launcherAccounting.maximumConsoleHosts === 0 && r.launcherAccounting.allLaunchersIncluded === true && r.launcherAccounting.closureMethodReviewed === true, 'AUDIT_PROCESS_MECHANICS_HOLD');
  need(r.currentHostControlsVerified === true, 'AUDIT_HOST_CONTROLS'); return {packet: p, owner: o, amendment: a, preflight: r};
}

const mapJson = JSON.stringify(MAP).replaceAll("'", "''");
// This helper reads no control-file content. PRE observes one boot property;
// POST cannot query boot. Only the generated branch may set fixture ACLs.
export const AUDIT_QUERY_SCRIPT = String.raw`Set-StrictMode -Version Latest
$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';$watch=[Diagnostics.Stopwatch]::StartNew()
function N($v){if(-not $v){throw 'REJECTED'}}
function D([byte[]]$b){$s=[Security.Cryptography.SHA256]::Create();try{([BitConverter]::ToString($s.ComputeHash($b))).Replace('-','').ToLowerInvariant()}finally{$s.Dispose()}}
function Clock {N ($watch.ElapsedMilliseconds-lt 8000-and [DateTimeOffset]::UtcNow-lt $end)}
function Physical([string]$p){for($x=$p;$x;$x=[IO.Path]::GetDirectoryName($x)){$i=Microsoft.PowerShell.Management\Get-Item -LiteralPath $x -Force;N (($i.Attributes-band [IO.FileAttributes]::ReparsePoint)-eq 0)}}
function CheckAcl($a,[bool]$inherit=$false){N ($a.AreAccessRulesProtected);N ($a.GetOwner([Security.Principal.SecurityIdentifier]).Value-ceq $sid);$rights=@{};$children=@{};foreach($s in @($sid,'S-1-5-18')){$rights[$s]=[int64]0;$children[$s]=[int64]0};foreach($x in $a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){$who=$x.IdentityReference.Value;N ($x.AccessControlType-eq 'Allow'-and ($who-ceq $sid-or $who-ceq 'S-1-5-18'));if(($x.PropagationFlags-band [Security.AccessControl.PropagationFlags]::InheritOnly)-eq 0){$rights[$who]=$rights[$who]-bor [int64]$x.FileSystemRights};if(($x.InheritanceFlags-band 3)-eq 3-and $x.PropagationFlags-eq 0){$children[$who]=$children[$who]-bor [int64]$x.FileSystemRights}};foreach($s in @($sid,'S-1-5-18')){N (($rights[$s]-band [int64][Security.AccessControl.FileSystemRights]::FullControl)-eq [int64][Security.AccessControl.FileSystemRights]::FullControl);if($inherit){N (($children[$s]-band [int64][Security.AccessControl.FileSystemRights]::FullControl)-eq [int64][Security.AccessControl.FileSystemRights]::FullControl)}};return (D ([Text.Encoding]::UTF8.GetBytes($a.GetSecurityDescriptorSddlForm('All'))))}
function Private([string]$p,[bool]$inherit=$false){CheckAcl (Microsoft.PowerShell.Security\Get-Acl -LiteralPath $p) $inherit}
function Protect([string]$p){$i=Microsoft.PowerShell.Management\Get-Item -LiteralPath $p -Force;$a=Microsoft.PowerShell.Security\Get-Acl -LiteralPath $p;$a.SetAccessRuleProtection($true,$false);$a.SetOwner([Security.Principal.SecurityIdentifier]::new($sid));foreach($x in @($a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))){$a.RemoveAccessRuleSpecific($x)};foreach($s in @($sid,'S-1-5-18')){if($i.PSIsContainer){$rule=[Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($s),'FullControl','ContainerInherit,ObjectInherit','None','Allow')}else{$rule=[Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($s),'FullControl','Allow')};$a.AddAccessRule($rule)};Microsoft.PowerShell.Security\Set-Acl -LiteralPath $p -AclObject $a;return (Private $p)}
function Absent([string]$p){try{$null=Microsoft.PowerShell.Management\Get-Item -LiteralPath $p -Force;throw 'PRESENT'}catch [System.Management.Automation.ItemNotFoundException]{return}}
try {
 $text=[Console]::In.ReadToEnd();N ([Text.Encoding]::UTF8.GetByteCount($text)-le 65536);$q=$text|Microsoft.PowerShell.Utility\ConvertFrom-Json
 N ($q.schema-ceq 'forge.inspection08.minimum-audit-os-request.v1'-and ($q.phase-ceq 'ADMIT'-or $q.phase-ceq 'PRE'-or $q.phase-ceq 'POST'-or $q.phase-ceq 'PUBLISH'))
 N ($q.operationId-cmatch '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$');$end=[DateTimeOffset]::Parse($q.notAfter);Clock
 N ($q.generatedOnly-is [bool]-and $q.generatedOnly-eq $true)
 $isGenerated=$q.generatedOnly-eq $true;$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 if($isGenerated){N ($null-eq $q.authorization);$fixture=[IO.Path]::Combine([IO.Path]::GetTempPath(),'forge-minimum-audit-'+$q.operationId);N ([IO.Path]::GetFullPath($q.fixtureRoot)-ceq $fixture);$base=[IO.Path]::Combine($fixture,'base');$output=[IO.Path]::Combine($base,'output');$target=[IO.Path]::Combine($fixture,'audit-output')}
 else{N ($null-eq $q.fixtureRoot);$auth=$q.authorization;foreach($name in @('package','owner','amendment','preflight')){$raw=[Convert]::FromBase64String($auth.($name+'Bytes'));N ((D $raw)-ceq $auth.($name+'Sha256'))}
  $p=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($auth.packageBytes))|Microsoft.PowerShell.Utility\ConvertFrom-Json);$o=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($auth.ownerBytes))|Microsoft.PowerShell.Utility\ConvertFrom-Json);$a=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($auth.amendmentBytes))|Microsoft.PowerShell.Utility\ConvertFrom-Json);$r=([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($auth.preflightBytes))|Microsoft.PowerShell.Utility\ConvertFrom-Json)
  N ($o.schema-ceq 'forge.inspection08.minimum-audit-owner-grant.v1'-and $o.owner-ceq 'Joe'-and $o.approved-eq $true-and $o.operationId-ceq $q.operationId-and $o.maximumCollections-eq 1-and $o.automaticRetries-eq 0)
  N ($o.packageSha256-ceq $auth.packageSha256-and $o.amendmentSha256-ceq $auth.amendmentSha256-and $a.packageSha256-ceq $auth.packageSha256-and $a.approved-eq $true-and $a.noHistoricalReclassification-eq $true-and $a.noReleaseGateChange-eq $true)
  N ($r.reviewer-ceq '/root/final_stage_review'-and $r.verdict-ceq 'APPROVED_ONE_METADATA_COLLECTION'-and $r.ownerSha256-ceq $auth.ownerSha256-and $r.packageSha256-ceq $auth.packageSha256-and $r.operationId-ceq $q.operationId)
  N ($r.launcherAccounting.allLaunchersIncluded-eq $true-and $r.launcherAccounting.closureMethodReviewed-eq $true-and $r.launcherAccounting.maximumOwnedProgramActors-eq 2-and $r.launcherAccounting.maximumConsoleHosts-eq 0)
  N ([DateTimeOffset]::UtcNow-ge [DateTimeOffset]::Parse($o.window.notBefore)-and $end-le [DateTimeOffset]::Parse($o.window.workEndsAt)-and [DateTimeOffset]::Parse($o.window.cleanupEndsAt)-le [DateTimeOffset]::Parse('2026-12-21T02:23:21.0365844Z'))
  foreach($v in $p.programs){N ($v.path-cmatch '^scripts/[a-zA-Z0-9/_-]+\.mjs$');$f=[IO.Path]::Combine('D:\nursery\nursery',$v.path.Replace('/','\'));N ((D ([IO.File]::ReadAllBytes($f)))-ceq $v.sha256)}
  $guid=Microsoft.PowerShell.Management\Get-ItemPropertyValue -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid
  $liveContext=@{accountContextSha256=(D ([Text.Encoding]::UTF8.GetBytes('forge.h444-er1-account-context.v1'+[char]0+$sid)));hostContextSha256=(D ([Text.Encoding]::UTF8.GetBytes('forge.h444-er1-host-context.v1'+[char]0+$guid+[char]0+[Environment]::MachineName)))}
  N ($liveContext.accountContextSha256-ceq $q.generatedContext.accountContextSha256-and $liveContext.hostContextSha256-ceq $q.generatedContext.hostContextSha256)
  $base='D:\nursery\nursery\.git\forge-private-evidence\h444-er1-native-proof-2205f33d-20261213';$output=[IO.Path]::Combine($base,'accepted-inspection-08');$target=[IO.Path]::Combine('D:\nursery\nursery\.git\forge-private-evidence','minimum-custody-audit-'+$q.operationId)
 }
 $map=('` + mapJson + String.raw`'|Microsoft.PowerShell.Utility\ConvertFrom-Json)
 if($q.phase-ceq 'ADMIT'){$parent=[IO.Path]::GetDirectoryName($target);Physical $parent;if($isGenerated){$null=Protect $parent};$acl=Private $parent $true;Clock;[Console]::Out.WriteLine((@{schema='forge.inspection08.minimum-audit-parent-admission.v1';generatedOnly=$isGenerated;inheritableOwnerSystemOnly=$true;aclSha256=$acl;observedAt=[DateTime]::UtcNow.ToString('o')}|Microsoft.PowerShell.Utility\ConvertTo-Json -Compress));exit 0}
 if($q.phase-ceq 'PUBLISH'){
  Physical $target;$null=Private $target $true;N ($q.generatedFault-eq $null-or ($isGenerated-and $q.generatedFault-ceq 'PUBLISH_REJECT'));N ($q.generatedFault-cne 'PUBLISH_REJECT')
  $body=[Convert]::FromBase64String($q.publicationBody);N ($body.Length-gt 0-and $body.Length-le 65536-and $body.Length-eq $q.publicationBytes);N ((D $body)-ceq $q.publicationSha256)
  $held=([Text.UTF8Encoding]::new($false,$true).GetString($body)|Microsoft.PowerShell.Utility\ConvertFrom-Json);N ($held.schema-ceq 'forge.inspection08.minimum-audit-held-result.v1'-and $held.operationId-ceq $q.operationId-and $held.generatedOnly-eq $isGenerated-and $held.originalStatus-ceq 'HOLD'-and $held.originalTimeliness-ceq 'LATE'-and $held.certified-eq $false-and $held.standingGateCleared-eq $false)
  if(-not $isGenerated){N ($held.packageSha256-ceq $q.authorization.packageSha256-and $held.ownerSha256-ceq $q.authorization.ownerSha256-and $held.amendmentSha256-ceq $q.authorization.amendmentSha256-and $held.preflightSha256-ceq $q.authorization.preflightSha256)}
  $security=[Security.AccessControl.FileSecurity]::new();$security.SetOwner([Security.Principal.SecurityIdentifier]::new($sid));$security.SetAccessRuleProtection($true,$false);foreach($who in @($sid,'S-1-5-18')){$security.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($who),'FullControl','Allow'))}
  $file=[IO.Path]::Combine($target,'sanitized-result.json');$s=[IO.FileStream]::new($file,[IO.FileMode]::CreateNew,[Security.AccessControl.FileSystemRights]::FullControl,[IO.FileShare]::None,4096,[IO.FileOptions]::None,$security)
  try{Clock;$before=CheckAcl ($s.GetAccessControl());N ($s.Length-eq 0);$s.Write($body,0,$body.Length);$s.Flush($true);Clock;$s.Position=0;$back=New-Object byte[] $body.Length;$offset=0;while($offset-lt $back.Length){Clock;$n=$s.Read($back,$offset,$back.Length-$offset);N ($n-gt 0);$offset+=$n};N ($s.ReadByte()-eq -1-and (D $back)-ceq $q.publicationSha256-and (CheckAcl ($s.GetAccessControl()))-ceq $before);[Array]::Clear($back,0,$back.Length)}finally{$s.Dispose();[Array]::Clear($body,0,$body.Length)}
  Clock;[Console]::Out.WriteLine((@{schema='forge.inspection08.minimum-audit-publication.v1';sha256=$q.publicationSha256;bytes=[int]$q.publicationBytes;aclSha256=$before;atomicProtectedCreate=$true;sameHandleAclBeforeWrite=$true;sameHandleReadback=$true;publishedAt=[DateTime]::UtcNow.ToString('o');publisherOwnCloseClaimed=$false}|Microsoft.PowerShell.Utility\ConvertTo-Json -Compress));exit 0
 }
 Physical $target;if($q.phase-ceq 'PRE'){ $null=Protect $target }else{$null=Private $target $true}
 $rows=@();foreach($v in @(@{id='base';p=$base},@{id='output';p=$output})+@($map.controls|Microsoft.PowerShell.Core\ForEach-Object {@{id=$_.name;p=[IO.Path]::Combine($output,$_.name)}})+@(@{id='pending';p=[IO.Path]::Combine($output,$map.slots[0].name)})){
  Clock;Physical $v.p;if($isGenerated-and $q.phase-ceq 'PRE'){$null=Protect $v.p};$rows+=@{id=$v.id;aclSha256=(Private $v.p);observedAt=[DateTime]::UtcNow.ToString('o')}
 }
 foreach($v in $map.absent){Clock;$parent=if($v.area-ceq 'base'){$base}else{$output};Absent ([IO.Path]::Combine($parent,$v.name))};Absent ([IO.Path]::Combine($output,$map.slots[1].name))
 $boot=$null;$context=$null;if($q.phase-ceq 'PRE'){if($isGenerated){$boot='2026-12-20T00:00:00.0000000Z';$context=$q.generatedContext}else{
  $context=$liveContext
  $os=@(CimCmdlets\Get-CimInstance -ClassName Win32_OperatingSystem -Property LastBootUpTime);N ($os.Count-eq 1);$boot=$os[0].LastBootUpTime.ToUniversalTime().ToString('o')
 }}
 Clock;[Console]::Out.WriteLine((@{schema='forge.inspection08.minimum-audit-os-receipt.v1';phase=$q.phase;generatedOnly=$isGenerated;rows=$rows;absentVerified=$true;finalAbsent=$true;bootAt=$boot;context=$context;bootQueried=($q.phase-ceq 'PRE'-and -not $isGenerated);observedAt=[DateTime]::UtcNow.ToString('o');outputAclSha256=(Private $target)}|Microsoft.PowerShell.Utility\ConvertTo-Json -Compress -Depth 8))
}catch{[Console]::Out.WriteLine('{"status":"HOLD","reason":"ALLOWLISTED_OS_METADATA_REJECTED"}');exit 1}`;
export const AUDIT_QUERY_SHA256 = H(Buffer.from(AUDIT_QUERY_SCRIPT));
assert.ok(Buffer.byteLength(AUDIT_QUERY_SCRIPT) <= 24576, 'AUDIT_FIXED_COMMAND_BOUND');

const wire = bundle => bundle === null ? null : Object.fromEntries(Object.entries(bundle).map(([k, v]) => [k, Buffer.isBuffer(v) ? v.toString('base64') : v]));
export const unwireAuditAuthorization = bundle => bundle === null ? null : Object.fromEntries(Object.entries(bundle).map(([k, v]) => [k, k.endsWith('Bytes') ? Buffer.from(v, 'base64') : v]));
const environment = () => ({...Object.fromEntries(['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP'].filter(k => process.env[k]).map(k => [k, process.env[k]])), PATH: 'C:/WINDOWS/System32'});
export function validateAuditGeneratedRoot(root, operationId) {
  uuid(operationId); need(typeof root === 'string' && !/[\\/](?:\.git|forge-private-evidence|accepted-inspection[^\\/]*)[\\/]/i.test(root + '/'), 'AUDIT_GENERATED_PRIVATE_ROOT');
  need(win32.resolve(root).toLowerCase() === win32.resolve(tmpdir(), 'forge-minimum-audit-' + operationId).toLowerCase(), 'AUDIT_GENERATED_ROOT'); return root;
}
async function physical(p, directory = false) {
  const full = resolve(p); for (let a = full;; a = dirname(a)) { const s = await fs.promises.lstat(a); need(!s.isSymbolicLink(), 'AUDIT_REPARSE'); need((await fs.promises.realpath(a)).toLowerCase() === a.toLowerCase(), 'AUDIT_PHYSICAL'); if (dirname(a) === a) break; }
  const s = await fs.promises.lstat(full, {bigint: true}); need(directory ? s.isDirectory() : s.isFile(), 'AUDIT_FILE_TYPE'); if (!directory) need(s.nlink === 1n, 'AUDIT_LINKS');
  return statIdentity(s);
}
function statIdentity(s) {return {deviceId: String(s.dev), inodeId: String(s.ino), bytes: Number(s.size), links: Number(s.nlink), mtimeNs: String(s.mtimeNs), ctimeNs: String(s.ctimeNs)};}
function sameIdentity(a, b, directory = false) { for (const key of directory ? ['deviceId', 'inodeId'] : Object.keys(a)) need(a[key] === b[key], 'AUDIT_IDENTITY_CHANGED'); }
function pathsFor(generatedOnly, fixtureRoot, operationId) {
  if (generatedOnly) validateAuditGeneratedRoot(fixtureRoot, operationId);
  return generatedOnly ? {base: resolve(fixtureRoot, 'base'), output: resolve(fixtureRoot, 'base/output'), target: resolve(fixtureRoot, 'audit-output')} : {...MAP.roots, target: resolve('D:/nursery/nursery/.git/forge-private-evidence', 'minimum-custody-audit-' + operationId)};
}
function verifyRuntimeAndSources(packet = null) {
  need(process.platform === 'win32' && process.version === 'v20.20.0' && win32.resolve(process.execPath).toLowerCase() === win32.resolve(RUNTIMES.node.path).toLowerCase(), 'AUDIT_NODE_RUNTIME');
  for (const pin of Object.values(RUNTIMES)) need(H(fs.readFileSync(pin.path)) === pin.sha256, 'AUDIT_RUNTIME_CHANGED');
  if (packet) {
    let head = fs.readFileSync('D:/nursery/nursery/.git/HEAD', 'utf8').trim();
    if (head.startsWith('ref: ')) {const ref = head.slice(5); need(['refs/heads/main', 'refs/heads/codex/development'].includes(ref), 'AUDIT_SOURCE_BRANCH');
      try { head = fs.readFileSync(resolve('D:/nursery/nursery/.git', ref), 'utf8').trim(); }
      catch (e) { if (e.code !== 'ENOENT') throw e; const rows = fs.readFileSync('D:/nursery/nursery/.git/packed-refs', 'utf8').split('\n'); head = rows.find(s => s.endsWith(' ' + ref))?.split(' ')[0]; }
    }
    need(head === packet.candidate, 'AUDIT_CANDIDATE_CHANGED');
    for (const v of packet.programs) need(H(fs.readFileSync(resolve('D:/nursery/nursery', v.path))) === v.sha256, 'AUDIT_SOURCE_CHANGED');
  }
}
const coreHelper = h => Object.fromEntries(['pid', 'startedAt', 'finishedAt', 'actualClose', 'code', 'signal', 'killRequested', 'stdoutBytes', 'stderrBytes', 'stdoutEnded', 'stderrEnded', 'monotonicElapsedMs', 'headroomAvailableBytes', 'headroomObservedAt'].map(k => [k, h[k]]));
export function verifyAuditHelperReceipt(h, end, maximumBytes) {
  need(h.actualClose === true && h.code === 0 && h.signal === null && h.killRequested === false && h.stdoutEnded === true && h.stderrEnded === true && h.stderrBytes === 0 && h.stdoutBytes <= maximumBytes, 'AUDIT_HELPER_CLOSURE');
  need(Number.isSafeInteger(h.pid) && h.pid > 0 && utc(h.startedAt) <= utc(h.finishedAt) && utc(h.finishedAt) <= utc(end) && utc(h.finishedAt) - utc(h.startedAt) <= 10000 && Number.isFinite(h.monotonicElapsedMs) && h.monotonicElapsedMs >= 0 && h.monotonicElapsedMs <= 10000 && h.headroomAvailableBytes >= AUDIT_LIMITS.reserveBytes, 'AUDIT_HELPER_TIME'); return h;
}

// All potentially blocking private IO belongs to a single bounded child. The
// watchdog records actual EOF/close; kill requested or unknown close is HOLD.
export async function runAuditChild(kind, request, stopAt, remainingBytes = AUDIT_LIMITS.stdoutBytes) {
  need(request?.generatedOnly === true, 'AUDIT_V1_RETIRED');
  need(['NODE', 'POWERSHELL'].includes(kind) && remainingBytes > 0 && remainingBytes <= AUDIT_LIMITS.stdoutBytes, 'AUDIT_CHILD_KIND');
  const available = freemem(), headroomObservedAt = now(); need(available >= AUDIT_LIMITS.reserveBytes, 'AUDIT_RESOURCE_ADMISSION'); const startedAt = now(), mono = performance.now(), end = Math.min(Date.now() + 10000, utc(stopAt));
  need(end - Date.now() > 2000, 'AUDIT_HELPER_WINDOW'); const input = Buffer.from(JSON.stringify(request)); need(input.length <= 65536, 'AUDIT_PUBLIC_INPUT_BOUND');
  return new Promise(resolveDone => {
    const executable = kind === 'NODE' ? RUNTIMES.node.path : RUNTIMES.powershell.path;
    const args = kind === 'NODE' ? [resolve('D:/nursery/nursery', AUDIT_FILES[1]), '--worker'] : ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', AUDIT_QUERY_SCRIPT];
    const child = spawn(executable, args, {windowsHide: true, cwd: 'D:/nursery/nursery', env: environment(), stdio: ['pipe', 'pipe', 'pipe']});
    const h = {kind, phase: request.phase, pid: child.pid ?? null, startedAt, finishedAt: null, actualClose: false, code: null, signal: null, killRequested: false, stdoutBytes: 0, stdoutSha256: null, stderrBytes: 0, stdoutEnded: false, stderrEnded: false, stdoutEndedAt: null, stderrEndedAt: null, monotonicElapsedMs: null, headroomAvailableBytes: available, headroomObservedAt};
    let out = Buffer.alloc(0), settled = false, exceeded = false;
    const stop = () => { if (settled || h.killRequested) return; h.killRequested = true; try { child.kill(); } catch { /* Unknown remains HOLD. */ } };
    const finish = (closed, code = null, signal = null) => { if (settled) return; settled = true; clearTimeout(timer); clearTimeout(last); clearInterval(memory); Object.assign(h, {actualClose: closed, code, signal, stdoutSha256: exceeded ? null : H(out), finishedAt: now(), monotonicElapsedMs: performance.now() - mono});
      let verified = false; try { verifyAuditHelperReceipt(h, new Date(end).toISOString(), remainingBytes); verified = !exceeded && Date.now() <= end; } catch { /* Preserve observed facts. */ }
      if (!closed) { for (const s of [child.stdin, child.stdout, child.stderr]) s.destroy(); child.unref(); }
      resolveDone({verified, receipt: h, body: verified ? out : null}); };
    const timer = setTimeout(stop, Math.max(1, Math.min(8000, end - Date.now() - 2000))), last = setTimeout(() => finish(false), Math.max(1, end - Date.now()));
    const memory = setInterval(() => { if (freemem() < AUDIT_LIMITS.reserveBytes || Date.now() >= end || performance.now() - mono >= 10000) stop(); }, 25);
    child.stdout.on('data', b => { h.stdoutBytes += b.length; if (h.stdoutBytes > remainingBytes) { exceeded = true; stop(); } else out = Buffer.concat([out, b]); }); child.stderr.on('data', b => { h.stderrBytes += b.length; if (h.stderrBytes > 4096) stop(); });
    child.stdout.on('end', () => { h.stdoutEnded = true; h.stdoutEndedAt = now(); }); child.stderr.on('end', () => { h.stderrEnded = true; h.stderrEndedAt = now(); });
    child.on('error', () => child.pid ? stop() : finish(false)); child.on('close', (code, signal) => finish(true, code, signal)); child.stdin.on('error', stop); child.stdin.end(input);
  });
}

export function validateAuditOsReceipt(value, phase, generatedOnly) {
  exact(value, ['schema', 'phase', 'generatedOnly', 'rows', 'absentVerified', 'finalAbsent', 'bootAt', 'context', 'bootQueried', 'observedAt', 'outputAclSha256']);
  need(value.schema === 'forge.inspection08.minimum-audit-os-receipt.v1' && value.phase === phase && value.generatedOnly === generatedOnly && value.absentVerified === true && value.finalAbsent === true, 'AUDIT_OS_RECEIPT');
  const ids = ['base', 'output', ...MAP.controls.map(x => x.name), 'pending']; need(value.rows.length === ids.length, 'AUDIT_OS_COUNT');
  value.rows.forEach((x, i) => { exact(x, ['id', 'aclSha256', 'observedAt']); need(x.id === ids[i], 'AUDIT_OS_NAME'); hash(x.aclSha256); utc(x.observedAt); }); hash(value.outputAclSha256); utc(value.observedAt);
  if (phase === 'PRE') { same(value.context, C.context); need(utc(value.bootAt) > utc(C.originalWindow.expiresAt) && utc(value.bootAt) <= utc(value.observedAt), 'AUDIT_BOOT'); need(value.bootQueried === !generatedOnly, 'AUDIT_BOOT_KIND'); }
  else need(value.bootAt === null && value.context === null && value.bootQueried === false, 'AUDIT_SECOND_BOOT_FORBIDDEN'); return value;
}

export function validateAuditCreationParent(v, generatedOnly) {
  exact(v, ['schema', 'generatedOnly', 'inheritableOwnerSystemOnly', 'aclSha256', 'observedAt']);
  need(v.schema === 'forge.inspection08.minimum-audit-parent-admission.v1' && v.generatedOnly === generatedOnly && v.inheritableOwnerSystemOnly === true, 'AUDIT_CREATION_PARENT'); hash(v.aclSha256); utc(v.observedAt); return v;
}
export function validateAuditPublication(v) {
  exact(v, ['schema', 'sha256', 'bytes', 'aclSha256', 'atomicProtectedCreate', 'sameHandleAclBeforeWrite', 'sameHandleReadback', 'publishedAt', 'publisherOwnCloseClaimed']);
  need(v.schema === 'forge.inspection08.minimum-audit-publication.v1' && Number.isSafeInteger(v.bytes) && v.bytes > 0 && v.bytes <= 65536 && v.atomicProtectedCreate === true && v.sameHandleAclBeforeWrite === true && v.sameHandleReadback === true && v.publisherOwnCloseClaimed === false, 'AUDIT_ATOMIC_PUBLICATION'); hash(v.sha256); hash(v.aclSha256); utc(v.publishedAt); return v;
}
function validateIdentity(v) { exact(v, ['deviceId', 'inodeId', 'bytes', 'links', 'mtimeNs', 'ctimeNs']); for (const k of ['deviceId', 'inodeId', 'mtimeNs', 'ctimeNs']) assert.match(v[k], /^\d+$/); need(Number.isSafeInteger(v.bytes) && v.bytes >= 0 && Number.isSafeInteger(v.links) && v.links > 0, 'AUDIT_IDENTITY_VALUE'); return v; }
function validateMarker(v, name) {exact(v, ['name', 'identity', 'sha256']); need(v.name === name, 'AUDIT_MARKER_NAME'); validateIdentity(v.identity); need(v.identity.links === 1 && v.identity.bytes > 0 && v.identity.bytes < 1024, 'AUDIT_MARKER_LENGTH'); hash(v.sha256);}

export async function runAuditWorker(request) {
  need(request?.generatedOnly === true, 'AUDIT_V1_RETIRED');
  exact(request, ['schema', 'phase', 'operationId', 'generatedOnly', 'fixtureRoot', 'authorization', 'window', 'startedAt', 'headroom', 'creationParent', 'allocationIdentity', 'pre', 'identities', 'helpers', 'publication', 'generatedFault']);
  need(request.schema === 'forge.inspection08.minimum-audit-worker-request.v1' && typeof request.generatedOnly === 'boolean' && ['ALLOCATE', 'READ', 'VERIFY', 'FINAL'].includes(request.phase), 'AUDIT_WORKER_PHASE'); uuid(request.operationId);
  const bundle = unwireAuditAuthorization(request.authorization), admission = request.generatedOnly ? null : validateAuditAuthorization(bundle);
  if (request.generatedOnly) need(request.authorization === null, 'AUDIT_GENERATED_AUTHORITY'); else { need(admission.owner.operationId === request.operationId, 'AUDIT_WORKER_OPERATION'); same(admission.owner.window, request.window); }
  need(request.generatedFault === null || request.generatedOnly && ['NODE_READ_STALL', 'PUBLISH_REJECT'].includes(request.generatedFault), 'AUDIT_GENERATED_FAULT_SCOPE');
  verifyRuntimeAndSources(admission?.packet); need(freemem() >= AUDIT_LIMITS.reserveBytes && Date.now() < utc(request.window.workEndsAt), 'AUDIT_WORKER_ADMISSION');
  const p = pathsFor(request.generatedOnly, request.fixtureRoot, request.operationId); validateAuditCreationParent(request.creationParent, request.generatedOnly);
  const marker = async name => { const body = bytes({operationId: request.operationId, phase: request.phase, consumedAt: now()}), fd = await fs.promises.open(resolve(p.target, name), 'wx'); let identity;
    try { await fd.writeFile(body); await fd.sync(); const s = await fd.stat({bigint: true}); need(s.isFile() && s.nlink === 1n && Number(s.size) === body.length, 'AUDIT_MARKER_IDENTITY'); identity = statIdentity(s); } finally { await fd.close(); }
    sameIdentity(identity, await physical(resolve(p.target, name))); return {name, identity, sha256: H(body)}; };
  if (request.phase === 'ALLOCATE') { await physical(dirname(p.target), true); await fs.promises.mkdir(p.target); const identity = await physical(p.target, true), creationMarker = await marker('collection-started.json'); return {schema: 'forge.inspection08.minimum-audit-allocated.v1', identity, creationMarker}; }
  sameIdentity(request.allocationIdentity, await physical(p.target, true), true);
  if (request.phase === 'READ') {
    if (request.generatedFault === 'NODE_READ_STALL') for (;;) { /* Explicit generated-only watchdog exercise. */ }
    const creationMarker = await marker('read-started.json'); validateAuditOsReceipt(request.pre, 'PRE', request.generatedOnly); const records = {}, buffers = [], identities = {}, attributes = [], f = request.generatedOnly ? makeMinimumClosureGeneratedFixture() : null;
    try {
      for (const v of MAP.controls) { const file = resolve(p.output, v.name), pre = await physical(file); need(pre.bytes > 0 && pre.bytes <= v.maximumBytes, 'AUDIT_RECORD_BOUND');
        const fd = await fs.promises.open(file, 'r'); try { const st = await fd.stat({bigint: true}); need(String(st.dev) === pre.deviceId && String(st.ino) === pre.inodeId && st.nlink === 1n && Number(st.size) === pre.bytes, 'AUDIT_OPEN_IDENTITY');
          const body = Buffer.alloc(pre.bytes); buffers.push(body); let offset = 0; while (offset < body.length) { need(Date.now() < utc(request.window.workEndsAt), 'AUDIT_READ_DEADLINE'); const x = await fd.read(body, offset, Math.min(65536, body.length - offset), offset); need(x.bytesRead > 0, 'AUDIT_READ_SHORT'); offset += x.bytesRead; }
          const last = await fd.stat({bigint: true}); need(String(last.dev) === pre.deviceId && String(last.ino) === pre.inodeId && String(last.mtimeNs) === pre.mtimeNs && String(last.ctimeNs) === pre.ctimeNs && Number(last.size) === pre.bytes, 'AUDIT_DESCRIPTOR_CHANGED'); records[v.name] = body;
        } finally { await fd.close(); } sameIdentity(pre, await physical(file)); identities[v.name] = pre;
        attributes.push({name: v.name, attributes: {deviceId: pre.deviceId, inodeId: pre.inodeId, bytes: pre.bytes, links: pre.links, regular: true, reparseFree: true, aclProtected: true, ownerSystemOnly: true, stablePreOpenPost: true, observedAt: now()}});
      }
      const pending = await physical(resolve(p.output, MAP.slots[0].name)); need(pending.bytes === 0 && pending.links === 1, 'AUDIT_PENDING'); identities.pending = pending;
      for (const area of ['base', 'output']) identities[area] = await physical(p[area], true);
      const observedAt = now(), checkAbsent = async file => { try { await fs.promises.lstat(file); throw Error('AUDIT_ABSENT_CONFLICT'); } catch (e) { if (e.code !== 'ENOENT') throw e; } };
      const absent = []; for (const v of MAP.absent) { await checkAbsent(resolve(p[v.area], v.name)); absent.push({area: v.area, name: v.name, state: 'ABSENT', observedAt}); } await checkAbsent(resolve(p.output, MAP.slots[1].name));
      const modelPending = request.generatedOnly ? {deviceId: C.slot.deviceId, inodeId: C.slot.inodeId} : {deviceId: pending.deviceId, inodeId: pending.inodeId};
      const observation = {schema: 'forge.inspection08.minimum-supplied-observation.v1', auditWindow: {notBefore: request.window.notBefore, expiresAt: request.window.cleanupEndsAt}, startedAt: request.startedAt, finishedAt: observedAt, records, recordAttributes: attributes, absent,
        directories: ['base', 'output'].map(area => ({area, physicalPathMatches: true, ancestorsNoReparse: true, aclProtected: true, ownerSystemOnly: true, stableIdentity: true, observedAt})),
        pendingSlot: {...attributes[0].attributes, ...modelPending, bytes: 0, links: 1, observedAt}, finalAbsent: true,
        boot: {className: 'Win32_OperatingSystem', properties: ['LastBootUpTime'], rowCount: 1, context: request.pre.context, bootAt: request.pre.bootAt, observedAt: request.pre.observedAt, kernelBootVerified: true},
        headroom: request.headroom, helperCloses: request.helpers.map(coreHelper)};
      const result = evaluateMinimumClosureFacts(observation, {fixture: f?.fixture ?? null}); need(result.status === (request.generatedOnly ? 'GENERATED_PREDICATE_VERIFIED' : 'SUPPLIED_FACTS_VALID_NOT_ADOPTED'), 'AUDIT_IMMUTABLE_PREDICATE_HOLD');
      return {schema: 'forge.inspection08.minimum-audit-read.v1', result, identities, creationMarker, finishedAt: now(), generatedSlotIdentityTranslation: request.generatedOnly, bootObservationKind: request.generatedOnly ? 'GENERATED_FIXED_BOOT_MODEL' : 'ACTUAL_SINGLE_CIM_PROPERTY'};
    } finally { for (const b of buffers) b.fill(0); }
  }
  if (request.phase === 'VERIFY') { const creationMarker = await marker('verify-started.json'); for (const [id, before] of Object.entries(request.identities)) { const directory = ['base', 'output'].includes(id), file = directory ? p[id] : resolve(p.output, id === 'pending' ? MAP.slots[0].name : id); need(directory || id === 'pending' || MAP.controls.some(x => x.name === id), 'AUDIT_VERIFY_NAME'); sameIdentity(before, await physical(file, directory), directory); } return {schema: 'forge.inspection08.minimum-audit-verify.v1', identitiesStable: true, creationMarker, verifiedAt: now()}; }
  validateAuditPublication(request.publication); const file = resolve(p.target, 'sanitized-result.json'), pre = await physical(file); need(pre.bytes === request.publication.bytes && pre.links === 1, 'AUDIT_FINAL_PUBLICATION_LENGTH');
  const fd = await fs.promises.open(file, 'r'); let digest;
  try { const s = await fd.stat({bigint: true}); sameIdentity(pre, statIdentity(s)); const body = await fd.readFile(); need(body.length === pre.bytes, 'AUDIT_FINAL_READ_BOUND'); digest = H(body); body.fill(0); sameIdentity(pre, statIdentity(await fd.stat({bigint: true}))); } finally { await fd.close(); }
  sameIdentity(pre, await physical(file)); need(digest === request.publication.sha256, 'AUDIT_FINAL_PUBLICATION_HASH');
  return {schema: 'forge.inspection08.minimum-audit-final-identity.v1', sha256: digest, bytes: pre.bytes, identity: pre, verifiedAt: now()};
}

export async function collectMinimumAudit({authorization = null, generatedOnly = false, fixtureRoot = null, operationId = null, generatedFault = null} = {}) {
  need(generatedOnly === true, 'AUDIT_V1_RETIRED');
  need(typeof generatedOnly === 'boolean', 'AUDIT_MODE');
  const admission = generatedOnly ? null : validateAuditAuthorization(authorization); if (generatedOnly) { uuid(operationId); validateAuditGeneratedRoot(fixtureRoot, operationId); need(authorization === null, 'AUDIT_GENERATED_AUTHORITY'); } else operationId = admission.owner.operationId;
  need(generatedFault === null || generatedOnly && ['NODE_READ_STALL', 'PUBLISH_REJECT'].includes(generatedFault), 'AUDIT_GENERATED_FAULT_SCOPE');
  verifyRuntimeAndSources(admission?.packet); const availableBytes = freemem(), observedAt = now(); need(availableBytes >= AUDIT_LIMITS.reserveBytes, 'AUDIT_RESOURCE_ADMISSION');
  const headroom = {platform: 'win32', availableBytes, reserveBytes: AUDIT_LIMITS.reserveBytes, observedAt}, startedAt = now(), mono = performance.now();
  const window = generatedOnly ? {notBefore: startedAt, workEndsAt: new Date(Date.now() + 90000).toISOString(), cleanupEndsAt: new Date(Date.now() + 100000).toISOString()} : admission.owner.window;
  const helpers = []; let totalBytes = 0, creationParent = null, allocation = null, pre = null, read = null, verified = null, publication = null, final = null;
  const ownedOutputs = () => [allocation?.creationMarker, read?.creationMarker, verified?.creationMarker].filter(Boolean);
  const invoke = async (kind, phase, extra = {}) => { need(Date.now() < utc(window.workEndsAt) && performance.now() - mono < utc(window.workEndsAt) - utc(startedAt), 'AUDIT_TOTAL_WINDOW');
    const request = kind === 'NODE' ? {schema: 'forge.inspection08.minimum-audit-worker-request.v1', phase, operationId, generatedOnly, fixtureRoot, authorization: wire(authorization), window, startedAt, headroom, creationParent, allocationIdentity: allocation?.identity ?? null, pre, identities: read?.identities ?? null, helpers, publication, generatedFault, ...extra} :
      {schema: 'forge.inspection08.minimum-audit-os-request.v1', phase, operationId, generatedOnly, fixtureRoot, authorization: wire(authorization), generatedContext: C.context, notAfter: new Date(Math.min(Date.now() + 8000, utc(window.workEndsAt))).toISOString(), publicationBody: null, publicationSha256: null, publicationBytes: null, generatedFault, ...extra};
    const x = await runAuditChild(kind, request, window.workEndsAt, AUDIT_LIMITS.stdoutBytes - totalBytes); helpers.push(x.receipt); totalBytes += x.receipt.stdoutBytes; need(x.verified, 'AUDIT_CHILD_CLOSURE_UNVERIFIED'); return parsePublic(x.body, AUDIT_LIMITS.stdoutBytes); };
  try {
    creationParent = validateAuditCreationParent(await invoke('POWERSHELL', 'ADMIT'), generatedOnly);
    allocation = await invoke('NODE', 'ALLOCATE'); exact(allocation, ['schema', 'identity', 'creationMarker']); need(allocation.schema === 'forge.inspection08.minimum-audit-allocated.v1', 'AUDIT_ALLOCATION'); validateIdentity(allocation.identity); validateMarker(allocation.creationMarker, 'collection-started.json');
    pre = validateAuditOsReceipt(await invoke('POWERSHELL', 'PRE'), 'PRE', generatedOnly);
    read = await invoke('NODE', 'READ'); need(read.schema === 'forge.inspection08.minimum-audit-read.v1', 'AUDIT_READ_RECEIPT');
    const post = validateAuditOsReceipt(await invoke('POWERSHELL', 'POST'), 'POST', generatedOnly); same(post.rows.map(x => [x.id, x.aclSha256]), pre.rows.map(x => [x.id, x.aclSha256])); need(post.outputAclSha256 === pre.outputAclSha256, 'AUDIT_OUTPUT_ACL_CHANGED');
    verified = await invoke('NODE', 'VERIFY'); need(verified.schema === 'forge.inspection08.minimum-audit-verify.v1' && verified.identitiesStable === true, 'AUDIT_FINAL_IDENTITIES');
    const held = {schema: 'forge.inspection08.minimum-audit-held-result.v1', operationId, packageSha256: authorization?.packageSha256 ?? null, ownerSha256: authorization?.ownerSha256 ?? null, amendmentSha256: authorization?.amendmentSha256 ?? null, preflightSha256: authorization?.preflightSha256 ?? null,
      startedAt, observationsFinishedAt: now(), window, generatedOnly, creationParent, allocation, pre, post, read, verified, helpers: [...helpers], aggregateSanitizedChildStdoutBytes: totalBytes,
      allObservationHelpersActuallyClosed: true, publisherOwnCloseClaimed: false, originalStatus: 'HOLD', originalTimeliness: 'LATE', standingGateCleared: false, authenticDispatchAuthorized: false, certified: false};
    validateAuditHeldResult(held); const body = bytes(held); publication = validateAuditPublication(await invoke('POWERSHELL', 'PUBLISH', {publicationBody: body.toString('base64'), publicationSha256: H(body), publicationBytes: body.length}));
    need(publication.sha256 === H(body) && publication.bytes === body.length, 'AUDIT_PUBLICATION_BODY'); final = await invoke('NODE', 'FINAL'); need(final.schema === 'forge.inspection08.minimum-audit-final-identity.v1' && final.sha256 === publication.sha256 && final.bytes === publication.bytes, 'AUDIT_FINAL_PUBLICATION');
    const parent = {schema: 'forge.inspection08.minimum-audit-parent-close.v1', operationId, status: 'COLLECTED_AND_PUBLISHED_PENDING_INDEPENDENT_REVIEW', startedAt, finishedAt: now(), window, generatedOnly, helpers, publication,
      preflightSha256: authorization?.preflightSha256 ?? null, allocationIdentity: allocation.identity, ownedOutputs: ownedOutputs(), final, heldResultSha256: publication.sha256, aggregateSanitizedChildStdoutBytes: totalBytes,
      processAccounting: {declaredMaximumSimultaneousProgramActors: 2, actualTransitiveProcessCountMeasuredByCollector: false, launcherAndConsoleHostAdmission: generatedOnly ? 'NOT_A_LIVE_AUTHORITY_PROOF' : admission.preflight.launcherAccounting},
      originalStatus: 'HOLD', originalTimeliness: 'LATE', originalTimelyClosureCertified: false, standingGateCleared: false, authenticDispatchAuthorized: false, certified: false};
    validateAuditParentReceipt(parent, held, H(body), body.length); return parent;
  } catch (e) { return {schema: 'forge.inspection08.minimum-audit-parent-close.v1', operationId, status: 'HOLD', reason: safeReason(e), startedAt, finishedAt: now(), generatedOnly, helpers, publication,
    allocationIdentity: allocation?.identity ?? null, ownedOutputs: ownedOutputs(), final, aggregateSanitizedChildStdoutBytes: totalBytes, allNewFilesDisposition: 'PRESERVE_NO_DELETE_NO_RETRY', originalStatus: 'HOLD', originalTimeliness: 'LATE', standingGateCleared: false, authenticDispatchAuthorized: false, certified: false}; }
}

export const makeAuditGeneratedFixture = makeMinimumClosureGeneratedFixture;
export const auditBytes = bytes;
export const auditSha256 = H;

export function validateAuditHeldResult(v) {
  exact(v, ['schema', 'operationId', 'packageSha256', 'ownerSha256', 'amendmentSha256', 'preflightSha256', 'startedAt', 'observationsFinishedAt', 'window', 'generatedOnly', 'creationParent', 'allocation', 'pre', 'post', 'read', 'verified', 'helpers', 'aggregateSanitizedChildStdoutBytes', 'allObservationHelpersActuallyClosed', 'publisherOwnCloseClaimed', 'originalStatus', 'originalTimeliness', 'standingGateCleared', 'authenticDispatchAuthorized', 'certified']);
  need(v.schema === 'forge.inspection08.minimum-audit-held-result.v1' && typeof v.generatedOnly === 'boolean', 'AUDIT_HELD_SCHEMA'); uuid(v.operationId);
  exact(v.window, v.generatedOnly ? ['notBefore', 'workEndsAt', 'cleanupEndsAt'] : ['notBefore', 'workEndsAt', 'cleanupEndsAt', 'metadataNotAfter', 'recordingNotAfter', 'custodyNotAfter']);
  need(utc(v.window.notBefore) <= utc(v.startedAt) && utc(v.window.workEndsAt) + 10000 <= utc(v.window.cleanupEndsAt) && utc(v.window.cleanupEndsAt) - utc(v.window.notBefore) <= AUDIT_LIMITS.collectionMs, 'AUDIT_HELD_WINDOW');
  if (!v.generatedOnly) {
    need(![C.operationId, '3f70f451-4e93-4400-ae4b-83814eb890dd'].includes(v.operationId), 'AUDIT_HELD_CONSUMED_OPERATION');
    need(v.window.custodyNotAfter === C.limits.retentionNotAfter && nanos(v.window.cleanupEndsAt) <= nanos(v.window.metadataNotAfter) && nanos(v.window.metadataNotAfter) <= nanos(v.window.recordingNotAfter) && nanos(v.window.recordingNotAfter) <= nanos(v.window.custodyNotAfter) && nanos(v.window.metadataNotAfter) <= nanos(AUDIT_LIMITS.metadataNotAfter) && nanos(v.window.recordingNotAfter) <= nanos(AUDIT_LIMITS.recordingNotAfter), 'AUDIT_HELD_CUSTODY');
  }
  for (const key of ['packageSha256', 'ownerSha256', 'amendmentSha256', 'preflightSha256']) if (v.generatedOnly) need(v[key] === null, 'AUDIT_GENERATED_GRANT'); else hash(v[key]);
  need(v.originalStatus === 'HOLD' && v.originalTimeliness === 'LATE' && v.standingGateCleared === false && v.authenticDispatchAuthorized === false && v.certified === false && v.publisherOwnCloseClaimed === false && v.allObservationHelpersActuallyClosed === true, 'AUDIT_HELD_LIMITS');
  validateAuditOsReceipt(v.pre, 'PRE', v.generatedOnly); validateAuditOsReceipt(v.post, 'POST', v.generatedOnly);
  validateAuditCreationParent(v.creationParent, v.generatedOnly); exact(v.allocation, ['schema', 'identity', 'creationMarker']); need(v.allocation.schema === 'forge.inspection08.minimum-audit-allocated.v1', 'AUDIT_HELD_ALLOCATION'); validateIdentity(v.allocation.identity); validateMarker(v.allocation.creationMarker, 'collection-started.json');
  same(v.pre.rows.map(x => [x.id, x.aclSha256]), v.post.rows.map(x => [x.id, x.aclSha256])); need(v.pre.outputAclSha256 === v.post.outputAclSha256, 'AUDIT_HELD_ACL');
  exact(v.read, ['schema', 'result', 'identities', 'creationMarker', 'finishedAt', 'generatedSlotIdentityTranslation', 'bootObservationKind']); need(v.read.schema === 'forge.inspection08.minimum-audit-read.v1' && v.read.generatedSlotIdentityTranslation === v.generatedOnly && v.read.bootObservationKind === (v.generatedOnly ? 'GENERATED_FIXED_BOOT_MODEL' : 'ACTUAL_SINGLE_CIM_PROPERTY'), 'AUDIT_HELD_READ'); validateMarker(v.read.creationMarker, 'read-started.json');
  const r = v.read.result; exact(r, ['schema', 'preparationOnly', 'generatedOnly', 'adopted', 'liveDispatchAuthorized', 'originalStatus', 'originalTimeliness', 'originalTimelyClosureCertified', 'historicalAbsenceAtOriginalExpiry', 'originalJobLaunched', 'originalJobZeroVerified', 'nextReservationAuthorized', 'certified', 'status', 'currentCessationModelSupported', 'recordHashes', 'originalHelperCloseFacts', 'bootObservedAt']);
  need(r.schema === 'forge.inspection08.minimum-closure-model-result.v1' && r.status === (v.generatedOnly ? 'GENERATED_PREDICATE_VERIFIED' : 'SUPPLIED_FACTS_VALID_NOT_ADOPTED') && r.currentCessationModelSupported === true && r.originalJobLaunched === false && r.originalJobZeroVerified === null && r.originalTimelyClosureCertified === false && r.originalStatus === 'HOLD' && r.originalTimeliness === 'LATE', 'AUDIT_HELD_PREDICATE');
  need(r.generatedOnly === v.generatedOnly && r.preparationOnly === true && r.adopted === false && r.liveDispatchAuthorized === false && r.nextReservationAuthorized === false && r.certified === false && r.historicalAbsenceAtOriginalExpiry === 'UNOBSERVED' && r.bootObservedAt === v.pre.observedAt, 'AUDIT_HELD_HISTORICAL_LIMITS');
  need(r.recordHashes.length === 4, 'AUDIT_HELD_HASH_COUNT'); r.recordHashes.forEach((x, i) => {exact(x, ['name', 'sha256', 'preexistingCommitment']); need(x.name === MAP.controls[i].name && x.preexistingCommitment === (i === 0), 'AUDIT_HELD_HASH_NAME'); hash(x.sha256);});
  if (!v.generatedOnly) need(r.recordHashes[0].sha256 === C.noJob.operatorPacketRawSha256, 'AUDIT_HELD_PACKET_HASH');
  need(Array.isArray(r.originalHelperCloseFacts) && r.originalHelperCloseFacts.length <= 64, 'AUDIT_HELD_OLD_CLOSES'); for (const x of r.originalHelperCloseFacts) { exact(x, ['pid', 'actualClose', 'code', 'killRequested']); need(x.pid === null || Number.isSafeInteger(x.pid) && x.pid > 0, 'AUDIT_HELD_OLD_PID'); need(x.actualClose === null || typeof x.actualClose === 'boolean', 'AUDIT_HELD_OLD_FACT'); need(x.code === null || Number.isInteger(x.code), 'AUDIT_HELD_OLD_FACT'); need(x.killRequested === null || typeof x.killRequested === 'boolean', 'AUDIT_HELD_OLD_FACT'); }
  exact(v.read.identities, ['base', 'output', ...MAP.controls.map(x => x.name), 'pending']); for (const x of Object.values(v.read.identities)) { exact(x, ['deviceId', 'inodeId', 'bytes', 'links', 'mtimeNs', 'ctimeNs']); for (const k of ['deviceId', 'inodeId', 'mtimeNs', 'ctimeNs']) assert.match(x[k], /^\d+$/); need(Number.isSafeInteger(x.bytes) && x.bytes >= 0 && Number.isSafeInteger(x.links) && x.links > 0, 'AUDIT_HELD_IDENTITY'); }
  for (const x of MAP.controls) need(v.read.identities[x.name].bytes > 0 && v.read.identities[x.name].bytes <= x.maximumBytes && v.read.identities[x.name].links === 1, 'AUDIT_HELD_CONTROL_SIZE');
  need(v.read.identities.pending.bytes === 0 && v.read.identities.pending.links === 1, 'AUDIT_HELD_SLOT'); if (!v.generatedOnly) need(v.read.identities.pending.deviceId === C.slot.deviceId && v.read.identities.pending.inodeId === C.slot.inodeId, 'AUDIT_HELD_ORIGINAL_SLOT');
  exact(v.verified, ['schema', 'identitiesStable', 'creationMarker', 'verifiedAt']); need(v.verified.schema === 'forge.inspection08.minimum-audit-verify.v1' && v.verified.identitiesStable === true, 'AUDIT_HELD_VERIFY'); validateMarker(v.verified.creationMarker, 'verify-started.json');
  const phases = ['ADMIT', 'ALLOCATE', 'PRE', 'READ', 'POST', 'VERIFY']; need(v.helpers.length === phases.length, 'AUDIT_HELD_HELPERS'); let total = 0, last = utc(v.startedAt);
  v.helpers.forEach((h, i) => { validateParentHelper(h, phases[i], v.window.workEndsAt, last); last = utc(h.finishedAt); total += h.stdoutBytes; });
  const contained = (stamp, phase) => {const h = v.helpers.find(x => x.phase === phase), t = utc(stamp); need(utc(h.startedAt) <= t && t <= utc(h.finishedAt), 'AUDIT_PHASE_TIMESTAMP');};
  contained(v.creationParent.observedAt, 'ADMIT'); for (const phase of ['PRE', 'POST']) {const x = phase === 'PRE' ? v.pre : v.post; contained(x.observedAt, phase); for (const row of x.rows) {contained(row.observedAt, phase); need(utc(row.observedAt) <= utc(x.observedAt), 'AUDIT_OS_TIMESTAMP_ORDER');}}
  contained(v.read.finishedAt, 'READ'); contained(v.verified.verifiedAt, 'VERIFY');
  need(total === v.aggregateSanitizedChildStdoutBytes && total <= AUDIT_LIMITS.stdoutBytes && last <= utc(v.observationsFinishedAt) && utc(v.observationsFinishedAt) < utc(v.window.workEndsAt), 'AUDIT_HELD_AGGREGATE'); return v;
}

function validateParentHelper(h, phase, end, previousEnd) {
  exact(h, ['kind', 'phase', 'pid', 'startedAt', 'finishedAt', 'actualClose', 'code', 'signal', 'killRequested', 'stdoutBytes', 'stdoutSha256', 'stderrBytes', 'stdoutEnded', 'stderrEnded', 'stdoutEndedAt', 'stderrEndedAt', 'monotonicElapsedMs', 'headroomAvailableBytes', 'headroomObservedAt']); hash(h.stdoutSha256);
  need(h.phase === phase && h.kind === (['ADMIT', 'PRE', 'POST', 'PUBLISH'].includes(phase) ? 'POWERSHELL' : 'NODE'), 'AUDIT_HELPER_PHASE'); verifyAuditHelperReceipt(h, end, AUDIT_LIMITS.stdoutBytes);
  need(utc(h.startedAt) >= previousEnd && utc(h.stdoutEndedAt) >= utc(h.startedAt) && utc(h.stderrEndedAt) >= utc(h.startedAt) && utc(h.stdoutEndedAt) <= utc(h.finishedAt) && utc(h.stderrEndedAt) <= utc(h.finishedAt) && utc(h.headroomObservedAt) <= utc(h.startedAt) && utc(h.startedAt) - utc(h.headroomObservedAt) <= 30000, 'AUDIT_HELPER_CAUSALITY');
}
export function validateAuditParentReceipt(p, held, resultRawSha256, resultRawBytes) {
  validateAuditHeldResult(held); hash(resultRawSha256); need(Number.isSafeInteger(resultRawBytes) && resultRawBytes > 0 && resultRawBytes <= 65536, 'AUDIT_RESULT_RAW_LENGTH');
  exact(p, ['schema', 'operationId', 'status', 'startedAt', 'finishedAt', 'window', 'generatedOnly', 'helpers', 'publication', 'preflightSha256', 'allocationIdentity', 'ownedOutputs', 'final', 'heldResultSha256', 'aggregateSanitizedChildStdoutBytes', 'processAccounting', 'originalStatus', 'originalTimeliness', 'originalTimelyClosureCertified', 'standingGateCleared', 'authenticDispatchAuthorized', 'certified']);
  need(p.schema === 'forge.inspection08.minimum-audit-parent-close.v1' && p.status === 'COLLECTED_AND_PUBLISHED_PENDING_INDEPENDENT_REVIEW' && p.operationId === held.operationId && p.generatedOnly === held.generatedOnly && p.preflightSha256 === held.preflightSha256 && p.heldResultSha256 === resultRawSha256 && p.startedAt === held.startedAt, 'AUDIT_PARENT_CASE'); same(p.window, held.window);
  need(p.helpers.length === 8, 'AUDIT_PARENT_HELPERS'); same(p.helpers.slice(0, 6), held.helpers); const phases = ['ADMIT', 'ALLOCATE', 'PRE', 'READ', 'POST', 'VERIFY', 'PUBLISH', 'FINAL']; let end = utc(p.startedAt), total = 0;
  for (let i = 0; i < phases.length; i++) {const h = p.helpers[i]; validateParentHelper(h, phases[i], p.window.workEndsAt, end); end = utc(h.finishedAt); total += h.stdoutBytes;}
  need(utc(p.helpers[6].startedAt) >= utc(held.observationsFinishedAt), 'AUDIT_PUBLICATION_CAUSALITY');
  need(total === p.aggregateSanitizedChildStdoutBytes && total <= AUDIT_LIMITS.stdoutBytes && end <= utc(p.finishedAt) && utc(p.finishedAt) <= utc(p.window.cleanupEndsAt), 'AUDIT_PARENT_AGGREGATE_TIME');
  validateAuditPublication(p.publication); need(p.publication.sha256 === resultRawSha256 && p.publication.bytes === resultRawBytes && utc(p.publication.publishedAt) >= utc(p.helpers[6].startedAt) && utc(p.publication.publishedAt) <= utc(p.helpers[6].finishedAt), 'AUDIT_PARENT_PUBLICATION');
  exact(p.final, ['schema', 'sha256', 'bytes', 'identity', 'verifiedAt']); need(p.final.schema === 'forge.inspection08.minimum-audit-final-identity.v1' && p.final.sha256 === resultRawSha256 && p.final.bytes === resultRawBytes && utc(p.final.verifiedAt) >= utc(p.helpers[7].startedAt) && utc(p.final.verifiedAt) <= utc(p.helpers[7].finishedAt), 'AUDIT_PARENT_FINAL'); validateIdentity(p.final.identity); need(p.final.identity.links === 1 && p.final.identity.bytes === resultRawBytes, 'AUDIT_PARENT_FINAL_IDENTITY');
  same(p.allocationIdentity, held.allocation.identity); same(p.ownedOutputs, [held.allocation.creationMarker, held.read.creationMarker, held.verified.creationMarker]);
  exact(p.processAccounting, ['declaredMaximumSimultaneousProgramActors', 'actualTransitiveProcessCountMeasuredByCollector', 'launcherAndConsoleHostAdmission']); need(p.processAccounting.declaredMaximumSimultaneousProgramActors === 2 && p.processAccounting.actualTransitiveProcessCountMeasuredByCollector === false, 'AUDIT_DECLARED_PROCESS_BUDGET');
  if (p.generatedOnly) need(p.processAccounting.launcherAndConsoleHostAdmission === 'NOT_A_LIVE_AUTHORITY_PROOF', 'AUDIT_GENERATED_PROCESS_LIMIT'); else {const a = p.processAccounting.launcherAndConsoleHostAdmission; exact(a, ['sourceSha256', 'maximumOwnedProgramActors', 'maximumConsoleHosts', 'allLaunchersIncluded', 'closureMethodReviewed']); hash(a.sourceSha256); need(a.maximumOwnedProgramActors === 2 && a.maximumConsoleHosts === 0 && a.allLaunchersIncluded === true && a.closureMethodReviewed === true, 'AUDIT_ACTUAL_PROCESS_ADMISSION');}
  need(p.originalStatus === 'HOLD' && p.originalTimeliness === 'LATE' && p.originalTimelyClosureCertified === false && p.standingGateCleared === false && p.authenticDispatchAuthorized === false && p.certified === false, 'AUDIT_PARENT_HISTORICAL_LIMITS'); return p;
}

