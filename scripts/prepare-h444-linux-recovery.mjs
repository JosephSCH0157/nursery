// Non-issuing public preparation. No protected source, key, target or migration.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readDatabaseSources,readDatabaseMigrationPlan,readReviewedCurrent55Catalog,DATABASE_SOURCE_HASH_RULE,DATABASE_BUDGETS,DATABASE_CLI_SHA256} from './lib/production-certification-database.mjs';
import {NATIVE_IMAGE_PINS} from './lib/h444-er1-native-fixture.mjs';
import {LINUX_RECOVERY_BINDING_FILES,RETAINED_NATIVE17_SHA256,missingAuthenticLinuxRequirements,qualifyRetainedLinuxDatabaseProof} from './lib/h444-linux-recovery-executor.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const PROOF='artifacts/tmp/production-certification/database-native-17-f3d9da46.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
function publicBytes(path,max){const full=resolve(ROOT,path);assert.ok(full.startsWith(ROOT));let cursor=full;for(;;){const s=lstatSync(cursor);assert.equal(s.isSymbolicLink(),false);assert.equal(realpathSync(cursor).toLowerCase(),cursor.toLowerCase());if(dirname(cursor)===cursor)break;cursor=dirname(cursor);}const s=lstatSync(full);assert.ok(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=max);return readFileSync(full);}
export function prepareLinuxRecovery({qualifyNative17=false}={}){
 assert.equal(typeof qualifyNative17,'boolean');const git=(...args)=>execFileSync('git',['-C',ROOT,...args],{encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
 const candidate=git('rev-parse','HEAD'),sources=readDatabaseSources(ROOT),plan=readDatabaseMigrationPlan(ROOT),reference=readReviewedCurrent55Catalog(ROOT,plan);
 const ownSources=LINUX_RECOVERY_BINDING_FILES.map(path=>{const bytes=publicBytes(path,262144);return{path,sha256:sha(bytes),bytes:bytes.length};});
 const committedPaths=git('ls-tree','--name-only',candidate,'--',...LINUX_RECOVERY_BINDING_FILES).split('\n').filter(Boolean);
 for(const row of ownSources)row.committedSha256=committedPaths.includes(row.path)?sha(execFileSync('git',['-C',ROOT,'show',candidate+':'+row.path],{timeout:10000,maxBuffer:262144,windowsHide:true,stdio:['ignore','pipe','pipe']})):null;
 const preparationCodeCommitted=ownSources.every(row=>row.committedSha256===row.sha256);
 const qualification=qualifyNative17?(()=>{const raw=publicBytes(PROOF,96*1024**2);assert.equal(sha(raw),RETAINED_NATIVE17_SHA256);return qualifyRetainedLinuxDatabaseProof(JSON.parse(raw),{rawSha256:sha(raw),currentCandidate:candidate,currentSources:sources,plan,reference});})():null;
 assert.equal(git('rev-parse','HEAD'),candidate);assert.deepEqual(readDatabaseSources(ROOT),sources);for(const row of ownSources)assert.equal(sha(publicBytes(row.path,262144)),row.sha256);
 return{schema:'forge.h444-linux-recovery-preparation.v1',status:'GENERATED_PREPARATION_AUTHENTIC_EXECUTOR_INCOMPLETE',candidate,preparationCodeCommitted,sourceHashRule:DATABASE_SOURCE_HASH_RULE,
  foundationSources:sources,foundationBindingSha256:sha(JSON.stringify(sources)),executorSourceHashRule:'SHA256 exact current file bytes and exact committed Git blob bytes; no normalization.',executorSources:ownSources,executorBindingSha256:sha(JSON.stringify(ownSources)),
  migrationInventory:plan.all.map(({version,path,sha256})=>({version,path,sha256})),baselineHistoryCount:55,sharedTailCount:54,historicalRootCount:414,historicalTargetCount:468,
  actualAcquisitionHistoryCount:null,actualPendingHistoricalSet:null,historyCountAloneCannotDeterminePendingSet:true,
  canonicalConfigurationSha256:plan.canonicalConfigurationSha256,localConfigurationSha256:plan.localConfigurationSha256,catalogReferenceSha256:reference.rawSha256,catalogAggregateSha256:reference.contractSha256,
  generatedRuntime:{images:NATIVE_IMAGE_PINS,cliSha256:DATABASE_CLI_SHA256,limits:DATABASE_BUDGETS,hostGuestReserveBytes:512*1024**2,network:'ISOLATED_LOOPBACK_ONLY',ports:[],hostMounts:[],cleanup:'EXACT_OWNED_IDENTITY_AND_ABSENCE',authenticProfileAdopted:false},
  retainedNative17:qualification,retainedNative39And40:{scope:'PREVIOUS_SYNTHETIC_SIX_CONTROLS_AND_AMBIGUITY_DESTRUCTION_ONLY',reexecutionRequested:false,new44MemberByteQualificationClaimed:false},
  sourceSpecific:missingAuthenticLinuxRequirements(),
  requiredOwnerScope:['EXACT_CONFIDENTIAL_SOURCE_READER_RECIPIENT_DELIVERY_EQUIVALENCE_AND_CUSTODY','ACTUAL_SOURCE_SQL_ROLES_SEQUENCES_EXTERNAL_EFFECT_AND_MEMBERSHIP_REVIEW','APPLICABLE_ER1_ACCEPTANCE_AMENDMENT_ADOPTION','SEPARATE_EXACT_TARGET_CREATION_IMPORT_AND_CONTINUATION_AUTHORITY'],
  safety:{acceptedAcquisitionAccessed:false,acceptedAcquisitionRepeated:false,privateMetadataObserved:false,sourceCredentialsTransferred:false,sourceVaultRootKeyTransferred:false,historicalRootReplayed:false,baselineAppliedToHistorical:false,migrationHistoryRepaired:false},
  operationId:null,window:null,grant:null,targetIdentity:null,authorityIssued:false,authenticDispatchAuthorized:false,restored:false,certified:false,releaseAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);assert.ok(args.length===0||(args.length===1&&['--prepare','--qualify-native17'].includes(args[0])),'ONLY_PUBLIC_PREPARATION_MODES');
 process.stdout.write(JSON.stringify(prepareLinuxRecovery({qualifyNative17:args[0]==='--qualify-native17'}),null,2)+'\n');
}
