// Offline preparation only. Never creates a target, approval, execution window,
// database workdir, expected catalog or successful certification receipt.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readPinned} from './lib/forge-storage-full-tail.mjs';

export function prepareCurrentTail(root=process.cwd()) {
  const p=readPinned(root); // exact committed/working SQL, config and pinned ancestors
  const reference=p.contract.migrations.slice(0,444);
  assert.equal(reference.length,444);
  const referenceVersions=new Set(reference.map(m=>m.version));
  const referenceHead=reference.at(-1).version;
  const missing=p.repositoryMigrations.filter(m=>!referenceVersions.has(m.version));
  const shared=p.repositoryMigrations.filter(m=>m.version>='20261022000000');
  const baselinePath='database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql';
  const configuration=p.repository.configuration;
  return {
    schema:'forge.current-tail-certification-preparation.v1',candidate:p.head,
    status:'PREPARATION_ONLY_NOT_AUTHORIZED',connected:false,executionAuthorized:false,certified:false,
    frozenExecutionScopesUnchanged:true,cliVersion:'2.84.2',
    target:{head:p.repositoryMigrations.at(-1).version,historicalCount:p.repositoryMigrations.length,baselineCount:shared.length+1},
    configuration,
    historical:{membershipBasis:'FROZEN_H444_REFERENCE_NOT_AN_AUTHENTIC_SOURCE_OBSERVATION',referenceHead,
      referenceCount:reference.length,plannedMissing:missing,
      backdatedRelativeToReferenceHead:missing.filter(m=>m.version<referenceHead),
      execution:'HOLD: obtain genuine restored-source membership and separately reviewed continuation; no automatic historical staging'},
    legacy450:{head:p.authorization.version,additionalFiles:p.repository.additionalMigrations,
      backdatedRelativeToLegacyHead:p.repository.additionalMigrations.filter(m=>m.version<p.authorization.version),
      execution:'Old exact-prefix scopes remain immutable; later adoption is not authorization to broaden an old executor'},
    baseline:{migrations:[{version:'20261021020814',path:baselinePath,sha256:p.contract.templatesAndFixtures[baselinePath]},...shared],
      execution:'Current CI fresh B1 membership/behavior is separate from full catalog/financial convergence certification'},
    requiredEvidence:[
      'Independently approved authentic acquisition/export and confidential handling; never fabricate H444 history or financial predecessors',
      'Reviewed non-production isolated target and neutralization inventory; exact supported Storage restoration or the separately approved H444-ER-1 generation-translation recovery contract with all six controls proven for the actual source and target',
      'Separate import authorization and observed source/target/Storage/isolation receipts; no prospective receipt hashes or new windows during preparation',
      'Review missing/backdated membership against authentic restored history before selecting a forward-only continuation; preserve frozen SQL and migration history',
      'Independently reviewed current-tail execution/catalog contract; legacy 446/447/448 scopes must not be silently extended',
      'Distinct H permissive/restrictive targets and B1 permissive/restrictive lanes; full immutable histories, exact SQL bytes and strict catalog/ACL/RLS parity',
      'Canonical Storage HTTP identity/body/accounting, financial Test/Live same-path fail-closed, application, concurrency, stale-writer and fencing verification',
      'Independent completion review, exact owned cleanup/retention evidence, and separate production physical recovery certification',
    ],
    prohibited:['hosted migrations','deployment','resource creation','financial activation','history repair','include-all','migration renumbering','automatic retries'],
  };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv.length!==2)throw Error('Preparation accepts no target, credentials, approvals or execution flags');
  console.log(JSON.stringify(prepareCurrentTail(),null,2));
}
