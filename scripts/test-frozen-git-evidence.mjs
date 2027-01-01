#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  FROZEN_EVIDENCE_TRUST_ANCHOR_PATH,
  FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256,
  GATE6T_FROZEN_SUCCESSOR_PATH,
  GATE6T_FROZEN_SUCCESSOR_SHA256,
  verifyFrozenEvidence,
  verifyFrozenPathSet,
} from "./lib/forge-frozen-evidence.mjs";

const repositoryRoot = path.resolve(process.argv[2] ?? process.cwd());
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const git = (root, args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const expectFailure = (label, action, pattern) => {
  assert.throws(action, pattern, label);
  return true;
};

const actual = verifyFrozenEvidence({ repositoryRoot, scope: "historical" });
assert.equal(actual.trustAnchorSha256, FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256);
assert.equal(actual.certifiedSourceCommit, "87524f872e76f24de631d1cbf58580674c9df2a9");
assert.equal(actual.expectedModes["final-crlf-checkout"], 5);
assert.equal(actual.expectedModes["full-crlf-checkout"], 233);
assert.equal(actual.expectedModes["git-blob"], 179);
const mixed = actual.records.filter((item) => item.expectedMode === "final-crlf-checkout").map((item) => item.path);
assert.deepEqual(mixed, [
  "supabase/migrations/20260301101500_tongs_recording_session_items.sql",
  "supabase/migrations/20260302110000_tongs_barstock_projects_and_links.sql",
  "supabase/migrations/20260303020000_tongs_workspace_team_rpcs.sql",
  "supabase/migrations/20260303023000_tongs_workspace_team_list_rpcs.sql",
  "supabase/migrations/20260303030000_tongs_workspace_team_hardening.sql",
]);

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-frozen-evidence-test-"));
const publishedRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-frozen-evidence-published-test-"));
try {
  git(temporaryRoot, ["init", "--quiet"]);
  git(temporaryRoot, ["config", "user.name", "Forge certification"]);
  git(temporaryRoot, ["config", "user.email", "forge-certification@example.invalid"]);
  git(temporaryRoot, ["config", "core.autocrlf", "false"]);
  fs.mkdirSync(path.join(temporaryRoot, "protected"));
  fs.writeFileSync(path.join(temporaryRoot, ".gitattributes"), "* text=auto\n", "utf8");
  const canonical = Buffer.from("alpha\nbeta\n", "utf8");
  const finalCrlf = Buffer.from("alpha\nbeta\r\n", "utf8");
  fs.writeFileSync(path.join(temporaryRoot, "protected", "plain.sql"), canonical);
  fs.writeFileSync(path.join(temporaryRoot, "protected", "mixed.sql"), canonical);
  git(temporaryRoot, ["add", "."]);
  git(temporaryRoot, ["commit", "--quiet", "-m", "fixture"]);
  const source = git(temporaryRoot, ["rev-parse", "HEAD"]);
  const files = [
    { path: "protected/plain.sql", expectedSha256: sha256(canonical), contracts: ["plain"] },
    { path: "protected/mixed.sql", expectedSha256: sha256(finalCrlf), contracts: ["mixed-final"] },
  ];
  const options = { repositoryRoot: temporaryRoot, files, protectedRoots: ["protected"], certifiedSourceTree: source };
  const clean = verifyFrozenPathSet(options);
  assert.equal(clean.expectedModes["git-blob"], 1);
  assert.equal(clean.expectedModes["final-crlf-checkout"], 1);

  git(temporaryRoot, ["config", "core.autocrlf", "true"]);
  fs.writeFileSync(path.join(temporaryRoot, "protected", "plain.sql"), "alpha\r\nbeta\r\n", "utf8");
  const crlf = verifyFrozenPathSet(options);
  assert.equal(crlf.worktreeByteDifferences, 1, "CRLF materialization must remain visible but semantically clean");
  expectFailure(
    "execution byte identity",
    () => verifyFrozenPathSet({ ...options, requireExactWorktreeBytes: true }),
    /execution bytes differ/,
  );

  fs.writeFileSync(path.join(temporaryRoot, "protected", "plain.sql"), "alpha\r\nchanged\r\n", "utf8");
  expectFailure("unstaged content", () => verifyFrozenPathSet(options), /working content differs/);
  git(temporaryRoot, ["restore", "--worktree", "protected/plain.sql"]);

  fs.writeFileSync(path.join(temporaryRoot, "protected", "plain.sql"), "alpha\nchanged\n", "utf8");
  git(temporaryRoot, ["add", "protected/plain.sql"]);
  git(temporaryRoot, ["restore", "--worktree", "--source=HEAD", "protected/plain.sql"]);
  expectFailure("staged content", () => verifyFrozenPathSet(options), /staged content differs/);
  git(temporaryRoot, ["restore", "--staged", "--worktree", "protected/plain.sql"]);

  fs.writeFileSync(path.join(temporaryRoot, "protected", "unexpected.sql"), "select 1;\n", "utf8");
  expectFailure("untracked protected path", () => verifyFrozenPathSet(options), /untracked protected-path/);
  fs.rmSync(path.join(temporaryRoot, "protected", "unexpected.sql"));

  expectFailure("missing source", () => verifyFrozenPathSet({ ...options, certifiedSourceTree: "deadbeef" }), /does not resolve/);
  expectFailure(
    "incorrect repository root",
    () => verifyFrozenPathSet({ ...options, repositoryRoot: path.join(temporaryRoot, "protected") }),
    /Repository root mismatch/,
  );
  git(temporaryRoot, ["checkout", "--quiet", "-b", "other"]);
  fs.writeFileSync(path.join(temporaryRoot, "protected", "plain.sql"), "branch-change\n", "utf8");
  git(temporaryRoot, ["add", "protected/plain.sql"]);
  git(temporaryRoot, ["commit", "--quiet", "-m", "other tree"]);
  expectFailure("different branch object", () => verifyFrozenPathSet(options), /differs from certified source/);
  expectFailure("incorrect verified tree", () => verifyFrozenPathSet({ ...options, verifiedTree: source }), /must be the current HEAD/);

  git(publishedRoot, ["init", "--quiet"]);
  git(publishedRoot, ["config", "user.name", "Forge certification"]);
  git(publishedRoot, ["config", "user.email", "forge-certification@example.invalid"]);
  // The trust-successor contract is bound to the certified predecessor commit.
  // Ordinary PR jobs receive only a synthetic merge commit. The separately
  // pinned successor must therefore remain verifiable from its current Git
  // objects without requiring either authorized source history to be present.
  // Construct a history-free test commit from only the verified public DB
  // evidence. Do not fetch repository history or check out application code.
  const evidencePaths = [".gitattributes", "supabase/migrations", "database/canonical-baseline-v1",
    "database/historical-pre-slice-a-v1", "docs/database/baseline", "docs/database/reconciliation/slice-a/original"];
  const anchor = JSON.parse(git(repositoryRoot, ["show", "HEAD:" + FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]));
  for (const { path: file } of anchor.files) {
    if (!evidencePaths.some(dir => file.startsWith(dir + "/"))) evidencePaths.push(file);
  }
  const inventory = root => git(root, ["ls-tree", "-r", "HEAD", "--", ...evidencePaths]);
  const expected = inventory(repositoryRoot);
  const evidenceFiles = expected.split("\n").map(line => {
    assert.match(line, /^100644 blob [a-f0-9]{40}\t/);
    return line.split("\t")[1];
  });
  execFileSync("git", ["-C", repositoryRoot, "checkout-index", "--stdin", "-z",
    "--prefix=" + publishedRoot.replaceAll("\\", "/") + "/"], { input: evidenceFiles.join("\0") + "\0" });
  git(publishedRoot, ["add", "-f", "--", ...evidencePaths]);
  git(publishedRoot, ["commit", "--quiet", "-m", "isolated database evidence"]);
  assert.equal(inventory(publishedRoot), expected, "published evidence must match exact source tree entries");
  const published = verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all", requireExactWorktreeBytes: true });
  assert.equal(published.fileCount, 451);
  const expectedSuccessorPaths = [
    "supabase/migrations/20261024164519_barstock_project_archive_atomic_graduation.sql",
    "supabase/migrations/20261025070300_tongs_episode_storage_tier_parity.sql",
    "supabase/migrations/20261025080943_provision_required_storage_buckets.sql",
    "supabase/migrations/20261027030139_anvil_recording_authority_repair.sql",
    "supabase/migrations/20261028092438_hammer_h2c_inactive_assemblyai_transcription.sql",
    "supabase/migrations/20261029004958_hammer_first_transcription_activation.sql",
    "supabase/migrations/20261029033827_hammer_scoped_live_funding.sql",
    "supabase/migrations/20261029110858_hammer_trigger_acl_hardening.sql",
    "supabase/migrations/20261029154824_hammer_brad_first_transcription_authority_bundle.sql",
    "supabase/migrations/20261029172356_hammer_owner_funded_first_transcription.sql",
    "supabase/migrations/20261030090719_hammer_owner_sponsorship_reservation_compatibility.sql",
    "supabase/migrations/20261030224605_hammer_owner_sponsorship_authority_renewal.sql",
    "supabase/migrations/20261031123320_forge_beta_admission_foundation.sql",
    "supabase/migrations/20261101084703_forge_beta_invitation_provisioning.sql",
    "supabase/migrations/20261101201817_forge_inactive_admission_enforcement.sql",
    "supabase/migrations/20261102032722_forge_admission_activation_preparation.sql",
    "supabase/migrations/20261103173603_hammer_assemblyai_aggregate_cost_evidence_renewal.sql",
    "supabase/migrations/20261103185024_hammer_assemblyai_aggregate_envelope_alignment.sql",
    "supabase/migrations/20261103193845_repair_hammer_transcription_integrated_recovery.sql",
    "supabase/migrations/20261103234636_repair_shared_spending_quote_financial_environment.sql",
    "supabase/migrations/20261104003358_repair_hammer_aggregate_attempt_smallint_signature.sql",
    "supabase/migrations/20261104071802_repair_owner_hearth_aggregate_admission_enforcement.sql",
    "supabase/migrations/20261104143249_align_provider_requests_and_luna_financial_authority.sql",
    "supabase/migrations/20261104212918_hammer_canary_renewal_tooling_compatibility.sql",
    "supabase/migrations/20261105025313_scalable_forge_financial_admission.sql",
    "supabase/migrations/20261111180013_storage_capacity_authority.sql",
  "supabase/migrations/20261111185031_storage_capacity_statement_enforcement.sql",
    "supabase/migrations/20261111192458_storage_subscription_lifecycle_fencing.sql",
    "supabase/migrations/20261111201029_storage_historical_quarantine.sql",
    "supabase/migrations/20261113175455_storage_historical_accounting.sql",
    "supabase/migrations/20261113214832_workpiece_manifest_optimistic_concurrency.sql",
    "supabase/migrations/20261120161347_storage_accounting_identity_admission.sql",
    "supabase/migrations/20261125023622_quench_public_execute_convergence.sql",
    "supabase/migrations/20261203234235_tongs_cleanup_review_bounded_conflicts.sql",
    "supabase/migrations/20261206050000_hearth_stt_upload_object_authority.sql",
    "supabase/migrations/20261206100519_tongs_authorization_boundary.sql",
    "supabase/migrations/20261210003101_tongs_atomic_script_publication_forward.sql",
    "supabase/migrations/20261210003434_tongs_episode_split_atomic_publication_forward.sql",
    "supabase/migrations/20261210060536_quench_publication_execution_authority.sql",
    "supabase/migrations/20261210061643_anvil_authenticated_pairing_issuance.sql",
    "supabase/migrations/20261210065349_quench_publication_authorization_revision_pins.sql",
    "supabase/migrations/20261210130545_workspace_authority_write_boundaries.sql",
    "supabase/migrations/20261210131217_billing_profile_authority.sql",
    "supabase/migrations/20261210182742_targeted_financial_enforcement.sql",
    "supabase/migrations/20261211003902_youtube_publication_worker_trigger.sql",
    "supabase/migrations/20261211022254_workspace_creation_org_authority.sql",
    "supabase/migrations/20261211023035_entitlement_reads_self_scoped.sql",
    "supabase/migrations/20261211042629_ai_key_metadata_private_access.sql",
    "supabase/migrations/20261211044957_brand_video_attestation_authority.sql",
    "supabase/migrations/20261211152045_native_media_inspection_admission.sql",
    "supabase/migrations/20261211181514_daybreak_high_authority.sql",
    "supabase/migrations/20261211190213_daybreak_remaining_authority.sql",
    "supabase/migrations/20261211234322_brand_video_inspection_admission.sql",
    "supabase/migrations/20261229180953_hammer_retained_take_selection.sql",
    "supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql",
    "supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql",
    "supabase/migrations/20261230112521_anvil_customer_accounting.sql",
    "supabase/migrations/20261231091702_henry_operating_authority.sql",
    "supabase/migrations/20261231164803_henry_governed_model_configuration.sql",
    "supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql",
    "supabase/migrations/20270101064809_hearth_visual_group_decisions.sql",
    "supabase/migrations/20270101113000_tongs_missing_asset_metadata.sql",
  ];
  assert.equal(published.successorFileCount, expectedSuccessorPaths.length);
  assert.deepEqual(
    published.successorRecords.map((item) => item.path).sort(),
    expectedSuccessorPaths,
    "published successor membership must remain exact",
  );
  assert.equal(published.trustAnchorSha256, FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256);
  assert.equal(published.trustSuccessorSha256, GATE6T_FROZEN_SUCCESSOR_SHA256);
  assert.equal(published.trustSuccessorProtectedChangeCount, 8);
  assert.throws(
    () => git(publishedRoot, ["cat-file", "-e", `${published.certifiedSourceCommit}^{commit}`]),
    "fresh published-history fixture must not contain the local-only certified source commit",
  );
  assert.throws(
    () => git(publishedRoot, ["cat-file", "-e", `${published.trustSuccessorAuthorizedSourceCommit}^{commit}`]),
    "fresh published-history fixture must not require the Gate 6T authorized source commit",
  );

  fs.appendFileSync(path.join(publishedRoot, ...GATE6T_FROZEN_SUCCESSOR_PATH.split("/")), "\n", "utf8");
  expectFailure("unstaged trust successor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /successor working bytes differ/);
  git(publishedRoot, ["restore", "--worktree", GATE6T_FROZEN_SUCCESSOR_PATH]);
  fs.appendFileSync(path.join(publishedRoot, ...GATE6T_FROZEN_SUCCESSOR_PATH.split("/")), "\n", "utf8");
  git(publishedRoot, ["add", GATE6T_FROZEN_SUCCESSOR_PATH]);
  git(publishedRoot, ["commit", "--quiet", "-m", "tamper successor contract"]);
  expectFailure("committed trust successor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /successor SHA-256 mismatch/);
  git(publishedRoot, ["reset", "--hard", "--quiet", "HEAD^"]);

  const unauthorizedProtectedPath = published.records.find((item) => !item.contracts.includes("gate6t-trust-successor")).path;
  fs.appendFileSync(path.join(publishedRoot, ...unauthorizedProtectedPath.split("/")), "\n", "utf8");
  git(publishedRoot, ["add", unauthorizedProtectedPath]);
  git(publishedRoot, ["commit", "--quiet", "-m", "tamper unapproved protected object"]);
  expectFailure("unapproved protected change", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /Protected Git object differs/);
  git(publishedRoot, ["reset", "--hard", "--quiet", "HEAD^"]);

  const approvedProtectedPath = published.records.find((item) => item.contracts.includes("gate6t-trust-successor")).path;
  fs.appendFileSync(path.join(publishedRoot, ...approvedProtectedPath.split("/")), "\n", "utf8");
  git(publishedRoot, ["add", approvedProtectedPath]);
  git(publishedRoot, ["commit", "--quiet", "-m", "tamper approved protected successor"]);
  expectFailure("changed approved successor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /does not match the current protected tree/);
  git(publishedRoot, ["reset", "--hard", "--quiet", "HEAD^"]);

  fs.appendFileSync(path.join(publishedRoot, ...FROZEN_EVIDENCE_TRUST_ANCHOR_PATH.split("/")), "\n", "utf8");
  expectFailure("unstaged trust anchor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /trust anchor working bytes differ/);
  git(publishedRoot, ["restore", "--worktree", FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]);
  fs.appendFileSync(path.join(publishedRoot, ...FROZEN_EVIDENCE_TRUST_ANCHOR_PATH.split("/")), "\n", "utf8");
  git(publishedRoot, ["add", FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]);
  git(publishedRoot, ["commit", "--quiet", "-m", "tamper anchor"]);
  expectFailure("committed trust anchor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /trust-anchor SHA-256 mismatch/);
  git(publishedRoot, ["reset", "--hard", "--quiet", "HEAD^"]);
  fs.rmSync(path.join(publishedRoot, ...FROZEN_EVIDENCE_TRUST_ANCHOR_PATH.split("/")));
  git(publishedRoot, ["add", FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]);
  git(publishedRoot, ["commit", "--quiet", "-m", "remove anchor"]);
  expectFailure("missing trust anchor", () => verifyFrozenEvidence({ repositoryRoot: publishedRoot, scope: "all" }), /Missing Git object/);

  process.stdout.write(`${JSON.stringify({
    ok: true,
    schema: "forge.frozen-git-evidence-test-result.v1",
    historicalFiles: actual.fileCount,
    mixedFinalNewlineFiles: mixed,
    windowsCrlfMaterialization: true,
    negativeTests: {
      unstaged: true,
      staged: true,
      untracked: true,
      missingObject: true,
      incorrectRepository: true,
      wrongBranchObject: true,
      wrongVerifiedTree: true,
      executionByteIdentity: true,
      freshPublishedHistory: true,
      trustAnchorTamper: true,
      trustSuccessorTamper: true,
      unapprovedProtectedChange: true,
      changedApprovedSuccessor: true,
      missingTrustAnchor: true,
    },
  })}\n`);
} finally {
  const resolved = path.resolve(temporaryRoot);
  if (!resolved.startsWith(path.resolve(os.tmpdir())) || !path.basename(resolved).startsWith("forge-frozen-evidence-test-")) {
    throw new Error(`Unsafe temporary cleanup target: ${resolved}`);
  }
  fs.rmSync(resolved, { recursive: true, force: true });
  const publishedResolved = path.resolve(publishedRoot);
  if (!publishedResolved.startsWith(path.resolve(os.tmpdir())) || !path.basename(publishedResolved).startsWith("forge-frozen-evidence-published-test-")) {
    throw new Error(`Unsafe published-history cleanup target: ${publishedResolved}`);
  }
  fs.rmSync(publishedResolved, { recursive: true, force: true });
}
