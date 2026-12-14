// Read-only source preparation. No private inputs, target, credentials, SQL or
// recovery execution. Keep this separate from the pure proof validators.
import assert from 'node:assert/strict';
import {readFileSync, lstatSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readPinned} from './lib/forge-storage-full-tail.mjs';
import {canonicalJson, validateRecoveryPlan, RECOVERY_PLAN_SCHEMA,
  ER1_REVISION_2_SHA256} from './lib/storage-recovery-equivalence.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const RECOVERY_PREPARATION_FILES = Object.freeze([
  'scripts/lib/storage-recovery-equivalence.mjs',
  'scripts/test-storage-recovery-equivalence.mjs',
  'scripts/lib/storage-recovery-protocol.mjs',
  'scripts/test-storage-recovery-protocol.mjs',
  'scripts/prepare-storage-recovery-equivalence.mjs',
  'scripts/test-storage-recovery-equivalence-wiring.mjs',
  'docs/database/proposals/H444_ER1_IMPLEMENTATION.md',
  'docs/database/proposals/H444_ER1_COLD_START.md',
  'docs/database/proposals/H444_ER1_SQL_INTEGRATION.md',
  'docs/database/proposals/h444-er1-recovery-bindings.draft.sql',
  'docs/database/proposals/h444-er1-control-integration.draft.sql',
  'docs/database/proposals/h444-er1-media-integration.draft.sql',
  '.github/workflows/pr-smoke.yml',
  'package.json',
]);

export function prepareRecoveryEquivalence(root = process.cwd()) {
  const pinned = readPinned(root);
  const files = RECOVERY_PREPARATION_FILES.map(path => {
    const full = join(root, path), stat = lstatSync(full);
    assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'regular_source_file_required');
    assert.ok(stat.size <= 2 * 1024 * 1024, 'source_file_bound');
    const bytes = readFileSync(full);
    return {path, bytes: bytes.length, sha256: digest(bytes)};
  });
  const shared = pinned.repositoryMigrations.filter(m => m.version >= '20261022000000');
  const sourceProgramSetSha256 = digest(files.map(f => `${f.path}|${f.bytes}|${f.sha256}`).join('\n'));
  const source = {
    project: 'wtvdjndyxegudufrompx', snapshotId: '00000008-000097FC-1',
    encryptedEvidenceSha256: '9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea',
    independentAcquisitionReviewSha256: '60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4',
    bodyCount: 475, bodyBytes: 447475,
  };
  const boundedPlan = {
    schema: RECOVERY_PLAN_SCHEMA, evidenceKind: 'design-only',
    candidate: pinned.head, contractSha256: ER1_REVISION_2_SHA256, source,
    inventory: {migrations: pinned.repositoryMigrations,
      configuration: pinned.repository.configuration,
      programClosureSha256: sourceProgramSetSha256},
    target: {kind: 'isolated-docker-loopback', state: 'UNCREATED', connection: null, resourceIds: []},
    controls: {ownerApprovalReference: 'Owner December 13 H444-ER-1 Revision 2 bounded implementation only',
      maximumAttempts: 1, automaticRetries: 0, authenticHandling: false, decryption: false,
      resourceCreation: false, restoration: false, sqlApplication: false,
      hostedMigrations: false, spending: false, deployment: false, certificationPass: false},
  };
  const boundedPlanProof = validateRecoveryPlan(boundedPlan, {
    candidate: pinned.head, sourceSnapshotId: source.snapshotId,
    encryptedEvidenceSha256: source.encryptedEvidenceSha256,
    independentAcquisitionReviewSha256: source.independentAcquisitionReviewSha256,
    migrationInventorySha256: digest(canonicalJson(pinned.repositoryMigrations)),
    configurationInventorySha256: digest(canonicalJson(pinned.repository.configuration)),
    programClosureSha256: sourceProgramSetSha256,
  });
  return {
    schema: 'forge.h444-er1-source-preparation.v1',
    status: 'BOUNDED_IMPLEMENTATION_ONLY_NOT_EXECUTION_OR_CERTIFICATION',
    candidate: pinned.head,
    sourceProgramSetSha256, files, boundedPlan, boundedPlanProof,
    connected: false, decrypted: false, restored: false,
    executionAuthorized: false, certified: false, target: 'NOT_CREATED',
    approval: 'Owner-approved H444-ER-1 Revision 2 bounded implementation and offline proof only',
    acceptedSource: {
      snapshot: '00000008-000097FC-1',
      ciphertextSha256: '9a5e730d9365b44dbc9e28664d4e5d4737acfc67233e3c974c5097085e8913ea',
      acquisitionReviewSha256: '60ecc84992da862918b5fad6aae0f9e6e59112956648a45b3909c8932a46aed4',
      bodyCount: 475, bodyBytes: 447475,
      basis: 'ACCEPTED_RECORDED_COMMITMENTS_NOT_NEW_AUTHENTIC_INSPECTION',
    },
    support: {
      ticket: 'SU-518524', messageId: '1a216101905a1324',
      messageDateUtc: '2026-11-26T04:14:42Z',
      disposition: 'Documented Storage migration offered; exact recovery neither established nor declared impossible',
      furtherConfirmationRequiredForAlternativeDevelopment: false,
      publicProcedure: 'https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore#migrating-storage-objects',
    },
    lineage: {
      cliVersion: '2.84.2', historicalCount: pinned.repositoryMigrations.length,
      baselineCount: shared.length + 1, head: pinned.repositoryMigrations.at(-1).version,
      migrations: pinned.repositoryMigrations, configuration: pinned.repository.configuration,
      sourceMembership: 'FROZEN_REFERENCE_NOT_AN_AUTHENTIC_RESTORED_HISTORY',
      draftIsInSharedTail: false,
    },
    coldStart: {
      order: ['SEALED', 'ISOLATED', 'METADATA_ONLY_H444', 'PREFIX_VERIFIED',
        'TAIL_INSTALLED', 'PLACEMENT_AUTHORIZED', 'CANDIDATE_PLACED',
        'RECOVERY_VERIFIED', 'CONVERGED'],
      deliveryObligations: 'OUTSTANDING_UNTIL_FINAL_HTTP_AND_APPLICATION_PROOF',
      intermediateDeliveryRelocation: 'REQUIRES_FORMAL_SUCCESSOR_CONTRACT_ADOPTION',
      originalExactGates: 'UNCHANGED_NOT_CLAIMED_SATISFIED',
      executionFeasibility: 'NOT_ESTABLISHED_BY_OFFLINE_ORDERING_PROOF',
    },
    implementationBoundary: {
      bindingSql: 'UNAPPLIED_DRAFT_NOT_A_MIGRATION',
      applicationControlIntegration: 'DRAFT_ONLY_NO_EFFECTIVE_FUNCTION_OR_APPLICATION_OVERRIDE',
      productionSemanticsChanged: false,
      authenticGenerationBindingsCreated: false,
    },
    requiredBeforeExecution: [
      'Independent review and formal adoption of the successor acceptance contract; retained exact route and frozen evidence unchanged',
      'Complete reviewed forward integration, current-tail/catalog contract and bounded placement/verification executor; draft bindings alone grant no authority',
      'Approved authentic-input reuse/handling and dependency inventory; historical retention record addressed without backdating',
      'Observed isolation before DDL; actual local target/program/credential/neutralization scope; no production secrets or Vault root key',
      'Owner-approved target-specific package with distinct operator/reviewer, one attempt, zero retries and exact cost/retention/cleanup limits',
      'Separate continuation approval bound to actual import observations and receipts, never future hashes',
      'Four-lane history/catalog/ACL/RLS/Data API/financial/application/Storage proofs and independent completion review',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 2) {
    throw new Error('ER-1 preparation accepts no target, private inputs, credentials, approvals or execution flags');
  }
  console.log(JSON.stringify(prepareRecoveryEquivalence(), null, 2));
}
