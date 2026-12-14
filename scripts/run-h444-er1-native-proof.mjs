// Owner-authorized SYNTHETIC native harness. Never accepts authentic inputs,
// production credentials, a remote Docker endpoint, or an existing target.
import assert from 'node:assert/strict';
import {spawnSync, execFileSync} from 'node:child_process';
import {readFileSync, existsSync, lstatSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash, randomBytes, randomUUID, createHmac} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {NATIVE_IMAGE_PINS, NATIVE_DRAFTS, NATIVE_FIXTURE_CANDIDATE,
  compileSyntheticNativeFixture, nativePlanSha256} from './lib/h444-er1-native-fixture.mjs';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {compileSyntheticNativeDispositionFixture, DISPOSITION_SUCCESSOR} from './lib/h444-er1-native-successor-fixture.mjs';
import {NATIVE_MEDIA_IMAGE} from './lib/h444-er1-native-media.mjs';
import {runSyntheticNativeControls} from './lib/h444-er1-native-controls.mjs';
import {NATIVE_LUNA_FIXTURE,NATIVE_LUNA_PREFIX_VERSIONS,NATIVE_LUNA_STATE_SQL,
  compileNativeLunaFixture,validateNativeLunaState} from './lib/h444-er1-native-luna-fixture.mjs';
import {compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture,NATIVE_LUNA_PROFILE_SCHEMA,NATIVE_PROVIDER_SOURCE,NATIVE_PROVIDER_CURRENT_SOURCE,NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE,NATIVE_PROVIDER_CURRENT_TIMING_SOURCE,NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE} from './lib/h444-er1-native-luna-profile.mjs';
import {compileNativeRecoveryDefaultsFixture,validateNativeRecoveryDefaultsReceipt} from './lib/h444-er1-native-defaults-fixture.mjs';
import {nativeAuthMigrationScript,NATIVE_AUTH_BOOTSTRAP_STATE_SQL,validateNativeAuthBootstrapState} from './lib/h444-er1-native-auth-bootstrap.mjs';
import {NATIVE_INACTIVE_ROUTE_SOURCE,compileNativeInactiveRouteFixture,validateNativeInactiveRouteReceipt} from './lib/h444-er1-native-inactive-route-fixture.mjs';
import {requireH444HostHeadroom} from './lib/h444-er1-host-headroom.mjs';
import {publishNativeEvidenceJson} from './lib/h444-er1-native-evidence-publication.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const endpoint = 'npipe:////./pipe/dockerDesktopLinuxEngine';
export const NATIVE_CLI_ARCHIVE_SHA256 = '620a5f6ea7b60f9b4fe112a5d72464ea0e53d04022035641674a2e6d121e0eb5';
const hash = b => createHash('sha256').update(b).digest('hex');
const quote = s => `'${String(s).replaceAll("'", "''")}'`;
let nativeCliDirectory = null;
const childEnv = () => {
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'TEMP', 'TMP',
    'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ProgramFiles'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  env.PATH = [dirname(process.execPath), ...(nativeCliDirectory ? [nativeCliDirectory] : []), env.PATH ?? ''].join(';');
  return env;
};
const json = s => JSON.parse(s.toString().trim());
const secrets = [];
let executionDeadline = null;
export function boundedNativeTimeout(requested, now, deadline) {
  assert.ok(Number.isFinite(requested) && requested > 0 && Number.isFinite(now) && Number.isFinite(deadline));
  const remaining = deadline - now;
  assert.ok(remaining > 0, 'native_absolute_deadline_expired');
  return Math.max(1, Math.floor(Math.min(requested, remaining)));
}
export function assertNativeEvidenceRetentionWindow(now,start,cutoff,expiry){
  assert.ok([now,start,cutoff,expiry].every(Number.isFinite),'finite_native_evidence_window');
  assert.ok(cutoff>start&&cutoff-start<=25*60000&&expiry-start<=30*60000&&expiry-cutoff>=5*60000,'original_native_evidence_window_required');
  assert.ok(now>=start&&now<expiry,'native_evidence_retention_deadline');
}
export function nativeMigrationStages(files){
  assert.ok(Array.isArray(files)&&files.length===55,'complete55_migration_inventory_required');
  const versions=files.map(file=>{assert.match(file.name,/^\d{14}_[a-zA-Z0-9_]+[.]sql$/);return file.name.slice(0,14);});
  assert.deepEqual(versions,[...new Set(versions)].sort(),'ordered_unique_B1_versions');
  assert.equal(versions.at(-1),'20261211234322');
  const prefix=files.filter(file=>file.name.slice(0,14)<=NATIVE_LUNA_FIXTURE.prefixHead);
  assert.deepEqual(prefix.map(file=>file.name.slice(0,14)),NATIVE_LUNA_PREFIX_VERSIONS);
  return{prefix,complete:files};
}
export function assertNativeResourceTransition(activeKinds,nextKind){
  const memory={db:3328,auth:256,storage:512,runner:1024,media:768};
  const cpu={db:2,auth:0.25,storage:0.25,runner:0.25,media:0.5};
  assert.ok(Array.isArray(activeKinds)&&Object.hasOwn(memory,nextKind),'closed_resource_transition');
  assert.deepEqual(activeKinds,[...new Set(activeKinds)],'one_active_resource_per_kind');
  assert.ok(activeKinds.every(kind=>Object.hasOwn(memory,kind))&&!activeKinds.includes(nextKind));
  if(nextKind==='db')assert.equal(activeKinds.length,0,'database_first');
  else assert.ok(activeKinds.includes('db'),'owned_database_required');
  if(nextKind==='auth')assert.deepEqual(activeKinds,['db'],'auth_bootstrap_must_be_sequential');
  else assert.ok(!activeKinds.includes('auth'),'auth_migrator_must_be_removed');
  if(nextKind==='runner')assert.ok(activeKinds.includes('storage'),'storage_before_runner');
  if(nextKind==='media')assert.ok(activeKinds.includes('storage')&&activeKinds.includes('runner'),'application_workers_before_media');
  const kinds=[...activeKinds,nextKind];
  assert.ok(kinds.reduce((sum,kind)=>sum+memory[kind],0)<=5632,'aggregate_native_memory');
  assert.ok(kinds.reduce((sum,kind)=>sum+cpu[kind],0)<=3,'aggregate_native_CPU');
}
const clean = s => {
  const value=secrets.reduce((v,secret)=>v.replaceAll(secret,'[target-secret]'),String(s))
    .replace(/postgres(?:ql)?:\/\/\S+/gi,'[target-connection]');
  if(value.length<=1600)return value;
  const errors=value.split(/\r?\n/).filter(line=>/^\s*(?:ERROR|FATAL|failed to|error:)/i.test(line)).slice(-4).join('\n').slice(0,800);
  return errors?value.slice(0,160)+'\n[priority error lines]\n'+errors+'\n[bounded statement tail]\n'+value.slice(-500)
    :value.slice(0,256)+'\n[bounded diagnostic: middle omitted]\n'+value.slice(-1250);
};
function run(exe, args, {input, timeout = 60000, maxBuffer = 64 * 1024 * 1024} = {}) {
  if (executionDeadline !== null) timeout = boundedNativeTimeout(timeout, Date.now(), executionDeadline);
  const r = spawnSync(exe, args, {input, timeout, maxBuffer, windowsHide: true,
    env: childEnv(), encoding: input instanceof Buffer ? null : 'utf8'});
  if (r.status !== 0) throw new Error(clean(`${exe === 'docker' ? 'docker' : 'process'} failed: ${r.error?.code ?? r.status}; ${r.stderr ?? ''}; ${r.stdout ?? ''}`));
  return r.stdout;
}
const docker = (args, options) => run('docker', ['--host=' + endpoint, ...args], options);
const git = (...args) => execFileSync('git', ['-C', root, ...args], {
  env: {...childEnv(), GIT_OPTIONAL_LOCKS: '0'}, maxBuffer: 64 * 1024 * 1024,
  timeout: executionDeadline === null ? 20000 : boundedNativeTimeout(20000, Date.now(), executionDeadline), windowsHide: true});
function createOnly(path, value, beforePublish=()=>{}) {
  publishNativeEvidenceJson(dirname(path),path,value,{beforePublish});
}
function insidePrivate(path) {
  const base = resolve(root, '.git/forge-private-evidence/h444-er1-native-proof-2205f33d-20261213');
  assert.equal(resolve(path), base, 'exact_private_native_evidence_directory');
  assert.ok(lstatSync(base).isDirectory() && !lstatSync(base).isSymbolicLink());
  assert.equal(String(run(join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-File', join(root, 'scripts/lib/storage-h444-windows.ps1'), '-Action', 'Verify', '-Directory', base], {timeout: 15000})).trim(), 'VERIFIED');
  return base;
}
function privateJson(path, base) {
  assert.equal(dirname(resolve(path)), base, 'review_must_be_in_exact_private_custody');
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= 1024 * 1024, 'bounded_regular_review_file');
  const bytes = readFileSync(path); return {bytes, value: json(bytes)};
}
export function nativeProgramClosure() {
  return Object.fromEntries(['scripts/run-h444-er1-native-proof.mjs', 'scripts/lib/h444-er1-native-fixture.mjs',
    'scripts/lib/h444-er1-native-cases.mjs', 'scripts/lib/h444-er1-native-successor-fixture.mjs',
    DISPOSITION_SUCCESSOR.path, NATIVE_PROVIDER_SOURCE.path, NATIVE_PROVIDER_CURRENT_SOURCE.path, NATIVE_PROVIDER_CURRENT_BEFORE_SOURCE.path, NATIVE_PROVIDER_CURRENT_TIMING_SOURCE.path, NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path, 'scripts/lib/forge-node-runtime.ps1',
    'scripts/new-forge-database-workdir.ps1', 'scripts/verify-canonical-database-artifacts.ps1',
    'scripts/verify-historical-migration-manifest.ps1', 'scripts/verify-supabase-lineage.ps1',
    'scripts/invoke-frozen-git-evidence.ps1', 'scripts/lib/forge-frozen-evidence.mjs',
    'scripts/lib/forge-historical-manifest-result.ps1',
    'scripts/lib/forge-supabase-cli.ps1', 'scripts/lib/forge-storage-full-tail.mjs',
    'scripts/lib/storage-admission-successor.mjs', 'scripts/lib/storage-quench-successor.mjs',
    'scripts/lib/storage-quench-intervention.mjs', 'scripts/lib/storage-repository-snapshot.mjs',
    'scripts/lib/h444-er1-native-controls.mjs','scripts/lib/h444-er1-native-execution.mjs',
    'scripts/lib/h444-er1-native-phase-negatives.mjs','scripts/lib/h444-er1-native-media.mjs',
    'scripts/lib/h444-er1-native-media-adapter.mjs','scripts/lib/h444-er1-native-sql-transport.mjs',
    'scripts/lib/h444-er1-native-evidence-publication.mjs',
    'scripts/lib/h444-er1-native-probe-diagnostic.mjs',
    'scripts/lib/forge-git-runtime.ps1','scripts/verify-database-documentation-contract.ps1',
    'scripts/verify-frozen-git-evidence.mjs','scripts/lib/storage-h444-windows.ps1',
    'scripts/lib/h444-er1-native-luna-fixture.mjs','scripts/lib/h444-er1-native-luna-profile.mjs',
    'scripts/lib/h444-er1-native-defaults-fixture.mjs','scripts/lib/h444-er1-native-auth-bootstrap.mjs',
    'scripts/lib/h444-er1-native-inactive-route-fixture.mjs','scripts/lib/h444-er1-host-headroom.mjs',NATIVE_INACTIVE_ROUTE_SOURCE.path,NATIVE_LUNA_FIXTURE.path]
    .map(path => [path, hash(readFileSync(join(root, path)))]));
}
function jwt(secret, role, sub) {
  const payload = [{alg: 'HS256', typ: 'JWT'}, {role, ...(sub ? {sub} : {}), iss: 'supabase',
    iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 1500}]
    .map(o => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.');
  return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url');
}

export const POSTGRES_BOOTSTRAP = `set -eu
umask 077
test "$(id -u)" = 100
while [ ! -f /tmp/forge-native-isolation-approved ]; do sleep 0.1; done
test -z "$(ls -A /var/lib/postgresql/data)"
initdb -D /var/lib/postgresql/data --username=supabase_admin --auth-local=trust --auth-host=scram-sha-256 > /tmp/initdb.out 2>&1
printf "\\ninclude = '/etc/postgresql-custom/supautils.conf'\\n" >> /var/lib/postgresql/data/postgresql.conf
pg_ctl -D /var/lib/postgresql/data -o "-c listen_addresses=127.0.0.1 -c unix_socket_directories=/var/run/postgresql -c shared_preload_libraries=pg_stat_statements,pg_cron,pg_net,pg_tle -c session_preload_libraries=supautils -c cron.database_name=postgres -c cron.launch_active_jobs=off -c logging_collector=off -c log_statement=none -c log_min_messages=panic -c log_min_error_statement=panic -c ssl=off -c max_connections=50 -c shared_buffers=128MB" -l /tmp/postgres.out -w start
POSTGRES_DB=postgres POSTGRES_HOST=/var/run/postgresql POSTGRES_PASSWORD='' /docker-entrypoint-initdb.d/migrate.sh > /tmp/platform-bootstrap.out 2>&1
touch /tmp/native-provider-ready
exec sleep 1800
`;

export function nativeContainerArguments({name, operationId, kind, anchorId}) {
  assert.match(name, /^forge-h444-er1-2205f33d-native-[a-f0-9]{8}-(db|storage|runner|media|auth)$/);
  assert.match(operationId, /^[a-f0-9-]{36}$/);
  assert.ok(['db', 'storage', 'runner','media','auth'].includes(kind));
  if (kind !== 'db') assert.match(anchorId, /^[a-f0-9]{64}$/);
  const db = kind === 'db';
  const args = ['create', '--name', name, '--label', 'forge.h444.er1.operation=' + operationId,
    '--label', 'forge.h444.er1.candidate=' + NATIVE_FIXTURE_CANDIDATE,
    '--pull=never', '--network', db ? 'none' : 'container:' + anchorId,
    '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges:true',
    '--log-driver=none', '--restart=no', '--pids-limit=256', '--ulimit', 'core=0',
    '--memory', db ? '3328m' : kind === 'storage' ? '512m' : kind==='media'?'768m':kind==='auth'?'256m':'1024m',
    '--memory-swap', db ? '3328m' : kind === 'storage' ? '512m' : kind==='media'?'768m':kind==='auth'?'256m':'1024m',
    '--cpus', db ? '2' : kind==='media'?'0.5':'0.25', '--user', db ? '100:101' : '1000:1000',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=67108864,uid=' + (db ? '100,gid=101' : '1000,gid=1000') + ',mode=0700'];
  if (db) args.push('--tmpfs', '/var/lib/postgresql/data:rw,noexec,nosuid,size=1610612736,uid=100,gid=101,mode=0700',
    '--tmpfs', '/var/run/postgresql:rw,noexec,nosuid,size=4194304,uid=100,gid=101,mode=0700');
  if (kind === 'storage') args.push('--tmpfs', '/data:rw,noexec,nosuid,size=67108864,uid=1000,gid=1000,mode=0700');
  if (kind === 'runner') args.push('--tmpfs', '/native-tools:rw,exec,nosuid,nodev,size=100663296,uid=1000,gid=1000,mode=0700');
  const image = db ? NATIVE_IMAGE_PINS.postgres : kind==='media'?NATIVE_MEDIA_IMAGE:kind==='auth'?NATIVE_IMAGE_PINS.auth:NATIVE_IMAGE_PINS.storage;
  const shell = db ? POSTGRES_BOOTSTRAP : kind === 'storage'
    ? 'set -eu; while [ ! -s /tmp/forge-native-start ]; do sleep 0.1; done; exec sh /tmp/forge-native-start'
    : 'exec sleep 1800';
  return [...args, '--entrypoint', 'sh', image, '-c', shell];
}

export function assertNativeOwnership(info, operationId, expectedImage, expectedId, expectedName) {
  assert.equal(info.Id, expectedId, 'exact_owned_container_id');
  assert.equal(info.Name, '/' + expectedName, 'exact_owned_container_name');
  assert.equal(info.Config.Labels['forge.h444.er1.operation'], operationId, 'resource_operation');
  assert.equal(info.Config.Labels['forge.h444.er1.candidate'], NATIVE_FIXTURE_CANDIDATE);
  assert.equal(info.Image, expectedImage, 'resource_image');
}
export function assertNativeRuntimeSafety(info, kind) {
  assert.equal(info.HostConfig.Privileged, false);
  assert.equal(info.HostConfig.ReadonlyRootfs, true);
  assert.equal(info.HostConfig.LogConfig.Type, 'none');
  assert.deepEqual(info.HostConfig.PortBindings ?? {}, {});
  assert.ok(info.Mounts.every(m => m.Type === 'tmpfs'), 'tmpfs_only');
  assert.deepEqual(info.HostConfig.Binds ?? [], [], 'no_host_bind');
  assert.ok(Object.keys(info.HostConfig.Tmpfs ?? {}).length >= 1, 'reviewed_tmpfs_required');
  assert.ok(info.HostConfig.CapDrop.includes('ALL'));
  assert.ok(info.HostConfig.SecurityOpt.some(s => ['no-new-privileges', 'no-new-privileges=true', 'no-new-privileges:true'].includes(s)));
  assert.equal(info.HostConfig.RestartPolicy.Name, 'no');
  const memory = (kind === 'db' ? 3328 : kind === 'storage' ? 512 : kind==='media'?768:kind==='auth'?256:1024) * 1024 ** 2;
  assert.equal(info.Config.User, kind === 'db' ? '100:101' : '1000:1000');
  assert.equal(info.HostConfig.Memory, memory); assert.equal(info.HostConfig.MemorySwap, memory);
  assert.equal(info.HostConfig.NanoCpus, kind === 'db' ? 2000000000 : kind==='media'?500000000:250000000);
  assert.equal(info.HostConfig.PidsLimit, 256);
  assert.ok(info.HostConfig.Ulimits.some(v => v.Name === 'core' && v.Soft === 0 && v.Hard === 0));
  const tmpfs = Object.fromEntries(nativeContainerArguments({name: 'forge-h444-er1-2205f33d-native-00000000-' + kind,
    operationId: '00000000-0000-4000-8000-000000000000', kind, anchorId: '0'.repeat(64)})
    .flatMap((v, i, a) => v === '--tmpfs' ? [a[i + 1]] : [])
    .map(v => [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]));
  assert.deepEqual(info.HostConfig.Tmpfs, tmpfs, 'exact_reviewed_tmpfs');
}

export async function executeNativeProof({evidenceDirectory, reviewPath, stopAfter = 'schema'}) {
  assert.ok(['schema', 'controls','lost-response'].includes(stopAfter), 'closed_native_phase');
  const initialHostHeadroom=requireH444HostHeadroom();
  const evidence = insidePrivate(evidenceDirectory);
  const cliArchive = readFileSync(join(evidence, 'tools/supabase_linux_amd64.tar.gz'));
  assert.equal(hash(cliArchive), NATIVE_CLI_ARCHIVE_SHA256, 'official_cli_archive_pin');
  const {bytes: reviewBytes, value: review} = privateJson(reviewPath, evidence);
  assert.equal(review.schema, 'forge.h444-er1-native-harness-review.v1');
  assert.equal(review.candidate, NATIVE_FIXTURE_CANDIDATE);
  assert.equal(review.harnessSha256, hash(readFileSync(fileURLToPath(import.meta.url))), 'reviewed_harness_changed');
  assert.deepEqual(review.programClosure, nativeProgramClosure(), 'reviewed_program_closure_changed');
  assert.equal(review.phase, stopAfter, 'reviewed_native_phase');
  assert.ok(review.probeDiagnosticsOnly===undefined||typeof review.probeDiagnosticsOnly==='boolean','reviewed_probe_diagnostic_boolean');
  if(review.probeDiagnosticsOnly===true)assert.equal(stopAfter,'controls','diagnostic_only_controls_scope');
  assert.equal(review.ownerAuthorizationReference, 'owner-20261213-h444-er1-native-proof-stage');
  assert.equal(review.operator, 'root-native-operator');
  assert.equal(review.reviewer, 'independent-native-reviewer');
  assert.equal(review.verdict, 'APPROVED_SYNTHETIC_ONLY');
  assert.equal(process.version, 'v20.20.0', 'exact_node_runtime');
  console.log(JSON.stringify({stage: 'PREFLIGHT_SOURCE_AND_RUNTIME', resourcesCreated: false, authenticInput: false,hostHeadroom:initialHostHeadroom}));
  git('merge-base', '--is-ancestor', NATIVE_FIXTURE_CANDIDATE, 'HEAD');
  const cliResolver = ". '" + join(root, 'scripts/lib/forge-supabase-cli.ps1').replaceAll("'", "''") + "'; Resolve-ForgeSupabaseExecutable -RepositoryRoot '" + root.replaceAll("'", "''") + "' -ExpectedVersion '2.84.2'";
  const windowsCli = String(run('pwsh', ['-NoProfile', '-Command', cliResolver], {timeout: 30000})).trim();
  assert.ok(lstatSync(windowsCli).isFile(), 'verified_windows_cli_executable');
  assert.equal(String(run(windowsCli, ['--version'])).trim(), '2.84.2');
  nativeCliDirectory = dirname(windowsCli);
  const pinned = readPinned(root);
  const expectedVersions = ['20261021020814', ...pinned.repositoryMigrations.filter(m => m.version >= '20261022000000').map(m => m.version)];
  assert.equal(expectedVersions.length, 55);
  assert.equal(expectedVersions.at(-1), '20261211234322');
  const frozenRaw = run(process.execPath, [join(root, 'scripts/verify-frozen-git-evidence.mjs'), '--scope', 'all', '--require-exact-worktree-bytes']);
  assert.equal(json(frozenRaw).ok, true);
  console.log(JSON.stringify({stage: 'PREFLIGHT_FROZEN_EVIDENCE_VERIFIED', resourcesCreated: false}));
  const info = json(docker(['info', '--format', '{{json .}}']));
  assert.equal(info.OSType, 'linux'); assert.ok(info.MemTotal >= 8 * 1024 ** 3);
  for (const [kind, pin] of Object.entries(NATIVE_IMAGE_PINS)) {
    const im = json(docker(['image', 'inspect', pin]))[0];
    assert.equal(im.Id, pin, kind); assert.equal(im.Os, 'linux'); assert.equal(im.Architecture, 'amd64');
    assert.deepEqual(Object.keys(im.Config.Volumes ?? {}), [], 'pinned_images_must_not_declare_durable_volumes');
  }
  if(stopAfter!=='schema'){
    const mediaImage=json(docker(['image','inspect',NATIVE_MEDIA_IMAGE]))[0];
    assert.equal(mediaImage.Id,NATIVE_MEDIA_IMAGE);assert.equal(mediaImage.Os,'linux');assert.equal(mediaImage.Architecture,'amd64');
    assert.deepEqual(Object.keys(mediaImage.Config.Volumes??{}),[]);
  }
  // Independent infrastructure observation, not another database or application.
  assert.ok(review.measuredAvailableKiB >= (5632 + 2048) * 1024, 'measured_headroom');
  const measuredAge = Date.now() - Date.parse(review.headroomObservedAt);
  assert.ok(Number.isFinite(measuredAge) && measuredAge >= 0 && measuredAge < 10 * 60 * 1000, 'fresh_headroom');
  const operationId = randomUUID(), attemptId = randomUUID(), token = operationId.replaceAll('-', '').slice(0, 8);
  const prefix = 'forge-h444-er1-2205f33d-native-' + token;
  // Complete migration-only assembly before the resource/window boundary. A
  // missing local tool cannot leave an unnecessarily allocated native target.
  const workdir = join(tmpdir(), 'forge-baseline-v1-cert-h444-er1-' + token);
  assert.ok(!existsSync(workdir), 'fresh_migration_workdir');
  console.log(JSON.stringify({stage: 'PREFLIGHT_GOVERNED_B1_ASSEMBLY', resourcesCreated: false}));
  const assembled = json(run('pwsh', ['-NoProfile', '-File', join(root, 'scripts/new-forge-database-workdir.ps1'),
    // Independent profile: historical42.928s + canonical42.479s, each checked
    // twice by the governed assembler (~171s minimum). This300s PRE-RESOURCE
    // bound preserves every check and includes copy/lineage/CLI overhead. The
    // owner-authorized30m native window begins only AFTER assembly succeeds.
    '-OutputPath', workdir, '-ProjectId', prefix, '-ApiPort', '5431', '-Lineage', 'baseline'], {timeout: 300000}));
  assert.equal(assembled.migrationCount, 55); assert.equal(assembled.cliVersion, '2.84.2');
  console.log(JSON.stringify({stage: 'PREFLIGHT_GOVERNED_B1_ASSEMBLED', resourcesCreated: false, versions: 55}));
  const precreationHostHeadroom=requireH444HostHeadroom();
  const start = new Date(), expires = new Date(start.getTime() + 30 * 60 * 1000);
  const dispatch = new Date(start.getTime() + 25 * 60 * 1000);
  executionDeadline = expires.getTime();
  const attemptPath = join(evidence, 'attempt-' + attemptId + '.json');
  const attempt = {schema: 'forge.h444-er1-native-attempt.v1', operationId, attemptId,
    candidate: NATIVE_FIXTURE_CANDIDATE, evidenceKind: 'SYNTHETIC_ONLY', reviewSha256: hash(reviewBytes),
    notBefore: start.toISOString(), dispatchBefore: dispatch.toISOString(), expiresAt: expires.toISOString(),
    cleanupDeadline: expires.toISOString(), maximumAttempts: 1, automaticRetries: 0,
    allowedNames: [prefix + '-db',prefix+'-auth', prefix + '-storage', prefix + '-runner',...(stopAfter==='schema'?[]:[prefix+'-media'])],
    initialHostHeadroom,precreationHostHeadroom,
    authenticHandling: false, authenticRestoration: false, hostedChanges: false, spending: false, deployment: false};
  createOnly(attemptPath, attempt); // durable and create-only BEFORE first creation.
  const localConfig=readFileSync(join(workdir,'supabase/config.toml'));
  const databaseConfig=/^\[db\]\s*\r?\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(localConfig.toString())?.[1];
  assert.ok(databaseConfig&&/^port\s*=\s*5432\s*$/m.test(databaseConfig),'declared_native_DB_port_must_match_actual');
  createOnly(join(evidence,'configuration-provenance-'+attemptId+'.json'),{
    schema:'forge.h444-er1-native-config-provenance.v1',operationId,attemptId,
    canonicalConfigSha256:hash(git('show','HEAD:database/canonical-baseline-v1/supabase/config.toml')),
    assembledConfigSha256:hash(localConfig),projectId:prefix,apiPort:5431,databasePort:5432,shadowPort:5430,
    rationale:'Exact2.84.2 local connection classification must match actual task-owned loopback PostgreSQL port; no remote TLS fallback or environment override.'});
  const created = [], observations = [], checks = [], removed = new Set();
  let failure = null, cleanup = true;
  const emit = stage => console.log(JSON.stringify({operationId, stage, evidenceKind: 'SYNTHETIC_ONLY'}));
  const inspect = id => json(docker(['inspect', id]))[0];
  const imageFor=kind=>kind==='db'?NATIVE_IMAGE_PINS.postgres:kind==='media'?NATIVE_MEDIA_IMAGE:kind==='auth'?NATIVE_IMAGE_PINS.auth:NATIVE_IMAGE_PINS.storage;
  const guard = () => assert.ok(Date.now() < dispatch.getTime(), 'native_dispatch_cutoff');
  function create(kind, anchorId) {
    guard();
    const hostHeadroom=requireH444HostHeadroom();
    assert.ok(!created.some(item=>item.kind===kind),'resource_kind_may_not_be_recreated');
    assertNativeResourceTransition(created.filter(item=>!removed.has(item.id)).map(item=>item.kind),kind);
    const args = nativeContainerArguments({name: prefix + '-' + kind, operationId, kind, anchorId});
    let id;
    try { id = String(docker(args)).trim(); }
    catch (e) {
      // A timed-out create is not a rollback. Reconcile only this exact fresh
      // operation/name, never repeat creation or adopt a preexisting resource.
      try {
        const pending = inspect(prefix + '-' + kind);
        assertNativeOwnership(pending, operationId, imageFor(kind),
          pending.Id, prefix + '-' + kind);
        created.push({id: pending.Id, kind, name: prefix + '-' + kind});
      } catch { cleanup = false; observations.push({creationOutcomeUnknown: prefix + '-' + kind}); }
      throw e;
    }
    assert.match(id, /^[a-f0-9]{64}$/); created.push({id, kind, name: prefix + '-' + kind});
    const observed = inspect(id);
    assertNativeOwnership(observed, operationId, imageFor(kind), id, prefix + '-' + kind);
    assertNativeRuntimeSafety(observed, kind);
    assert.equal(observed.HostConfig.NetworkMode, kind === 'db' ? 'none' : 'container:' + anchorId);
    observations.push({id, name: prefix + '-' + kind, image: observed.Image, kind,
      networkMode: observed.HostConfig.NetworkMode, readOnly: true, noPublishedPorts: true,
      noLogs: true, tmpfsOnly: true, memory: observed.HostConfig.Memory,
      cpu: observed.HostConfig.NanoCpus, pids: observed.HostConfig.PidsLimit,hostHeadroom});
    docker(['start', id]); return id;
  }
  let db, storage, runner;
  const sql = (text, user = 'postgres') => {
    guard();
    return String(docker(['exec', '-i', db, 'psql', '-XqAt', '--no-password', '-v', 'ON_ERROR_STOP=1', '-U', user, '-d', 'postgres'],
      {input: Buffer.from(text), timeout: 60000})).trim();
  };
  const wait = async (predicate, label) => {
    for (let i = 0; i < 60; i++) { guard(); if (predicate()) return; await new Promise(r => setTimeout(r, 500)); }
    throw Error(label + '_startup_bound');
  };
  const cleanupOwned = onlyId => {
    for (const item of [...created].reverse()) {
      if(onlyId&&item.id!==onlyId)continue;
      if (removed.has(item.id)) continue;
      try {
        // Failed safety checks must not prevent cleanup of an exactly owned
        // resource. Identity/ownership is sufficient; privileges may be wrong.
        const owned = json(docker(['inspect', item.id], {timeout: 4000}))[0];
        assertNativeOwnership(owned, operationId, imageFor(item.kind), item.id, item.name);
        docker(['rm', '--force', '--volumes', item.id], {timeout: 10000});
        assert.equal(String(docker(['ps', '-a', '--no-trunc', '--filter', 'id=' + item.id, '--format', '{{.ID}}'], {timeout: 4000})).trim(), '');
        removed.add(item.id);
      } catch (e) { cleanup = false; observations.push({cleanupHold: clean(e.message), id: item.id}); }
    }
  };
  const watchdog = setTimeout(() => { cleanupOwned(); process.exitCode = 1; }, 28 * 60 * 1000);
  try {
    emit('RESOURCE_CREATION'); db = create('db');
    const links = String(docker(['exec', db, 'sh', '-c', 'ls -1 /sys/class/net'])).trim().split('\n');
    const routes = String(docker(['exec', db, 'cat', '/proc/net/route'])).trim().split('\n').slice(1);
    assert.deepEqual(links, ['lo'], 'loopback_only_before_ddl');
    assert.equal(routes.length, 0, 'no_routes_before_ddl');
    createOnly(join(evidence, 'bootstrap-isolation-' + attemptId + '.json'),
      {schema: 'forge.h444-er1-bootstrap-isolation.v1', operationId, attemptId, db,
        sourceReviewSha256: hash(reviewBytes), observations, links, routes,
        beforeDdl: true, heldAtMarker: true, window: attempt});
    const isolationReviewPath = join(evidence, 'isolation-review-' + attemptId + '.json');
    emit('WAITING_INDEPENDENT_PRE_DDL_ISOLATION_REVIEW');
    while (!existsSync(isolationReviewPath)) { guard(); await new Promise(r => setTimeout(r, 500)); }
    const isolationReview = privateJson(isolationReviewPath, evidence).value;
    assert.equal(isolationReview.schema, 'forge.h444-er1-native-isolation-review.v1');
    assert.equal(isolationReview.reviewer, 'independent-native-reviewer');
    assert.equal(isolationReview.operationId, operationId); assert.equal(isolationReview.attemptId, attemptId);
    assert.equal(isolationReview.containerId, db); assert.equal(isolationReview.beforeDdl, true);
    assert.equal(isolationReview.verdict, 'APPROVED_SYNTHETIC_ONLY');
    assert.equal(isolationReview.sourceReviewSha256, hash(reviewBytes));
    docker(['exec', db, 'sh', '-c', ': > /tmp/forge-native-isolation-approved']);
    await wait(() => {
      const r = spawnSync('docker', ['--host=' + endpoint, 'exec', db, 'test', '-f', '/tmp/native-provider-ready'], {env: childEnv(), windowsHide: true, timeout: 2000});
      if (!inspect(db).State.Running) {
        const detail = docker(['cp', db + ':/tmp/platform-bootstrap.out', '-'], {maxBuffer: 2 * 1024 * 1024});
        throw Error('provider_bootstrap_stopped ' + clean(detail));
      }
      return r.status === 0;
    }, 'provider');
    emit('PROVIDER_READY');
    assert.equal(sql("select current_setting('cron.launch_active_jobs');", 'supabase_admin'), 'off', 'cron_disabled');
    const password = randomBytes(32).toString('hex'), secret = randomBytes(32).toString('hex');
    secrets.push(password, secret);
    sql(`alter role supabase_storage_admin password ${quote(password)}; alter role postgres password ${quote(password)};alter role supabase_auth_admin password ${quote(password)};`, 'supabase_admin');
    // The Postgres image supplies the initial Auth schema, not the supported
    // Auth2.188.1 tail. Run the pinned provider's migration-only command before
    // B1, with no Auth server and no competing Storage/runner/media resources.
    const auth=create('auth',db);
    const authVersion=String(docker(['exec',auth,'/usr/local/bin/auth','version'])).trim();
    assert.ok(authVersion.length<=256&&/\bv2[.]188[.]1\b/.test(authVersion),'actual_pinned_auth_version');
    docker(['exec','-i',auth,'sh','-s'],{input:Buffer.from(nativeAuthMigrationScript({password,secret}))});
    const authState=json(sql(NATIVE_AUTH_BOOTSTRAP_STATE_SQL));
    const authStatePath=join(evidence,'auth-bootstrap-'+attemptId+'.json');createOnly(authStatePath,authState);
    validateNativeAuthBootstrapState(authState);
    cleanupOwned(auth);assert.ok(removed.has(auth),'auth_migrator_removed_before_application_containers');
    observations.find(item=>item.id===auth).removedBeforeApplicationContainers=true;
    checks.push({name:'pinned_provider_Auth_migrations_before_B1',result:'OPERATOR_OBSERVED',
      version:authVersion,receiptSha256:hash(readFileSync(authStatePath)),migrationProcessExitCode:0,authApiStarted:false,migratorRemoved:true});
    emit('PINNED_AUTH_SCHEMA_READY_AND_MIGRATOR_REMOVED');
    storage = create('storage', db); runner = create('runner', db);
    const settings = {DATABASE_URL: 'postgresql://supabase_storage_admin:' + password + '@127.0.0.1:5432/postgres',
      AUTH_JWT_SECRET: secret, ANON_KEY: jwt(secret, 'anon'), SERVICE_KEY: jwt(secret, 'service_role'),
      STORAGE_BACKEND: 'file', FILE_STORAGE_BACKEND_PATH: '/data', TENANT_ID: 'h444-er1-synthetic',
      GLOBAL_S3_BUCKET: 'h444-er1-synthetic', REGION: 'local', STORAGE_S3_REGION: 'local',
      FILE_SIZE_LIMIT: '33554432', ENABLE_IMAGE_TRANSFORMATION: 'false', S3_PROTOCOL_ENABLED: 'false',
      DB_INSTALL_ROLES: 'false', LOG_LEVEL: 'fatal'};
    secrets.push(settings.ANON_KEY, settings.SERVICE_KEY);
    const startScript = 'set -eu\n' + Object.entries(settings).map(([k, v]) => 'export ' + k + '=' + quote(v)).join('\n') +
      '\ncd /app\nexec node dist/start/server.js > /tmp/storage-start.out 2>&1\n';
    docker(['exec', '-i', storage, 'sh', '-c', 'umask 077; cat > /tmp/forge-native-start.part; mv /tmp/forge-native-start.part /tmp/forge-native-start'], {input: Buffer.from(startScript)});
    const http = async (path, {method = 'GET', role = 'service_role', sub, body, headers = {}} = {}) => {
      guard();
      assert.ok(path.startsWith('/') && !path.startsWith('//'), 'local_http_path');
      const token = jwt(secret, role, sub);
      secrets.push(token);
      const request = {path, method, token, body: body ? Buffer.from(body).toString('base64') : null, headers};
      const client = `let s='';for await(const c of process.stdin)s+=c;const q=JSON.parse(s);const r=await fetch('http://127.0.0.1:5000'+q.path,{method:q.method,headers:{Authorization:'Bearer '+q.token,...q.headers},body:q.body?Buffer.from(q.body,'base64'):undefined,signal:AbortSignal.timeout(10000)});const b=Buffer.from(await r.arrayBuffer());console.log(JSON.stringify({status:r.status,headers:{etag:r.headers.get('etag'),contentType:r.headers.get('content-type')},body:b.toString('base64')}));`;
      // JSON/request tokens cross a private pipe, never argv, Config.Env or host files.
      // The argv contains only this static public program; all request data stays
      // on stdin. Preserve the former inner child's15s/1MiB bounds explicitly.
      return json(docker(['exec', '-i', runner, 'node', '--input-type=module', '-e', client],
        {input: Buffer.from(JSON.stringify(request)), timeout: 15000, maxBuffer: 1024 * 1024}));
    };
    await wait(() => {
      try { const r = docker(['exec', runner, 'node', '-e', "fetch('http://127.0.0.1:5000/status',{signal:AbortSignal.timeout(500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], {timeout: 2000}); return r !== undefined; } catch { return false; }
    }, 'storage');
    emit('STORAGE_READY');
    // The workdir is migration-only, created through the governed assembler.
    const baseline = 'database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql';
    const migrations = [{version: '20261021020814', path: baseline}, ...pinned.repositoryMigrations.filter(m => m.version >= '20261022000000')];
    // Install only the verified public CLI executable in task-owned executable
    // tmpfs. Ordinary CLI discovery owns all migration-history writes.
    emit('PINNED_PUBLIC_CLI_INSTALL');
    docker(['exec', '-i', runner, 'tar', '-xz', '-C', '/native-tools', 'supabase'], {input: cliArchive});
    assert.equal(String(docker(['exec', runner, '/native-tools/supabase', '--version'])).trim(), '2.84.2');
    emit('PINNED_PUBLIC_CLI_READY');
    const migrationFiles = migrations.map(migration => {
      const bytes = git('show', 'HEAD:' + migration.path);
      assert.equal(readFileSync(join(workdir, 'supabase/migrations', migration.path.split('/').at(-1))).toString().replaceAll('\r\n', '\n'), bytes.toString().replaceAll('\r\n', '\n'), 'assembled_migration_bytes');
      return {name: migration.path.split('/').at(-1), base64: bytes.toString('base64'), sha256: hash(bytes)};
    });
    const install = `const fs=require('node:fs'),crypto=require('node:crypto');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s);const d='/tmp/forge-native-db/supabase';fs.mkdirSync(d+'/migrations',{recursive:true});if(fs.existsSync(d+'/config.toml')){if(fs.readFileSync(d+'/config.toml','utf8')!==q.config)throw Error('config_drift');}else fs.writeFileSync(d+'/config.toml',q.config,{flag:'wx'});for(const f of q.files){if(!/^\\d{14}_[a-zA-Z0-9_]+[.]sql$/.test(f.name))throw Error('migration_name');const b=Buffer.from(f.base64,'base64');if(crypto.createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error('migration_hash');if(fs.existsSync(d+'/migrations/'+f.name)){if(!fs.readFileSync(d+'/migrations/'+f.name).equals(b))throw Error('migration_drift');}else fs.writeFileSync(d+'/migrations/'+f.name,b,{flag:'wx'});}});`;
    const installFiles=files=>docker(['exec','-i',runner,'node','-e',install],{input:Buffer.from(JSON.stringify({files,config:localConfig.toString('utf8')}))});
    const {prefix:prefixFiles}=nativeMigrationStages(migrationFiles);
    installFiles(prefixFiles);
    const migrate = `let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{const q=JSON.parse(s);const{spawnSync}=require('node:child_process');const r=spawnSync('/native-tools/supabase',['db','push','--db-url','postgresql://postgres@127.0.0.1:5432/postgres?sslmode=disable','--workdir','/tmp/forge-native-db','--yes','--agent=no'],{env:{PATH:process.env.PATH,HOME:'/tmp',PGPASSWORD:q.password,SUPABASE_DB_PASSWORD:q.password},encoding:'utf8',timeout:120000,maxBuffer:4194304});if(r.status!==0){process.stderr.write((r.stderr||r.stdout||'migration_failed').replaceAll(q.password,'[target-secret]'));process.exit(1);}process.stdout.write('NORMAL_CLI_MIGRATIONS_COMPLETE');});`;
    const applyNormalCli=()=>docker(['exec','-i',runner,'node','-e',migrate],{input:Buffer.from(JSON.stringify({password})),timeout:125000});
    applyNormalCli();
    assert.deepEqual(sql('select version from supabase_migrations.schema_migrations order by version;').split('\n'),NATIVE_LUNA_PREFIX_VERSIONS);
    checks.push({name:'normal_CLI_exact24_prefix',result:'OPERATOR_OBSERVED',head:NATIVE_LUNA_FIXTURE.prefixHead,
      historyVersionsSha256:NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256});
    const targetId=sql('select system_identifier::text from pg_catalog.pg_control_system();');
    const captureProfileState=stage=>{
      const state=json(sql(NATIVE_LUNA_STATE_SQL));
      const path=join(evidence,stage+'-luna-state-'+attemptId+'.json');createOnly(path,state);
      try{validateNativeLunaState(state,stage,{systemIdentifier:targetId,historyVersionsSha256:hash(expectedVersions.join('\n'))});}
      catch(error){throw Error(stage+'_luna_state_validation_failed: '+error.message);}
      return{state,sha256:hash(readFileSync(path))};
    };
    const prefixState=captureProfileState('prefix');
    createOnly(join(evidence,'prefix-review-request-'+attemptId+'.json'),{
      schema:'forge.h444-er1-native-luna-prefix-review-request.v1',operationId,attemptId,candidate:NATIVE_FIXTURE_CANDIDATE,
      containerId:db,systemIdentifier:targetId,sourceReviewSha256:hash(reviewBytes),
      prefixStateReceiptSha256:prefixState.sha256,fixture:NATIVE_LUNA_FIXTURE,observations,window:attempt});
    emit('WAITING_INDEPENDENT_LUNA_PREFIX_REVIEW');
    const prefixReviewPath=join(evidence,'prefix-review-'+attemptId+'.json');
    while(!existsSync(prefixReviewPath)){guard();await new Promise(r=>setTimeout(r,100));}
    const prefixReviewItem=privateJson(prefixReviewPath,evidence),prefixReview=prefixReviewItem.value;
    assert.equal(prefixReview.schema,'forge.h444-er1-native-luna-prefix-review.v1');
    assert.equal(prefixReview.reviewer,'independent-native-reviewer');assert.equal(prefixReview.verdict,'APPROVED_SYNTHETIC_ONLY');
    for(const [key,value]of Object.entries({operationId,attemptId,containerId:db,systemIdentifier:targetId,
      sourceReviewSha256:hash(reviewBytes),prefixStateReceiptSha256:prefixState.sha256,fixtureSha256:NATIVE_LUNA_FIXTURE.sha256}))assert.equal(prefixReview[key],value);
    checks.push({name:'native_prefix_independent_review',result:'REVIEWED_SYNTHETIC_ONLY',reviewSha256:hash(prefixReviewItem.bytes)});
    assert.deepEqual(review.programClosure,nativeProgramClosure(),'reviewed_program_drift_before_predecessor_fixture');
    const predecessorBinding={
      candidate:NATIVE_FIXTURE_CANDIDATE,ownerAuthorizationReference:review.ownerAuthorizationReference,operationId,
      target:{containerId:db,name:prefix+'-db',systemIdentifier:targetId,database:'postgres'},
      operator:'root-native-operator',reviewer:'independent-native-reviewer',sourceReviewSha256:hash(reviewBytes),
      prefixIndependentReviewSha256:hash(prefixReviewItem.bytes),prefixStateReceiptSha256:prefixState.sha256,
      window:{notBefore:start.toISOString(),dispatchBefore:dispatch.toISOString(),expiresAt:expires.toISOString()}};
    const inactiveRouteBinding={...predecessorBinding,prefixFinancialFingerprintSha256:prefixState.state.financialFingerprintSha256};
    const inactiveRouteInvocation=compileNativeInactiveRouteFixture(git('show',NATIVE_FIXTURE_CANDIDATE+':'+NATIVE_INACTIVE_ROUTE_SOURCE.path),inactiveRouteBinding);
    const inactiveRouteReceipt=json(sql(inactiveRouteInvocation.sql));
    const inactiveRoutePath=join(evidence,'inactive-route-'+attemptId+'.json');createOnly(inactiveRoutePath,inactiveRouteReceipt);
    validateNativeInactiveRouteReceipt(inactiveRouteReceipt,inactiveRouteBinding);
    const inactiveRouteReceiptSha256=hash(readFileSync(inactiveRoutePath));
    checks.push({name:'one_verbatim_inactive_route_prerequisite',result:'OPERATOR_OBSERVED',receiptSha256:inactiveRouteReceiptSha256,
      sqlSha256:inactiveRouteInvocation.sqlSha256,financial55Unchanged:true,fullCanonicalOwnerFamilyApplied:false,financialActivation:false});
    const lunaInvocation=compileNativeLunaFixture(git('show',NATIVE_FIXTURE_CANDIDATE+':'+NATIVE_LUNA_FIXTURE.path),predecessorBinding);
    sql(lunaInvocation.sql);
    const postFixtureState=captureProfileState('post-fixture');
    checks.push({name:'canonical_Luna_synthetic_fixture',result:'OPERATOR_OBSERVED',stateReceiptSha256:postFixtureState.sha256,
      intentionallySyntheticPricing:true,operationalFinancialActivation:false,authenticEvidence:false});
    createOnly(join(evidence,'luna-fixture-proof-'+attemptId+'.json'),{sqlSha256:lunaInvocation.sqlSha256,fixture:lunaInvocation.fixture,
      prefixStateReceiptSha256:prefixState.sha256,postFixtureStateReceiptSha256:postFixtureState.sha256,
      prefixIndependentReviewSha256:hash(prefixReviewItem.bytes),syntheticPublishedPricing:true,syntheticEnforcePredecessor:true,
      operationalFinancialActivation:false,emptyBaselineCertification:false,authenticEvidence:false});
    installFiles(migrationFiles);
    applyNormalCli();
    assert.deepEqual(sql('select version from supabase_migrations.schema_migrations order by version;').split('\n'), expectedVersions);
    assert.equal(sql('select lineage from forge_meta.database_lineage where singleton;'), 'baseline-v1');
    emit('B1_CURRENT_TAIL_READY');
    const historyHash = sql("select encode(extensions.digest(convert_to(string_agg(version,E'\\n' order by version),'UTF8'),'sha256'),'hex') from supabase_migrations.schema_migrations;");
    const tailState=captureProfileState('tail');
    checks.push({name:'normal_CLI_exact55_tail',result:'OPERATOR_OBSERVED',head:expectedVersions.at(-1),
      historyVersionsSha256:historyHash,profileStateReceiptSha256:tailState.sha256});
    assert.deepEqual(review.programClosure,nativeProgramClosure(),'reviewed_program_drift_before_default_privilege_fixture');
    const defaultsBinding={candidate:NATIVE_FIXTURE_CANDIDATE,operationId,historyVersionsSha256:historyHash,
      target:{containerId:db,name:prefix+'-db',systemIdentifier:targetId,database:'postgres'},
      sourceReviewSha256:hash(reviewBytes),
      window:{notBefore:start.toISOString(),dispatchBefore:dispatch.toISOString(),expiresAt:expires.toISOString()}};
    const defaultsFixture=compileNativeRecoveryDefaultsFixture(defaultsBinding);
    const defaultsReceipt=json(sql(defaultsFixture.sql));
    const defaultsReceiptPath=join(evidence,'recovery-defaults-'+attemptId+'.json');
    createOnly(defaultsReceiptPath,defaultsReceipt);
    validateNativeRecoveryDefaultsReceipt(defaultsReceipt,defaultsBinding);
    const defaultsReceiptSha256=hash(readFileSync(defaultsReceiptPath));
    checks.push({name:'restrictive_defaults_for_recovery_draft_creation_only',result:'OPERATOR_OBSERVED',
      receiptSha256:defaultsReceiptSha256,sqlSha256:defaultsFixture.sqlSha256,
      existingObjectAclsUnchanged:true,restrictiveB1BootstrapCertified:false,bothLanesCertified:false});
    const plan = {schema:NATIVE_LUNA_PROFILE_SCHEMA, candidate: NATIVE_FIXTURE_CANDIDATE,
      evidenceKind: 'synthetic-native-fixture-only', operationId,
      target: {kind: 'isolated-local-docker', name: prefix + '-db', containerId: db, systemIdentifier: targetId, database: 'postgres'},
      images: NATIVE_IMAGE_PINS,
      preflight: {lineage: 'baseline-v1', head: expectedVersions.at(-1), historyCount: 55, historyVersionsSha256: historyHash,
        cliVersion: '2.84.2', isolationReceiptSha256: hash(JSON.stringify(observations)), profileStateReceiptSha256:tailState.sha256, frozenEvidenceReceiptSha256: hash(frozenRaw)},
      fixtureProfile:{profile:NATIVE_LUNA_FIXTURE.profile,canonicalSource:NATIVE_FIXTURE_CANDIDATE,
        fixturePath:NATIVE_LUNA_FIXTURE.path,fixtureSha256:NATIVE_LUNA_FIXTURE.sha256,prefixHistoryCount:24,prefixHead:NATIVE_LUNA_FIXTURE.prefixHead,
        prefixHistoryVersionsSha256:NATIVE_LUNA_FIXTURE.prefixHistoryVersionsSha256,prefixStateReceiptSha256:prefixState.sha256,
        postFixtureStateReceiptSha256:postFixtureState.sha256,tailStateReceiptSha256:tailState.sha256,prefixIndependentReviewSha256:hash(prefixReviewItem.bytes),
        inactiveRoutePrerequisite:{profile:NATIVE_INACTIVE_ROUTE_SOURCE.profile,sourcePath:NATIVE_INACTIVE_ROUTE_SOURCE.path,
          sourceSha256:NATIVE_INACTIVE_ROUTE_SOURCE.sha256,fragmentSha256:NATIVE_INACTIVE_ROUTE_SOURCE.fragmentSha256,
          receiptSha256:inactiveRouteReceiptSha256,fullCanonicalFixtureApplied:false}},
      resources: {concurrentLanes: 1, cpuCeiling: 3, memoryMiBCeiling: 5632, reserveMiB: 2048, pidsLimit: 256, publishedPorts: [], externalRoutes: []},
      controls: {sourceCredentialsAbsent: true, sourceVaultKeyAbsent: true, isolationBeforeDdl: true, writersDrained: true,
        noPersistentData: true, noContainerLogs: true, authenticInput: false, authenticRestoration: false,
        productionAccess: false, hostedChanges: false, spending: false, financialActivation: false, deployment: false, certificationPass: false},
      review: {operator: 'root-native-operator', reviewer: 'independent-native-reviewer', ownerAuthorizationReference: review.ownerAuthorizationReference, independentReviewSha256: hash(reviewBytes)},
      window: {notBefore: start.toISOString(), dispatchBefore: dispatch.toISOString(), expiresAt: expires.toISOString(), cleanupDeadline: expires.toISOString()},
      attempt: {attemptId, maximumAttempts: 1, automaticRetries: 0, journalSha256: hash(readFileSync(attemptPath)), createOnly: true, fsynced: true, recordedBeforeDispatch: true}};
    const observedPlanPath = join(evidence, 'observed-plan-' + attemptId + '.json');
    createOnly(observedPlanPath, plan);
    const targetReviewPath = join(evidence, 'target-review-' + attemptId + '.json');
    emit('WAITING_INDEPENDENT_OBSERVED_TARGET_REVIEW');
    while (!existsSync(targetReviewPath)) {
      guard(); await new Promise(r => setTimeout(r, 500));
    }
    const {bytes: targetReviewBytes, value: targetReview} = privateJson(targetReviewPath, evidence);
    assert.equal(targetReview.schema, 'forge.h444-er1-observed-native-target-review.v1');
    assert.equal(targetReview.reviewer, 'independent-native-reviewer');
    assert.equal(targetReview.verdict, 'APPROVED_SYNTHETIC_ONLY');
    assert.equal(targetReview.operationId, operationId); assert.equal(targetReview.attemptId, attemptId);
    assert.equal(targetReview.containerId, db); assert.equal(targetReview.systemIdentifier, targetId);
    assert.equal(targetReview.planSha256, nativePlanSha256(plan));
    assert.equal(targetReview.sourceReviewSha256, hash(reviewBytes));
    assert.equal(targetReview.defaultFixtureReceiptSha256,defaultsReceiptSha256,'independently_reviewed_recovery_defaults_receipt');
    const expected = {candidate: NATIVE_FIXTURE_CANDIDATE, planSha256: targetReview.planSha256,
      independentReviewSha256: targetReview.sourceReviewSha256, attemptJournalSha256: plan.attempt.journalSha256};
    assert.deepEqual(review.programClosure,nativeProgramClosure(),'reviewed_program_drift_before_DDL');
    const files = Object.fromEntries(NATIVE_DRAFTS.map(pin => [pin.path, git('show', NATIVE_FIXTURE_CANDIDATE + ':' + pin.path)]));
    files[DISPOSITION_SUCCESSOR.path] = readFileSync(join(root, DISPOSITION_SUCCESSOR.path));
    files[NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path] = readFileSync(join(root, NATIVE_PROVIDER_CURRENT_GENERATION_SOURCE.path));
    const compiled = compileSyntheticProviderCurrentGenerationLunaProfileNativeFixture(files, plan, expected, Date.now());
    createOnly(join(evidence, 'compiled-proof-' + attemptId + '.json'), {sqlSha256: compiled.sqlSha256, expected, draftManifest: compiled.draftManifest});
    sql(compiled.sql); checks.push({name: 'native_schema_acl_rls_creation', result: 'OBSERVED', sqlSha256: compiled.sqlSha256});
    emit('RECOVERY_SCHEMA_NATIVE_CREATED');
    if (stopAfter !== 'schema') {
      assert.deepEqual(review.programClosure,nativeProgramClosure(),'reviewed_program_drift_before_controls');
      const media=create('media',db),freshMediaToken=randomBytes(32).toString('hex');secrets.push(freshMediaToken);
      createOnly(join(evidence,'media-isolation-'+attemptId+'.json'),{schema:'forge.h444-er1-native-media-isolation.v1',
        operationId,attemptId,sourceReviewSha256:hash(reviewBytes),mediaContainerId:media,dbContainerId:db,
        mediaImageId:NATIVE_MEDIA_IMAGE,observations,window:attempt,scenario:stopAfter});
      emit('WAITING_INDEPENDENT_MEDIA_RESOURCE_REVIEW');
      const mediaReviewPath=join(evidence,'media-review-'+attemptId+'.json');
      while(!existsSync(mediaReviewPath)){guard();await new Promise(r=>setTimeout(r,100));}
      const mediaReview=privateJson(mediaReviewPath,evidence).value;
      assert.deepEqual(review.programClosure,nativeProgramClosure(),'reviewed_program_drift_after_media_review');
      assert.equal(mediaReview.schema,'forge.h444-er1-native-media-resource-review.v1');
      assert.equal(mediaReview.reviewer,'independent-native-reviewer');assert.equal(mediaReview.verdict,'APPROVED_SYNTHETIC_ONLY');
      for(const [key,value]of Object.entries({operationId,attemptId,sourceReviewSha256:hash(reviewBytes),mediaContainerId:media,dbContainerId:db,scenario:stopAfter}))assert.equal(mediaReview[key],value);
      const createEvidence=(name,value)=>{
        // Private synthetic terminal evidence may survive the dispatch cutoff.
        // SQL/HTTP/probe/resource/journal operations retain their25m guards.
        const retentionGuard=()=>assertNativeEvidenceRetentionWindow(Date.now(),start.getTime(),dispatch.getTime(),expires.getTime());
        retentionGuard();
        assert.match(name,/^[a-zA-Z0-9-]+[.]json$/);const path=join(evidence,name);
        createOnly(path,value,retentionGuard);return{sha256:hash(readFileSync(path))};
      };
      const readReview=name=>{assert.match(name,/^[a-zA-Z0-9-]+[.]json$/);const path=join(evidence,name);if(!existsSync(path))return null;const item=privateJson(path,evidence);return{value:item.value,sha256:hash(item.bytes)};};
      checks.push(...await runSyntheticNativeControls({plan,sourceReviewSha256:hash(reviewBytes),programClosure:nativeProgramClosure(),
        mediaContainerId:media,docker,guard,http,processEnvironment:childEnv(),freshMediaToken,
        createEvidence,readReview,emit,scenario:stopAfter,probeDiagnosticsOnly:review.probeDiagnosticsOnly===true,planSha256:targetReview.planSha256,
        custodyRecordSha256:hash(readFileSync(join(evidence,'custody-renewal.json'))),
        migrationManifestSha256:hash(JSON.stringify(migrationFiles.map(({name,sha256})=>({name,sha256}))))}));
      const controls=checks.find(check=>check.name==='synthetic-native-controls')?.result;
      assert.equal(controls?.reason,stopAfter==='controls'?'AUTHENTIC_RECOVERY_AND_INDEPENDENT_COMPLETION_NOT_AUTHORIZED':'EXTERNAL_DURABLE_HOLD_WITH_TARGET_DESTRUCTION_REQUIRED','required_native_control_observations_failed');
    }
  } catch (e) { failure = clean(e.message); emit('HELD'); }
  finally { clearTimeout(watchdog); cleanupOwned(); if (Date.now() > expires.getTime()) cleanup = false; executionDeadline = null; }
  const receipt = {schema: 'forge.h444-er1-synthetic-native-result.v1', candidate: NATIVE_FIXTURE_CANDIDATE,
    operationId, attemptId, evidenceKind: 'SYNTHETIC_ONLY', startedAt: start.toISOString(), finishedAt: new Date().toISOString(),
    observations, checks, failure, cleanupVerified: cleanup, authenticInput: false, authenticRestoration: false,
    certified: false, status: failure || !cleanup ? 'HELD' : 'SYNTHETIC_NATIVE_OBSERVATIONS_COMPLETE'};
  createOnly(join(evidence, 'result-' + attemptId + '.json'), receipt);
  console.log(JSON.stringify(receipt));
  if (failure || !cleanup) process.exitCode = 1;
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  assert.ok(args.length===4||args.length===6, 'native_runner_requires_exact_evidence_review_and_phase');
  assert.equal(args[0], '--evidence-directory'); assert.equal(args[2], '--review');
  if(args.length===6)assert.equal(args[4],'--phase');
  await executeNativeProof({evidenceDirectory: args[1], reviewPath: args[3],stopAfter:args.length===6?args[5]:'schema'});
}
