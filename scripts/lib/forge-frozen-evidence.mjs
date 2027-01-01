import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

export const CERTIFIED_SOURCE_COMMIT = "87524f872e76f24de631d1cbf58580674c9df2a9";
export const CERTIFIED_SOURCE_TREE = "85816e221aa31e05f2ce634a5ee785ae00db20f5";
export const FROZEN_EVIDENCE_TRUST_ANCHOR_PATH = "docs/database/baseline/v1-gate6b/frozen-evidence-trust-anchor.v1.json";
export const FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256 = "fca1dbd9f8d582db01a3cd03720b8feffb75ec243340f042b9df08adbb41ebcb";
export const GATE6T_FROZEN_SUCCESSOR_PATH = "docs/database/baseline/v1-gate6t/frozen-evidence-successor.v1.json";
export const GATE6T_FROZEN_SUCCESSOR_SHA256 = "a78a66f7495958c172b477391507af643539af80dc184b87794e2ceaf62df838";
export const GATE6H_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-gate6h/successor-contract.v1.json";
export const GATE6H_SUCCESSOR_CONTRACT_SHA256 = "a424d05912c808467dd13957d0690d3f95a3f11cafe0089bcd7f87712cc8fd32";
export const GATE6O_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-gate6o/successor-contract.v1.json";
export const GATE6O_SUCCESSOR_CONTRACT_SHA256 = "6faf15bd24a3b9b398ffd42027bdb7a993fdc51f40cfc46b084018ecbda2c87e";
export const GATE6P_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-gate6p/successor-contract.v1.json";
export const GATE6P_SUCCESSOR_CONTRACT_SHA256 = "dc27fb7a84a6cbeb44bc9af91f1db51a6c82ff6fa7db32863a6f32e9c2963219";
export const RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-recording-authority/successor-contract.v1.json";
export const RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 = "0f43b227ad3714c33afc80fef9907a8a7fcb5a2ce69d851f28312c06c44fa74f";
export const HAMMER_H2C_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-h2c/successor-contract.v1.json";
export const HAMMER_H2C_SUCCESSOR_CONTRACT_SHA256 = "945872c2516e433e0526f08c4ca531f4b3bb46fbb5806c501166a21b11781e17";
export const HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-first-transcription/successor-contract.v1.json";
export const HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256 = "8836c293a402affb79c0b435d7f702b7bccd5a9d256ecd8f4474dd9ab526f255";
export const HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-scoped-live-funding/successor-contract.v1.json";
export const HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_SHA256 = "9a06c5a28f0de670bd87864d67086b18acefb82d891a7b18c6f85ad247926a21";
export const HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-trigger-acl-hardening/successor-contract.v1.json";
export const HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_SHA256 = "9cd5212ea429b6b55d2ad742b3cd3417030c67dc6967dfc519af7931c73c8311";
export const HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-brad-first-transcription-authority/successor-contract.v1.json";
export const HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 = "27a269acb97d9394a3609b077cbdf4411d6babec4f52a583a806970c5c159783";
export const HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-owner-funded-first-transcription/successor-contract.v1.json";
export const HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256 = "0c464bfdc7ad2bc819d728fc94f4c14b3ee0e44c25d2f304faae65b364d85f68";
export const HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-owner-sponsorship-reservation-compatibility/successor-contract.v1.json";
export const HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_SHA256 = "ff4012911ef8e683309a80959b6351d3104659712ea000e1d7556b7e078fa0b5";
export const HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-owner-sponsorship-authority-renewal/successor-contract.v1.json";
export const HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_SHA256 = "c17ef0d9ba26b62764da6a782d9031e2c95c86d0b0271387168ed653f864eb88";
export const ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-account-admission-authority/successor-contract.v1.json";
export const ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 = "83b76055a3b6d8f945aa1ee59263984f749df848187264e6376d345c7a1c1859";
export const BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-beta-invitation-provisioning/successor-contract.v1.json";
export const BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_SHA256 = "88353a9b0afe6a0f3013c8fcc8f3b3691236c5be69d345c94c39800cc072859b";
export const INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-inactive-admission-enforcement/successor-contract.v1.json";
export const INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_SHA256 = "fdaae03acbd8f9048f019d46336602433908e5791963ea46729debdb097e86fc";
export const ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-account-admission-activation-preparation/successor-contract.v1.json";
export const ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_SHA256 = "7b24841db08a09a8156056314c5939884cba82a5c8b256096dd26bfb6223bd24";
export const HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH = "docs/database/baseline/v1-hammer-assemblyai-aggregate-cost-evidence-renewal/successor-contract.v1.json";
export const HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_SHA256 = "b6d77cd567828533caee2ad4ef8204039d430309600b10ea3d2e63d98a2511da";
export const HAMMER_ASSEMBLYAI_AGGREGATE_ENVELOPE_ALIGNMENT_PATH = "supabase/migrations/20261103185024_hammer_assemblyai_aggregate_envelope_alignment.sql";
export const HAMMER_ASSEMBLYAI_AGGREGATE_ENVELOPE_ALIGNMENT_SHA256 = "a155d915aed1c0407754c6e1f14159c3cf6cd953706b5a0bbebf3e2375384aa7";
export const HAMMER_TRANSCRIPTION_INTEGRATED_RECOVERY_PATH = "supabase/migrations/20261103193845_repair_hammer_transcription_integrated_recovery.sql";
export const HAMMER_TRANSCRIPTION_INTEGRATED_RECOVERY_SHA256 = "a7500091e0f2d77c641725c27b2505c688b902e71eaf27dbc742b28cbe3b19b0";
export const SHARED_SPENDING_QUOTE_FINANCIAL_ENVIRONMENT_PATH = "supabase/migrations/20261103234636_repair_shared_spending_quote_financial_environment.sql";
export const SHARED_SPENDING_QUOTE_FINANCIAL_ENVIRONMENT_SHA256 = "9e37ee8a3db64c10613f445cb15be3a22089b7518221e69ff6179d7acd12dd54";
export const HAMMER_AGGREGATE_ATTEMPT_SMALLINT_SIGNATURE_PATH = "supabase/migrations/20261104003358_repair_hammer_aggregate_attempt_smallint_signature.sql";
export const HAMMER_AGGREGATE_ATTEMPT_SMALLINT_SIGNATURE_SHA256 = "c91c26b46f507cd920e1be9e7f9e639b6eba2e157a64d525c64eab71f466478a";
export const OWNER_HEARTH_AGGREGATE_ADMISSION_ENFORCEMENT_PATH = "supabase/migrations/20261104071802_repair_owner_hearth_aggregate_admission_enforcement.sql";
export const OWNER_HEARTH_AGGREGATE_ADMISSION_ENFORCEMENT_SHA256 = "8203199edd0a9b87efd390e3eec64f569f19626715d9c0fe3b8fd7e18f2af9e3";
export const PROVIDER_REQUEST_FINANCIAL_ALIGNMENT_PATH = "supabase/migrations/20261104143249_align_provider_requests_and_luna_financial_authority.sql";
export const PROVIDER_REQUEST_FINANCIAL_ALIGNMENT_SHA256 = "11fe8d8dbc08189c06887f1d14ff423f08b71704cdb85460158adde5752e76d4";
export const HAMMER_CANARY_RENEWAL_TOOLING_COMPATIBILITY_PATH = "supabase/migrations/20261104212918_hammer_canary_renewal_tooling_compatibility.sql";
export const HAMMER_CANARY_RENEWAL_TOOLING_COMPATIBILITY_SHA256 = "1addbe643cd6a7543615c9e6a3f0b4952edc5ffc7a3a5ea72de3abfcbdb07631";
export const SCALABLE_FORGE_FINANCIAL_ADMISSION_PATH = "supabase/migrations/20261105025313_scalable_forge_financial_admission.sql";
export const SCALABLE_FORGE_FINANCIAL_ADMISSION_SHA256 = "838f14fdd5801bcb842fa628a8ca80700bd20bda201569faa56e9b3fa2d2d24a";
export const STORAGE_HISTORICAL_ACCOUNTING_PATH = "supabase/migrations/20261113175455_storage_historical_accounting.sql";
export const STORAGE_HISTORICAL_ACCOUNTING_SHA256 = "ca369b18b67f6aaa555f17e90dd58a66cee9b2a512b38c2569717c3f0e3bb4fc";
export const STORAGE_HISTORICAL_QUARANTINE_PATH = "supabase/migrations/20261111201029_storage_historical_quarantine.sql";
export const STORAGE_HISTORICAL_QUARANTINE_SHA256 = "98fb99e3b5797d5266efe92d6e6b3cd8cb2e2e436fb4549cfaff1f1aa12563b6";
export const STORAGE_SUBSCRIPTION_LIFECYCLE_PATH = "supabase/migrations/20261111192458_storage_subscription_lifecycle_fencing.sql";
export const STORAGE_SUBSCRIPTION_LIFECYCLE_SHA256 = "8f50f8c3f6e3df22ae835bbf3a3cee0a7fe4cea7ee5449b938721bf15ecbb349";
export const STORAGE_CAPACITY_STATEMENT_PATH = "supabase/migrations/20261111185031_storage_capacity_statement_enforcement.sql";
export const STORAGE_CAPACITY_STATEMENT_SHA256 = "6f857b1cf4c971054cc01d268737496229b516048ed8119deb87d113f0f67080";
export const STORAGE_CAPACITY_AUTHORITY_PATH = "supabase/migrations/20261111180013_storage_capacity_authority.sql";
export const STORAGE_CAPACITY_AUTHORITY_SHA256 = "835312f662e5e2583f478a7b1c4eef9a174ce6b28baf4004c7aa8aed5c8a8d55";
// Exact forward-byte registration only; this does not certify historical upgrade equivalence.
export const TONGS_ATOMIC_SCRIPT_PUBLICATION_PATH = "supabase/migrations/20261210003101_tongs_atomic_script_publication_forward.sql";
export const TONGS_ATOMIC_SCRIPT_PUBLICATION_SHA256 = "96a030a3ec2dbdbca94a58596fa3b03ad1b84b3a5770d5fd15eb85eb44d90025";
export const TONGS_EPISODE_SPLIT_ATOMIC_PUBLICATION_PATH = "supabase/migrations/20261210003434_tongs_episode_split_atomic_publication_forward.sql";
export const TONGS_EPISODE_SPLIT_ATOMIC_PUBLICATION_SHA256 = "1b877534479687054953befc5e353e13dcc297dcc1303ef610a2dfb0292bb3dc";
export const HISTORICAL_MANIFEST_PATH = "docs/database/baseline/v1-gate1/historical-migrations.sha256.json";
export const HISTORICAL_MANIFEST_SHA256 = "66a094037af456e95b34ec0ca3fb18bcc791d296fa6c2619af9639a87f7d7f40";

const canonicalFiles = [
  [HISTORICAL_MANIFEST_PATH, HISTORICAL_MANIFEST_SHA256],
  ["database/canonical-baseline-v1/supabase/migrations/20261021020814_canonical_baseline_v1.sql", "73d2779c406b9428e7fdf189ab7ad084671cf1d03908041dbbe855816556c62e"],
  ["docs/database/baseline/v1-gate3/canonical-baseline-v1.manifest.json", "f0eaf080270dde1df59a77fb075f8e363d06ad46a67c0b12dcb84220c258f4c3"],
  ["docs/database/baseline/v1-gate3/canonical-application-catalog-fingerprint.json", "abeb5876b1acf0b23d6be8594c788e1fe700fe5c1abe44755ea1cf431c2ca3d7"],
  ["docs/database/baseline/v1-gate3/wrappers-extension-compatibility.json", "8b82e58a85b835641c42738a51e695b05b4c7871ae922a48dd192dca303defc1"],
];

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const normalizePath = (value) => value.replaceAll("\\", "/");

function git(repositoryRoot, args, options = {}) {
  return execFileSync("git", ["-C", repositoryRoot, ...args], {
    encoding: options.encoding ?? "utf8",
    maxBuffer: options.maxBuffer ?? 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
function resolveCommit(repositoryRoot, value, label) {
  try {
    return git(repositoryRoot, ["rev-parse", "--verify", `${value}^{commit}`]).trim();
  } catch {
    throw new Error(`${label} does not resolve to one commit: ${value}`);
  }
}

function readTree(repositoryRoot, commit) {
  const output = git(repositoryRoot, ["ls-tree", "-r", "-z", "--full-tree", commit], { encoding: "buffer" });
  const entries = new Map();
  for (const record of output.toString("utf8").split("\0")) {
    if (!record) continue;
    const match = /^(\d+) ([^ ]+) ([0-9a-f]+)\t(.+)$/.exec(record);
    if (!match) throw new Error(`Unexpected git ls-tree record: ${record}`);
    const item = { mode: match[1], type: match[2], oid: match[3], path: match[4] };
    if (entries.has(item.path)) throw new Error(`Ambiguous Git tree path: ${item.path}`);
    entries.set(item.path, item);
  }
  return entries;
}

function readBlobs(repositoryRoot, commit, paths) {
  const input = `${paths.map((item) => `${commit}:${item}`).join("\n")}\n`;
  const child = spawnSync("git", ["-C", repositoryRoot, "cat-file", "--batch"], {
    input,
    encoding: null,
    maxBuffer: 256 * 1024 * 1024,
  });
  if (child.status !== 0) throw new Error(`git cat-file failed: ${child.stderr?.toString("utf8").trim()}`);
  const blobs = new Map();
  let offset = 0;
  for (const relativePath of paths) {
    const newline = child.stdout.indexOf(10, offset);
    if (newline < 0) throw new Error(`Missing Git object header for ${relativePath}`);
    const header = child.stdout.subarray(offset, newline).toString("utf8");
    if (header.endsWith(" missing")) throw new Error(`Missing Git object for ${relativePath}`);
    const parts = header.split(" ");
    if (parts[1] !== "blob") throw new Error(`Protected object is not a blob: ${relativePath}`);
    const size = Number(parts[2]);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error(`Invalid Git blob size for ${relativePath}`);
    const start = newline + 1;
    const end = start + size;
    if (child.stdout[end] !== 10) throw new Error(`Malformed Git batch output for ${relativePath}`);
    blobs.set(relativePath, Buffer.from(child.stdout.subarray(start, end)));
    offset = end + 1;
  }
  return blobs;
}

function parseJsonBlob(blobs, relativePath, schema) {
  const bytes = blobs.get(relativePath);
  if (!bytes) throw new Error(`Frozen JSON blob is unavailable: ${relativePath}`);
  const value = JSON.parse(bytes.toString("utf8"));
  if (schema && value.schema !== schema) throw new Error(`Unexpected schema in ${relativePath}`);
  return value;
}

function assertCurrentRepository(repositoryRoot, verifiedTree) {
  const root = path.resolve(repositoryRoot);
  const actualRoot = path.resolve(git(root, ["rev-parse", "--show-toplevel"]).trim());
  if (actualRoot.toLowerCase() !== root.toLowerCase()) throw new Error(`Repository root mismatch: expected ${root}; found ${actualRoot}`);
  const head = resolveCommit(root, "HEAD", "HEAD");
  const verified = resolveCommit(root, verifiedTree, "Verified tree");
  if (verified !== head) throw new Error(`Verified tree must be the current HEAD: expected ${head}; found ${verified}`);
  return { root, head };
}

function validateTrustAnchor(anchor) {
  if (anchor.schema !== "forge.frozen-evidence-trust-anchor.v1") throw new Error("Frozen evidence trust anchor has an unexpected schema.");
  if (anchor.repository !== "JosephSCH0157/nursery") throw new Error("Frozen evidence trust anchor has an unexpected repository identity.");
  if (anchor.certifiedSourceCommit !== CERTIFIED_SOURCE_COMMIT || anchor.certifiedSourceTree !== CERTIFIED_SOURCE_TREE) {
    throw new Error("Frozen evidence trust anchor has an unexpected certified source identity.");
  }
  if (anchor.fileCount !== 451 || !Array.isArray(anchor.files) || anchor.files.length !== anchor.fileCount) {
    throw new Error("Frozen evidence trust anchor is missing the complete 451-file contract.");
  }
  const allowedScopes = new Set(["historical", "canonical", "pre-slice", "gate5d"]);
  const paths = new Set();
  let previous = "";
  for (const item of anchor.files) {
    const normalized = normalizePath(item.path ?? "");
    if (!normalized || normalized !== item.path || path.posix.isAbsolute(normalized) || normalized.split("/").includes("..")) {
      throw new Error(`Frozen evidence trust anchor contains an unsafe path: ${item.path}`);
    }
    if (paths.has(normalized) || (previous && previous.localeCompare(normalized) >= 0)) {
      throw new Error(`Frozen evidence trust anchor paths are duplicated or unsorted: ${normalized}`);
    }
    if (!/^(100644|100755)$/.test(item.mode) || !/^[0-9a-f]{40}$/.test(item.oid) || !/^[0-9a-f]{64}$/.test(item.blobSha256)) {
      throw new Error(`Frozen evidence trust anchor has invalid object identity: ${normalized}`);
    }
    if (item.expectedSha256 !== null && !/^[0-9a-f]{64}$/.test(item.expectedSha256)) {
      throw new Error(`Frozen evidence trust anchor has an invalid legacy hash: ${normalized}`);
    }
    if (!Array.isArray(item.contracts) || !item.contracts.length || !Array.isArray(item.scopes) || !item.scopes.length || item.scopes.some((scope) => !allowedScopes.has(scope))) {
      throw new Error(`Frozen evidence trust anchor has an incomplete contract classification: ${normalized}`);
    }
    paths.add(normalized);
    previous = normalized;
  }
  const expectedScopeKeys = ["all", "canonical", "gate5d", "historical", "pre-slice"];
  if (!anchor.protectedRootsByScope || Object.keys(anchor.protectedRootsByScope).sort().join("\n") !== expectedScopeKeys.join("\n")) {
    throw new Error("Frozen evidence trust anchor has incomplete protected-root scopes.");
  }
  const expectedAllRoots = [
    "database/canonical-baseline-v1",
    "database/historical-pre-slice-a-v1",
    "docs/database/baseline/v1-gate3",
    "docs/database/reconciliation/slice-a/original",
    "supabase/migrations",
  ];
  if (anchor.protectedRootsByScope.all.join("\n") !== expectedAllRoots.join("\n")) {
    throw new Error("Frozen evidence trust anchor has an unexpected protected-root contract.");
  }
  for (const scope of expectedScopeKeys) {
    const roots = anchor.protectedRootsByScope[scope];
    if (!Array.isArray(roots) || new Set(roots).size !== roots.length || roots.some((root) => !expectedAllRoots.includes(root))) {
      throw new Error(`Frozen evidence trust anchor has invalid protected roots for scope: ${scope}`);
    }
  }
  if (!anchor.allowedTrackedPathsByRoot || typeof anchor.allowedTrackedPathsByRoot !== "object") {
    throw new Error("Frozen evidence trust anchor omits protected-root path membership.");
  }
  if (Object.keys(anchor.allowedTrackedPathsByRoot).sort().join("\n") !== [...expectedAllRoots].sort().join("\n")) {
    throw new Error("Frozen evidence trust anchor has unexpected protected-root membership keys.");
  }
  for (const protectedRoot of expectedAllRoots) {
    const allowed = anchor.allowedTrackedPathsByRoot[protectedRoot];
    if (!Array.isArray(allowed) || !allowed.length || new Set(allowed).size !== allowed.length) {
      throw new Error(`Frozen evidence trust anchor has incomplete tracked membership for: ${protectedRoot}`);
    }
    const sorted = [...allowed].sort();
    if (allowed.some((item, index) => item !== sorted[index] || !(item === protectedRoot || item.startsWith(`${protectedRoot}/`)))) {
      throw new Error(`Frozen evidence trust anchor has invalid tracked membership for: ${protectedRoot}`);
    }
  }
  for (const protectedPath of paths) {
    const root = expectedAllRoots.find((candidate) => protectedPath === candidate || protectedPath.startsWith(`${candidate}/`));
    if (root && !anchor.allowedTrackedPathsByRoot[root].includes(protectedPath)) {
      throw new Error(`Frozen evidence trust anchor omits protected path membership: ${protectedPath}`);
    }
  }
  return anchor;
}

function checkTrustAnchorCheckout(root, headTree, bytes) {
  const entry = headTree.get(FROZEN_EVIDENCE_TRUST_ANCHOR_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Frozen evidence trust anchor is missing or has an unsupported mode.");
  checkAttributes(root, [FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]);
  const target = path.join(root, ...FROZEN_EVIDENCE_TRUST_ANCHOR_PATH.split("/"));
  const workingPath = fs.lstatSync(target);
  if (!workingPath.isFile() || workingPath.isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Frozen evidence trust anchor working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Frozen evidence trust anchor staged content differs from HEAD.");
}

function loadTrustAnchor(root, head, expectedSha256 = FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256) {
  if (expectedSha256 !== FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256) throw new Error("Unapproved frozen evidence trust-anchor commitment.");
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [FROZEN_EVIDENCE_TRUST_ANCHOR_PATH]).get(FROZEN_EVIDENCE_TRUST_ANCHOR_PATH);
  if (!bytes || sha256(bytes) !== expectedSha256) throw new Error("Frozen evidence trust-anchor SHA-256 mismatch.");
  checkTrustAnchorCheckout(root, headTree, bytes);
  return validateTrustAnchor(JSON.parse(bytes.toString("utf8")));
}

function loadGate6TFrozenSuccessor(root, head, anchor, expectedSha256 = GATE6T_FROZEN_SUCCESSOR_SHA256) {
  if (expectedSha256 !== GATE6T_FROZEN_SUCCESSOR_SHA256) throw new Error("Unapproved Gate 6T frozen-evidence successor commitment.");
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [GATE6T_FROZEN_SUCCESSOR_PATH]).get(GATE6T_FROZEN_SUCCESSOR_PATH);
  if (!bytes || sha256(bytes) !== expectedSha256) throw new Error("Gate 6T frozen-evidence successor SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  if (contract.schema !== "forge.gate6t-frozen-evidence-successor.v1" || contract.repository !== "JosephSCH0157/nursery") {
    throw new Error("Gate 6T frozen-evidence successor has an unexpected identity.");
  }
  if (contract.predecessor?.path !== FROZEN_EVIDENCE_TRUST_ANCHOR_PATH ||
      contract.predecessor?.sha256 !== FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256 ||
      contract.authorizedSource?.commit !== "5316868a9148b89847c3289fc2acc5353642d4c4" ||
      contract.authorizedSource?.tree !== "036742b686befbdce218f27c90f3b4c78e916593" ||
      contract.rejectAdditionalProtectedChanges !== true ||
      contract.preserveProtectedPathMembership !== true) {
    throw new Error("Gate 6T frozen-evidence successor has an invalid predecessor, source identity, or fail-closed contract.");
  }
  const sourceProbe = spawnSync("git", ["-C", root, "rev-parse", "--verify", `${contract.authorizedSource.commit}^{commit}`], {
    encoding: "utf8",
  });
  const source = sourceProbe.status === 0 ? sourceProbe.stdout.trim() : null;
  if (source && (source !== contract.authorizedSource.commit || git(root, ["rev-parse", `${source}^{tree}`]).trim() !== contract.authorizedSource.tree)) {
    throw new Error("Gate 6T frozen-evidence successor authorized source identity differs.");
  }
  if (!Array.isArray(contract.protectedChanges) || contract.protectedChanges.length !== 8) {
    throw new Error("Gate 6T frozen-evidence successor must authorize exactly eight protected changes.");
  }
  const anchorFiles = new Map(anchor.files.map((item) => [item.path, item]));
  const sourceTree = source ? readTree(root, source) : null;
  const sourceBlobs = source ? readBlobs(root, source, contract.protectedChanges.map((item) => item.path)) : null;
  const changes = new Map();
  let previous = "";
  for (const item of contract.protectedChanges) {
    const normalized = normalizePath(item.path ?? "");
    if (!normalized || normalized !== item.path || path.posix.isAbsolute(normalized) || normalized.split("/").includes("..") ||
        (previous && previous.localeCompare(normalized) >= 0) || changes.has(normalized)) {
      throw new Error(`Gate 6T frozen-evidence successor contains an unsafe, duplicate, or unsorted path: ${item.path}`);
    }
    if (!/^(100644|100755)$/.test(item.mode ?? "") || !/^[0-9a-f]{40}$/.test(item.predecessorOid ?? "") ||
        !/^[0-9a-f]{40}$/.test(item.successorOid ?? "") || !/^[0-9a-f]{64}$/.test(item.sha256 ?? "")) {
      throw new Error(`Gate 6T frozen-evidence successor has an invalid object identity: ${normalized}`);
    }
    const predecessor = anchorFiles.get(normalized);
    if (!predecessor || predecessor.mode !== item.mode || predecessor.oid !== item.predecessorOid) {
      throw new Error(`Gate 6T frozen-evidence successor does not match its pinned predecessor: ${normalized}`);
    }
    const current = headTree.get(normalized);
    if (!current || current.type !== "blob" || current.mode !== item.mode || current.oid !== item.successorOid) {
      throw new Error(`Gate 6T frozen-evidence successor does not match the current protected tree: ${normalized}`);
    }
    const currentBytes = readBlobs(root, head, [normalized]).get(normalized);
    if (!currentBytes || sha256(currentBytes) !== item.sha256) {
      throw new Error(`Gate 6T frozen-evidence successor SHA-256 differs from the current protected tree: ${normalized}`);
    }
    const successor = sourceTree?.get(normalized);
    if (source && (!successor || successor.type !== "blob" || successor.mode !== item.mode || successor.oid !== item.successorOid ||
        sha256(sourceBlobs.get(normalized)) !== item.sha256)) {
      throw new Error(`Gate 6T frozen-evidence successor does not match its authorized source: ${normalized}`);
    }
    changes.set(normalized, item);
    previous = normalized;
  }
  const entry = headTree.get(GATE6T_FROZEN_SUCCESSOR_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Gate 6T frozen-evidence successor is missing or has an unsupported mode.");
  checkAttributes(root, [GATE6T_FROZEN_SUCCESSOR_PATH]);
  const target = path.join(root, ...GATE6T_FROZEN_SUCCESSOR_PATH.split("/"));
  const workingPath = fs.lstatSync(target);
  if (!workingPath.isFile() || workingPath.isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Gate 6T frozen-evidence successor working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", GATE6T_FROZEN_SUCCESSOR_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Gate 6T frozen-evidence successor staged content differs from HEAD.");
  return { contract, changes };
}

function loadGate6HSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [GATE6H_SUCCESSOR_CONTRACT_PATH]).get(GATE6H_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== GATE6H_SUCCESSOR_CONTRACT_SHA256) throw new Error("Gate 6H successor-contract SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  if (contract.schema !== "forge.gate6h-successor-contract.v1" || contract.repository !== "JosephSCH0157/nursery") {
    throw new Error("Gate 6H successor contract has an unexpected identity.");
  }
  const addition = contract.sharedTailAddition;
  if (addition?.version !== "20261024164519" ||
      addition?.path !== "supabase/migrations/20261024164519_barstock_project_archive_atomic_graduation.sql" ||
      !/^[0-9a-f]{64}$/.test(addition?.sha256 ?? "") ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Gate 6H successor contract has an invalid shared-tail addition.");
  }
  const entry = headTree.get(GATE6H_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Gate 6H successor contract is missing or has an unsupported mode.");
  checkAttributes(root, [GATE6H_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...GATE6H_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Gate 6H successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", GATE6H_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Gate 6H successor-contract staged content differs from HEAD.");
  return contract;
}

function loadGate6OSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [GATE6O_SUCCESSOR_CONTRACT_PATH]).get(GATE6O_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== GATE6O_SUCCESSOR_CONTRACT_SHA256) throw new Error("Gate 6O successor-contract SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  if (contract.schema !== "forge.gate6o-successor-contract.v1" || contract.repository !== "JosephSCH0157/nursery") {
    throw new Error("Gate 6O successor contract has an unexpected identity.");
  }
  const addition = contract.sharedTailAddition;
  if (contract.predecessor?.contractSha256 !== GATE6H_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261025070300" ||
      addition?.path !== "supabase/migrations/20261025070300_tongs_episode_storage_tier_parity.sql" ||
      !/^[0-9a-f]{64}$/.test(addition?.sha256 ?? "") ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Gate 6O successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(GATE6O_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Gate 6O successor contract is missing or has an unsupported mode.");
  checkAttributes(root, [GATE6O_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...GATE6O_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Gate 6O successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", GATE6O_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Gate 6O successor-contract staged content differs from HEAD.");
  return contract;
}

function loadGate6PSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [GATE6P_SUCCESSOR_CONTRACT_PATH]).get(GATE6P_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== GATE6P_SUCCESSOR_CONTRACT_SHA256) throw new Error("Gate 6P successor-contract SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  if (contract.schema !== "forge.gate6p-successor-contract.v1" || contract.repository !== "JosephSCH0157/nursery") {
    throw new Error("Gate 6P successor contract has an unexpected identity.");
  }
  const addition = contract.sharedTailAddition;
  if (contract.predecessor?.contractSha256 !== GATE6O_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261025080943" ||
      addition?.path !== "supabase/migrations/20261025080943_provision_required_storage_buckets.sql" ||
      !/^[0-9a-f]{64}$/.test(addition?.sha256 ?? "") ||
      contract.provisioningSuccessor?.sha256 !== "18722cbd2a747e456b882e5069b05772bc560acf2ee25e42af2d4d4d8c2dd939" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Gate 6P successor contract has an invalid predecessor, provisioning contract, or shared-tail addition.");
  }
  const entry = headTree.get(GATE6P_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Gate 6P successor contract is missing or has an unsupported mode.");
  checkAttributes(root, [GATE6P_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...GATE6P_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Gate 6P successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", GATE6P_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Gate 6P successor-contract staged content differs from HEAD.");
  return contract;
}

function loadRecordingAuthoritySuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH]).get(RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_SHA256) throw new Error("Recording authority successor-contract SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.recording-authority-successor-contract.v1" || contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== GATE6P_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261027030139" ||
      addition?.path !== "supabase/migrations/20261027030139_anvil_recording_authority_repair.sql" ||
      addition?.sha256 !== "876278448329ff5a8900923e309d3489bf7cce590c157526e054ff3433b3c8fa" ||
      contract.catalogSuccessor?.fileSha256 !== "a46bb67287868b8f7f568b75962593cd2b367d5395865d9c63e0870b85e1e5ae" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "38f8a14b90e52ee876e0615084c036d286e0e280832685e07e20dcbabf86ae47" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Recording authority successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Recording authority successor contract is missing or has an unsupported mode.");
  checkAttributes(root, [RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Recording authority successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Recording authority successor-contract staged content differs from HEAD.");
  return contract;
}

function loadHammerH2CSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_H2C_SUCCESSOR_CONTRACT_PATH]).get(HAMMER_H2C_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_H2C_SUCCESSOR_CONTRACT_SHA256) throw new Error("Hammer H2-C successor-contract SHA-256 mismatch.");
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-h2c-successor-contract.v1" || contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== RECORDING_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261028092438" ||
      addition?.path !== "supabase/migrations/20261028092438_hammer_h2c_inactive_assemblyai_transcription.sql" ||
      addition?.sha256 !== "df8988b8bb12e17cc7113d116e3cbc89397b7d9dec6de4c2ec92f979bbf1dcf1" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer H2-C successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_H2C_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") throw new Error("Hammer H2-C successor contract is missing or has an unsupported mode.");
  checkAttributes(root, [HAMMER_H2C_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_H2C_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer H2-C successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_H2C_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) throw new Error("Hammer H2-C successor-contract staged content differs from HEAD.");
  return contract;
}

function loadHammerFirstTranscriptionSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH]).get(HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer first-transcription successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-first-transcription-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_H2C_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261029004958" ||
      addition?.path !== "supabase/migrations/20261029004958_hammer_first_transcription_activation.sql" ||
      addition?.sha256 !== "318c81bf74cef3c3124641b2b9f62c240a55dd4b3d375d5ac61bf1a588659803" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer first-transcription successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer first-transcription successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer first-transcription successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) {
    throw new Error("Hammer first-transcription successor-contract staged content differs from HEAD.");
  }
  return contract;
}

function loadHammerScopedLiveFundingSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH]).get(HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer scoped-Live-funding successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-scoped-live-funding-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261029033827" ||
      addition?.path !== "supabase/migrations/20261029033827_hammer_scoped_live_funding.sql" ||
      addition?.sha256 !== "d395a843a9ab29029404749d187236d3a40efddbf6eb96cd6560c3a46b20f0d2" ||
      contract.catalogSuccessor?.fileSha256 !== "06440d61d53ec3858afa58acddf2808f68514e738fbd59dd3070c17b531e7f51" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "930606ea7dd389ad15c519d1fb9a1b3692c328314c62ae6422af53b9e9430de8" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer scoped-Live-funding successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer scoped-Live-funding successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer scoped-Live-funding successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) {
    throw new Error("Hammer scoped-Live-funding successor-contract staged content differs from HEAD.");
  }
  return contract;
}

function loadHammerTriggerAclHardeningSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH]).get(HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer trigger-ACL-hardening successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-trigger-acl-hardening-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261029110858" ||
      addition?.path !== "supabase/migrations/20261029110858_hammer_trigger_acl_hardening.sql" ||
      addition?.sha256 !== "e28ea66618cb681a06323174f6390cd8eeb7afb1d5c744d9ea6cd12290949a7a" ||
      contract.catalogSuccessor?.fileSha256 !== "a07a57421d39330de31170bc7046e72beb768fc6ef97dbe6350620839934c873" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "47b134565e3c1ef88567dbee027fff6a5a0ab48e9c8126948ccd15ae145d6a0f" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer trigger-ACL-hardening successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer trigger-ACL-hardening successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer trigger-ACL-hardening successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) {
    throw new Error("Hammer trigger-ACL-hardening successor-contract staged content differs from HEAD.");
  }
  return contract;
}

function loadHammerBradFirstTranscriptionAuthoritySuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH]).get(HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer Brad first-transcription-authority successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-brad-first-transcription-authority-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261029154824" ||
      addition?.path !== "supabase/migrations/20261029154824_hammer_brad_first_transcription_authority_bundle.sql" ||
      addition?.sha256 !== "b3699ef0f621f3630671402a278f9b178ebe9c42bdc746d3bf9e3ed8a3ee3850" ||
      contract.catalogSuccessor?.fileSha256 !== "b9838613186b84179892a366c55f10e2fd86938947b5438c3d04dbd966950b4c" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "98c38e44fe029e8143ea37dd0a565fdea37b66b8f515035527a3106067b46b42" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer Brad first-transcription-authority successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer Brad first-transcription-authority successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer Brad first-transcription-authority successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) {
    throw new Error("Hammer Brad first-transcription-authority successor-contract staged content differs from HEAD.");
  }
  return contract;
}

function loadHammerOwnerFundedFirstTranscriptionSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH])
    .get(HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer owner-funded first-transcription successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-owner-funded-first-transcription-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_BRAD_FIRST_TRANSCRIPTION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261029172356" ||
      addition?.path !== "supabase/migrations/20261029172356_hammer_owner_funded_first_transcription.sql" ||
      addition?.sha256 !== "9452f6e722d60c8e440cd432655305156534a09b293d5a37060a105d794a6488" ||
      contract.catalogSuccessor?.fileSha256 !== "33507bfde80c0bd85bcbda7a8d40ab0792c6159748f709d958b33a2a2ebb8bbe" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "da0e5c95d541fc0605b05072bff8d0b16fd8da38a14fe2ac1ac9fd5c83b6c22b" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer owner-funded first-transcription successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer owner-funded first-transcription successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer owner-funded first-transcription successor-contract working bytes differ from HEAD.");
  }
  const index = git(root, ["ls-files", "-s", "--", HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_PATH]).trim();
  const match = /^(\d+) ([0-9a-f]+) 0\t/.exec(index);
  if (!match || match[1] !== entry.mode || match[2] !== entry.oid) {
    throw new Error("Hammer owner-funded first-transcription successor-contract staged content differs from HEAD.");
  }
  return contract;
}

function loadHammerOwnerSponsorshipReservationCompatibilitySuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH])
    .get(HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer owner-sponsorship reservation-compatibility successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-owner-sponsorship-reservation-compatibility-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_OWNER_FUNDED_FIRST_TRANSCRIPTION_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261030090719" ||
      addition?.path !== "supabase/migrations/20261030090719_hammer_owner_sponsorship_reservation_compatibility.sql" ||
      addition?.sha256 !== "de27e8ff38279fdb6c9d33cb45a4cd53d6e5189427fb6aab81ebfd120226b27c" ||
      contract.catalogSuccessor?.fileSha256 !== "e1a023dbfe6ed1959518f0bc243df7d91c7bad430501cb460ddf99536f31dfce" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "91e00c71cbebe39767f490db32c65828b5515d78d27e7ea49894ade359af9ade" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer owner-sponsorship reservation-compatibility successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer owner-sponsorship reservation-compatibility successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer owner-sponsorship reservation-compatibility successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadHammerOwnerSponsorshipAuthorityRenewalSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH])
    .get(HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer owner-sponsorship authority-renewal successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-owner-sponsorship-authority-renewal-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_OWNER_SPONSORSHIP_RESERVATION_COMPATIBILITY_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261030224605" ||
      addition?.path !== "supabase/migrations/20261030224605_hammer_owner_sponsorship_authority_renewal.sql" ||
      addition?.sha256 !== "ae6bbd4c37407ef2c34dd4762827e27c41241c1e8801f328bf2d9aeb6ec330b1" ||
      contract.catalogSuccessor?.fileSha256 !== "95972c1b45e472bbf1e0c04b75f4189a67fc9c523ac7b85352189e4368685053" ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "3cdd35e49204a84556f0c764e50009b56332af87d7c8084e7eb2677ebef46bf4" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer owner-sponsorship authority-renewal successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer owner-sponsorship authority-renewal successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer owner-sponsorship authority-renewal successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadAccountAdmissionAuthoritySuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH])
    .get(ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Account-admission authority successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.account-admission-authority-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== HAMMER_OWNER_SPONSORSHIP_AUTHORITY_RENEWAL_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261031123320" ||
      addition?.path !== "supabase/migrations/20261031123320_forge_beta_admission_foundation.sql" ||
      addition?.sha256 !== "d59bc289ccd2b14f39e811586b9588e3fedc76bcdd9336c318b9c87453689d0d" ||
      contract.catalogSuccessor?.fileSha256 !== "e2a4359335b23f2847a764c1a012fa618f630c9cec4a249965ee855089d8ff8f" ||
      contract.catalogSuccessor?.objectCount !== 16555 ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "dfba269b9c0de143984bb74bb246390ae771ffba7cfe60365cdaf39e93baddd0" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Account-admission authority successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Account-admission authority successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Account-admission authority successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadBetaInvitationProvisioningSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH])
    .get(BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Beta invitation-provisioning successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.beta-invitation-provisioning-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== ACCOUNT_ADMISSION_AUTHORITY_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261101084703" ||
      addition?.path !== "supabase/migrations/20261101084703_forge_beta_invitation_provisioning.sql" ||
      addition?.sha256 !== "12989ba74c00c2bdc8a9d4c5d38ee4e3be3f1f4d23b9b0f8d2a1b145c7b7dbc7" ||
      contract.catalogSuccessor?.fileSha256 !== "53046a8025acc4410c64c23a6b055d72db44cba052dd65d4803dc35a6030e9b8" ||
      contract.catalogSuccessor?.objectCount !== 16605 ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "d5a153d42a9fa0a3f53564dde10dec7388d4d386ebf563c5783645f4c82fb29f" ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Beta invitation-provisioning successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Beta invitation-provisioning successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Beta invitation-provisioning successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadInactiveAdmissionEnforcementSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH])
    .get(INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Inactive admission-enforcement successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.inactive-admission-enforcement-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== BETA_INVITATION_PROVISIONING_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261101201817" ||
      addition?.path !== "supabase/migrations/20261101201817_forge_inactive_admission_enforcement.sql" ||
      addition?.sha256 !== "ed35a3138ba4b15f63a50b5b8e8624ad45dcb9fdd2a6a9d990d52db42017c1bb" ||
      contract.catalogSuccessor?.fileSha256 !== "40f1e1fdaed3aa3420682c7aba84e4d0f85415c40d663157892ff32cf649748a" ||
      contract.catalogSuccessor?.objectCount !== 16612 ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "d66e0ab3440f2ac93dfc1a482510b895a8d494331325656b6577f30c1ec85a64" ||
      contract.inactivityContract?.admissionEnforcementActivated !== false ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Inactive admission-enforcement successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Inactive admission-enforcement successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Inactive admission-enforcement successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadAccountAdmissionActivationPreparationSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH])
    .get(ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Account-admission activation-preparation successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.account-admission-activation-preparation-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== INACTIVE_ADMISSION_ENFORCEMENT_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261102032722" ||
      addition?.path !== "supabase/migrations/20261102032722_forge_admission_activation_preparation.sql" ||
      addition?.sha256 !== "12c3688094eeb00bb294339d6ee738c1b52421cb99204df4af32d92fa3f32cbb" ||
      contract.catalogSuccessor?.fileSha256 !== "bf7ff82d76f30d1eee461b04f41c4ad9c41ab22a9e56636eda37e4d0a9ef3157" ||
      contract.catalogSuccessor?.objectCount !== 16612 ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "6cffa82600d1898621de9abb70000f82b723128de853bbddb6e08b58056ed3a1" ||
      contract.inactivityContract?.admissionEnforcementActivated !== false ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Account-admission activation-preparation successor contract has an invalid predecessor or shared-tail addition.");
  }
  const entry = headTree.get(ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Account-admission activation-preparation successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Account-admission activation-preparation successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function loadHammerAssemblyAiAggregateCostEvidenceRenewalSuccessorContract(root, head) {
  const headTree = readTree(root, head);
  const bytes = readBlobs(root, head, [HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH])
    .get(HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH);
  if (!bytes || sha256(bytes) !== HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_SHA256) {
    throw new Error("Hammer AssemblyAI aggregate-cost evidence-renewal successor-contract SHA-256 mismatch.");
  }
  const contract = JSON.parse(bytes.toString("utf8"));
  const addition = contract.sharedTailAddition;
  if (contract.schema !== "forge.hammer-assemblyai-aggregate-cost-evidence-renewal-successor-contract.v1" ||
      contract.repository !== "JosephSCH0157/nursery" ||
      contract.predecessor?.contractSha256 !== ACCOUNT_ADMISSION_ACTIVATION_PREPARATION_SUCCESSOR_CONTRACT_SHA256 ||
      addition?.version !== "20261103173603" ||
      addition?.path !== "supabase/migrations/20261103173603_hammer_assemblyai_aggregate_cost_evidence_renewal.sql" ||
      addition?.sha256 !== "9ccf6395fe4fcd4959729a6399c3c28196fc14cf2b0bd2ef724ea7c4ad18a18a" ||
      contract.catalogSuccessor?.fileSha256 !== "760c0fff7b78b843dabb9d95fc2076c9a3639bf756c6d0b9215f5857420bd9b1" ||
      contract.catalogSuccessor?.objectCount !== 16614 ||
      contract.catalogSuccessor?.normalizedContractSha256 !== "d38edc659f96b009cbe1ba68ed602b0c3b59d79c6b6138638ff2809bec6e47d5" ||
      contract.inactivityContract?.migrationCreatesAuthorityRows !== 0 ||
      contract.inactivityContract?.freshEvidenceRequired !== true ||
      contract.rejectAdditionalProtectedPathChanges !== true) {
    throw new Error("Hammer AssemblyAI aggregate-cost evidence-renewal successor contract is invalid.");
  }
  const entry = headTree.get(HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH);
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") {
    throw new Error("Hammer AssemblyAI aggregate-cost evidence-renewal successor contract is missing or has an unsupported mode.");
  }
  checkAttributes(root, [HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH]);
  const target = path.join(root, ...HAMMER_ASSEMBLYAI_AGGREGATE_COST_EVIDENCE_RENEWAL_SUCCESSOR_CONTRACT_PATH.split("/"));
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink() || !fs.readFileSync(target).equals(bytes)) {
    throw new Error("Hammer AssemblyAI aggregate-cost evidence-renewal successor-contract working bytes differ from HEAD.");
  }
  return contract;
}

function addFile(files, relativePath, expectedSha256, contract) {
  const normalized = normalizePath(relativePath);
  if (!normalized || path.posix.isAbsolute(normalized) || normalized.split("/").includes("..")) {
    throw new Error(`Unsafe protected path: ${relativePath}`);
  }
  const existing = files.get(normalized);
  if (existing && existing.expectedSha256 && expectedSha256 && existing.expectedSha256 !== expectedSha256) {
    throw new Error(`Conflicting expected hashes for ${normalized}`);
  }
  files.set(normalized, {
    path: normalized,
    expectedSha256: expectedSha256 ?? existing?.expectedSha256 ?? null,
    contracts: [...new Set([...(existing?.contracts ?? []), contract])],
  });
}

function collectContracts(repositoryRoot, head, source, scope) {
  const bootstrapPaths = [
    HISTORICAL_MANIFEST_PATH,
    "docs/database/baseline/v1-gate5b/pre-slice-a-fixture.manifest.json",
    "docs/database/baseline/v1-gate5d/tooling.sha256.json",
  ];
  const sourceBlobs = readBlobs(repositoryRoot, source, bootstrapPaths);
  const historical = parseJsonBlob(sourceBlobs, bootstrapPaths[0], "forge.historical-migration-manifest.v1");
  const preSlice = parseJsonBlob(sourceBlobs, bootstrapPaths[1], "forge.pre-slice-a-schema-fixture-manifest.v1");
  const gate5d = parseJsonBlob(sourceBlobs, bootstrapPaths[2], "forge.gate5d-tooling-manifest.v1");
  const files = new Map();
  const protectedRoots = new Set();

  if (["historical", "canonical", "all"].includes(scope)) {
    protectedRoots.add("supabase/migrations");
    protectedRoots.add("docs/database/reconciliation/slice-a/original");
    addFile(files, HISTORICAL_MANIFEST_PATH, HISTORICAL_MANIFEST_SHA256, "historical-manifest");
    for (const item of historical.migrations) addFile(files, item.path, item.sha256, "historical-migration");
    for (const amendment of historical.approvedHistoricalAmendments) {
      for (const kind of ["amended", "original"]) addFile(files, amendment[kind].path, amendment[kind].sha256, `historical-${kind}`);
    }
  }
  if (["canonical", "all"].includes(scope)) {
    protectedRoots.add("database/canonical-baseline-v1");
    protectedRoots.add("docs/database/baseline/v1-gate3");
    for (const [relativePath, expected] of canonicalFiles) addFile(files, relativePath, expected, "canonical");
  }
  if (["pre-slice", "all"].includes(scope)) {
    protectedRoots.add("database/historical-pre-slice-a-v1");
    addFile(files, bootstrapPaths[1], null, "pre-slice-manifest");
    for (const item of [
      preSlice.fixture,
      preSlice.structuralSource,
      { path: preSlice.hostedCatalogEvidence.queryPath, sha256: preSlice.hostedCatalogEvidence.querySha256 },
      { path: preSlice.hostedCatalogEvidence.fingerprintPath, sha256: preSlice.hostedCatalogEvidence.fingerprintFileSha256 },
      { path: preSlice.referenceData.allowlistPath, sha256: preSlice.referenceData.allowlistSha256 },
      { path: preSlice.referenceData.hostedVerificationQuery, sha256: preSlice.referenceData.hostedVerificationQuerySha256 },
    ]) addFile(files, item.path, item.sha256, "pre-slice");
    for (const [version, expected] of Object.entries(preSlice.pendingMigrationHashes)) {
      const matches = [...readTree(repositoryRoot, head).keys()].filter((item) => item.startsWith(`supabase/migrations/${version}_`) && item.endsWith(".sql"));
      if (matches.length !== 1) throw new Error(`Expected one pending migration for ${version}; found ${matches.length}`);
      addFile(files, matches[0], expected, "pre-slice-pending");
    }
  }
  if (["gate5d", "all"].includes(scope)) {
    addFile(files, bootstrapPaths[2], null, "gate5d-manifest");
    for (const item of gate5d.files) addFile(files, item.path, item.sha256, "gate5d");
  }
  if (!files.size) throw new Error(`Unknown frozen-evidence scope: ${scope}`);
  return { files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)), protectedRoots: [...protectedRoots], historical };
}

function classifyLegacyExpected(bytes, expected) {
  if (!expected) return "unrecorded";
  if (sha256(bytes) === expected) return "git-blob";
  const fullCrlf = Buffer.from(bytes.toString("utf8").replace(/(?<!\r)\n/g, "\r\n"), "utf8");
  if (sha256(fullCrlf) === expected) return "full-crlf-checkout";
  if (bytes.length && bytes.at(-1) === 10 && bytes.at(-2) !== 13) {
    const finalCrlf = Buffer.concat([bytes.subarray(0, -1), Buffer.from("\r\n")]);
    if (sha256(finalCrlf) === expected) return "final-crlf-checkout";
  }
  return "unexplained";
}

function parseNulList(buffer) {
  return buffer.toString("utf8").split("\0").filter(Boolean).map(normalizePath);
}

function assertRepository(repositoryRoot, verifiedTree, certifiedSourceTree) {
  const { root, head } = assertCurrentRepository(repositoryRoot, verifiedTree);
  const source = resolveCommit(root, certifiedSourceTree, "Certified source tree");
  if (source !== CERTIFIED_SOURCE_COMMIT && certifiedSourceTree === CERTIFIED_SOURCE_COMMIT) {
    throw new Error(`Certified source tree resolved unexpectedly: ${source}`);
  }
  return { root, head, source };
}

function verifyAnchoredFileSet({ root, head, anchor, trustSuccessor, successors, scope, requireExactWorktreeBytes = false }) {
  if (!["historical", "canonical", "pre-slice", "gate5d", "all"].includes(scope)) throw new Error(`Unknown frozen-evidence scope: ${scope}`);
  const files = anchor.files.filter((item) => scope === "all" || item.scopes.includes(scope));
  if (!files.length) throw new Error(`Frozen evidence trust anchor has no records for scope: ${scope}`);
  const protectedRoots = anchor.protectedRootsByScope[scope];
  if (!Array.isArray(protectedRoots)) throw new Error(`Frozen evidence trust anchor omits protected roots for scope: ${scope}`);
  const headTree = readTree(root, head);
  const successorFiles = successors.map((successor) => ({
    path: successor.contract.sharedTailAddition.path,
    expectedSha256: successor.contract.sharedTailAddition.sha256,
    mode: "100644",
    contracts: [`${successor.gate}-shared-tail-successor`],
  }));
  for (const item of files) {
    const current = headTree.get(item.path);
    const authorizedChange = trustSuccessor.changes.get(item.path);
    const expectedMode = authorizedChange?.mode ?? item.mode;
    const expectedOid = authorizedChange?.successorOid ?? item.oid;
    if (!current || current.type !== "blob" || current.mode !== expectedMode || current.oid !== expectedOid) {
      throw new Error(`Protected Git object differs from pinned trust anchor: ${item.path}`);
    }
  }
  for (const protectedRoot of anchor.protectedRootsByScope.all) {
    const approved = [...anchor.allowedTrackedPathsByRoot[protectedRoot]];
    if (!Array.isArray(approved)) throw new Error(`Frozen evidence trust anchor omits tracked paths for protected root: ${protectedRoot}`);
    for (const item of successorFiles) {
      if (item.path === protectedRoot || item.path.startsWith(`${protectedRoot}/`)) approved.push(item.path);
    }
    approved.sort();
    const actual = [...headTree.keys()].filter((item) => item === protectedRoot || item.startsWith(`${protectedRoot}/`)).sort();
    if (actual.length !== approved.length || actual.some((item, index) => item !== approved[index])) {
      throw new Error(`Tracked path membership differs within protected root: ${protectedRoot}`);
    }
  }
  const successorRecords = successorFiles.map((item) => {
    const current = headTree.get(item.path);
    if (!current || current.type !== "blob" || current.mode !== item.mode) throw new Error(`Shared-tail successor object is missing or unsupported: ${item.path}`);
    const bytes = readBlobs(root, head, [item.path]).get(item.path);
    const blobSha256 = sha256(bytes);
    if (blobSha256 !== item.expectedSha256) throw new Error(`Shared-tail successor SHA-256 differs: ${item.path}`);
    return { ...item, oid: current.oid, blobSha256, worktreeSha256: sha256(fs.readFileSync(path.join(root, ...item.path.split("/")))) };
  });
  const paths = files.map((item) => item.path);
  const blobs = readBlobs(root, head, paths);
  const records = files.map((item) => {
    const bytes = blobs.get(item.path);
    const blobSha256 = sha256(bytes);
    const authorizedChange = trustSuccessor.changes.get(item.path);
    const expectedBlobSha256 = authorizedChange?.sha256 ?? item.blobSha256;
    const legacyExpectedSha256 = authorizedChange?.sha256 ?? item.expectedSha256;
    const pinnedExpectedMode = authorizedChange ? "git-blob" : item.expectedMode;
    if (blobSha256 !== expectedBlobSha256) throw new Error(`Protected blob SHA-256 differs from approved trust chain: ${item.path}`);
    const expectedMode = classifyLegacyExpected(bytes, legacyExpectedSha256);
    if (expectedMode !== pinnedExpectedMode || (legacyExpectedSha256 && expectedMode === "unexplained")) {
      throw new Error(`Frozen expected hash classification differs from pinned trust anchor: ${item.path}`);
    }
    const fullPath = path.join(root, ...item.path.split("/"));
    const workingPath = fs.lstatSync(fullPath);
    if (!workingPath.isFile() || workingPath.isSymbolicLink()) throw new Error(`Protected working path is not a regular file: ${item.path}`);
    return {
      path: item.path,
      oid: authorizedChange?.successorOid ?? item.oid,
      blobSha256,
      expectedSha256: legacyExpectedSha256,
      expectedMode,
      worktreeSha256: sha256(fs.readFileSync(fullPath)),
      contracts: authorizedChange ? [...item.contracts, "gate6t-trust-successor"] : item.contracts,
    };
  });
  checkWorktree(root, headTree, [...files, ...successorFiles], protectedRoots);
  const modes = Object.fromEntries([...new Set(records.map((item) => item.expectedMode))].sort().map((mode) => [mode, records.filter((item) => item.expectedMode === mode).length]));
  const worktreeByteDifferences = records.filter((item) => item.worktreeSha256 !== item.blobSha256).length
    + successorRecords.filter((item) => item.worktreeSha256 !== item.blobSha256).length;
  if (requireExactWorktreeBytes && worktreeByteDifferences !== 0) {
    throw new Error(`Protected execution bytes differ from canonical Git blobs for ${worktreeByteDifferences} file(s). Run the frozen-evidence materializer first.`);
  }
  return {
    ok: true,
    schema: "forge.frozen-git-evidence-result.v1",
    repositoryRoot: root,
    verifiedCommit: head,
    certifiedSourceCommit: anchor.certifiedSourceCommit,
    certifiedSourceTree: anchor.certifiedSourceTree,
    trustAnchorPath: FROZEN_EVIDENCE_TRUST_ANCHOR_PATH,
    trustAnchorSha256: FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256,
    trustSuccessorPath: GATE6T_FROZEN_SUCCESSOR_PATH,
    trustSuccessorSha256: GATE6T_FROZEN_SUCCESSOR_SHA256,
    trustSuccessorAuthorizedSourceCommit: trustSuccessor.contract.authorizedSource.commit,
    trustSuccessorAuthorizedSourceTree: trustSuccessor.contract.authorizedSource.tree,
    trustSuccessorProtectedChangeCount: trustSuccessor.changes.size,
    scope,
    fileCount: records.length,
    successorFileCount: successorRecords.length,
    successorContractPath: HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_PATH,
    successorContractSha256: HAMMER_TRIGGER_ACL_HARDENING_SUCCESSOR_CONTRACT_SHA256,
    predecessorSuccessorContractPath: HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_PATH,
    predecessorSuccessorContractSha256: HAMMER_SCOPED_LIVE_FUNDING_SUCCESSOR_CONTRACT_SHA256,
    expectedModes: modes,
    requireExactWorktreeBytes,
    worktreeByteDifferences,
    records,
    successorRecords,
  };
}

function checkAttributes(repositoryRoot, paths) {
  const input = `${paths.join("\n")}\n`;
  const child = spawnSync("git", ["-C", repositoryRoot, "check-attr", "-z", "--stdin", "filter", "working-tree-encoding"], {
    input,
    encoding: null,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (child.status !== 0) throw new Error(`git check-attr failed: ${child.stderr?.toString("utf8").trim()}`);
  const fields = parseNulList(child.stdout);
  for (let index = 0; index < fields.length; index += 3) {
    const [relativePath, attribute, value] = fields.slice(index, index + 3);
    if (value !== "unspecified") throw new Error(`Protected path uses unsupported ${attribute}=${value}: ${relativePath}`);
  }
}

function checkWorktree(repositoryRoot, headTree, files, protectedRoots = []) {
  const paths = files.map((item) => item.path);
  checkAttributes(repositoryRoot, paths);
  const pathInput = `${paths.join("\n")}\n`;
  const cleanHashes = spawnSync("git", ["-C", repositoryRoot, "hash-object", "--stdin-paths"], {
    input: pathInput,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (cleanHashes.status !== 0) throw new Error(`Unable to hash protected working files: ${cleanHashes.stderr.trim()}`);
  const hashes = cleanHashes.stdout.trim().split(/\r?\n/);
  if (hashes.length !== paths.length) throw new Error("Git returned an unexpected number of protected working-file hashes.");
  for (let index = 0; index < paths.length; index += 1) {
    if (hashes[index] !== headTree.get(paths[index]).oid) throw new Error(`Protected working content differs from HEAD: ${paths[index]}`);
  }

  const indexOutput = git(repositoryRoot, ["ls-files", "-s", "-z"], { encoding: "buffer" });
  const indexEntries = new Map();
  for (const record of parseNulList(indexOutput)) {
    const match = /^(\d+) ([0-9a-f]+) (\d+)\t(.+)$/.exec(record);
    if (!match || match[3] !== "0") throw new Error(`Unexpected protected index entry: ${record}`);
    indexEntries.set(match[4], { mode: match[1], oid: match[2] });
  }
  for (const relativePath of paths) {
    const item = indexEntries.get(relativePath);
    const tree = headTree.get(relativePath);
    if (!item || item.oid !== tree.oid || item.mode !== tree.mode) throw new Error(`Protected staged content differs from HEAD: ${relativePath}`);
  }

  const allTracked = parseNulList(git(repositoryRoot, ["ls-files", "-z"], { encoding: "buffer" }));
  const folded = new Map();
  for (const tracked of allTracked) {
    const key = tracked.toLowerCase();
    if (folded.has(key) && folded.get(key) !== tracked && (paths.includes(tracked) || paths.includes(folded.get(key)))) {
      throw new Error(`Case-colliding protected paths: ${folded.get(key)} and ${tracked}`);
    }
    folded.set(key, tracked);
  }
  const protectedFolded = new Map(paths.map((item) => [item.toLowerCase(), item]));
  const untracked = parseNulList(git(repositoryRoot, ["ls-files", "--others", "--exclude-standard", "-z"], { encoding: "buffer" }));
  for (const item of untracked) {
    const collision = protectedFolded.get(item.toLowerCase());
    const protectedRoot = protectedRoots.find((root) => item === root || item.startsWith(`${root}/`));
    if (collision || protectedRoot || paths.some((protectedPath) => item.startsWith(`${protectedPath}/`) || protectedPath.startsWith(`${item}/`))) {
      throw new Error(`Unexpected untracked protected-path collision: ${item}${collision ? ` (${collision})` : ""}`);
    }
  }
}

function verifyFileSet({ root, head, source, files, scope, protectedRoots = [], requireExactWorktreeBytes = false }) {
  const paths = files.map((item) => item.path);
  const headTree = readTree(root, head);
  const sourceTree = readTree(root, source);
  for (const item of files) {
    const current = headTree.get(item.path);
    const certified = sourceTree.get(item.path);
    if (!current || current.type !== "blob" || !["100644", "100755"].includes(current.mode)) throw new Error(`Missing, ambiguous, or unsupported protected Git object: ${item.path}`);
    if (!certified || certified.type !== "blob") throw new Error(`Protected path is absent from the certified source tree: ${item.path}`);
    if (current.oid !== certified.oid || current.mode !== certified.mode) throw new Error(`Protected Git object differs from certified source: ${item.path}`);
  }
  const blobs = readBlobs(root, head, paths);
  const records = files.map((item) => {
    const bytes = blobs.get(item.path);
    const blobSha256 = sha256(bytes);
    const expectedMode = classifyLegacyExpected(bytes, item.expectedSha256);
    if (item.expectedSha256 && expectedMode === "unexplained") throw new Error(`Frozen expected hash has no approved byte relationship to the certified blob: ${item.path}`);
    const fullPath = path.join(root, ...item.path.split("/"));
    const workingPath = fs.lstatSync(fullPath);
    if (!workingPath.isFile() || workingPath.isSymbolicLink()) throw new Error(`Protected working path is not a regular file: ${item.path}`);
    return {
      path: item.path,
      oid: headTree.get(item.path).oid,
      blobSha256,
      expectedSha256: item.expectedSha256,
      expectedMode,
      worktreeSha256: sha256(fs.readFileSync(fullPath)),
      contracts: item.contracts,
    };
  });
  checkWorktree(root, headTree, files, protectedRoots);
  const modes = Object.fromEntries([...new Set(records.map((item) => item.expectedMode))].sort().map((mode) => [mode, records.filter((item) => item.expectedMode === mode).length]));
  const worktreeByteDifferences = records.filter((item) => item.worktreeSha256 !== item.blobSha256).length;
  if (requireExactWorktreeBytes && worktreeByteDifferences !== 0) {
    throw new Error(`Protected execution bytes differ from canonical Git blobs for ${worktreeByteDifferences} file(s). Run the frozen-evidence materializer first.`);
  }
  return {
    ok: true,
    schema: "forge.frozen-git-evidence-result.v1",
    repositoryRoot: root,
    verifiedCommit: head,
    certifiedSourceCommit: source,
    scope,
    fileCount: records.length,
    expectedModes: modes,
    requireExactWorktreeBytes,
    worktreeByteDifferences,
    records,
  };
}

export function verifyFrozenPathSet({ repositoryRoot, files, protectedRoots = [], verifiedTree = "HEAD", certifiedSourceTree, requireExactWorktreeBytes = false } = {}) {
  if (!Array.isArray(files) || !files.length) throw new Error("At least one protected file contract is required.");
  const { root, head, source } = assertRepository(repositoryRoot, verifiedTree, certifiedSourceTree);
  const normalized = files.map((item) => ({
    path: normalizePath(item.path),
    expectedSha256: item.expectedSha256 ?? null,
    contracts: item.contracts ?? ["test-contract"],
  }));
  return verifyFileSet({ root, head, source, files: normalized, scope: "explicit", protectedRoots, requireExactWorktreeBytes });
}

export function verifyFrozenEvidence({
  repositoryRoot,
  scope = "all",
  verifiedTree = "HEAD",
  trustAnchorSha256 = FROZEN_EVIDENCE_TRUST_ANCHOR_SHA256,
  trustSuccessorSha256 = GATE6T_FROZEN_SUCCESSOR_SHA256,
  requireExactWorktreeBytes = false,
} = {}) {
  const { root, head } = assertCurrentRepository(repositoryRoot, verifiedTree);
  const anchor = loadTrustAnchor(root, head, trustAnchorSha256);
  const trustSuccessor = loadGate6TFrozenSuccessor(root, head, anchor, trustSuccessorSha256);
  const gate6h = loadGate6HSuccessorContract(root, head);
  const gate6o = loadGate6OSuccessorContract(root, head);
  const gate6p = loadGate6PSuccessorContract(root, head);
  const recordingAuthority = loadRecordingAuthoritySuccessorContract(root, head);
  const hammerH2C = loadHammerH2CSuccessorContract(root, head);
  const hammerFirstTranscription = loadHammerFirstTranscriptionSuccessorContract(root, head);
  const hammerScopedLiveFunding = loadHammerScopedLiveFundingSuccessorContract(root, head);
  const hammerTriggerAclHardening = loadHammerTriggerAclHardeningSuccessorContract(root, head);
  const hammerBradFirstTranscriptionAuthority = loadHammerBradFirstTranscriptionAuthoritySuccessorContract(root, head);
  const hammerOwnerFundedFirstTranscription = loadHammerOwnerFundedFirstTranscriptionSuccessorContract(root, head);
  const hammerOwnerSponsorshipReservationCompatibility = loadHammerOwnerSponsorshipReservationCompatibilitySuccessorContract(root, head);
  const hammerOwnerSponsorshipAuthorityRenewal = loadHammerOwnerSponsorshipAuthorityRenewalSuccessorContract(root, head);
  const accountAdmissionAuthority = loadAccountAdmissionAuthoritySuccessorContract(root, head);
  const betaInvitationProvisioning = loadBetaInvitationProvisioningSuccessorContract(root, head);
  const inactiveAdmissionEnforcement = loadInactiveAdmissionEnforcementSuccessorContract(root, head);
  const accountAdmissionActivationPreparation = loadAccountAdmissionActivationPreparationSuccessorContract(root, head);
  const hammerAssemblyAiAggregateCostEvidenceRenewal = loadHammerAssemblyAiAggregateCostEvidenceRenewalSuccessorContract(root, head);
  const successors = [
    { gate: "gate6h", contract: gate6h },
    { gate: "gate6o", contract: gate6o },
    { gate: "gate6p", contract: gate6p },
    { gate: "recording-authority", contract: recordingAuthority },
    { gate: "hammer-h2c", contract: hammerH2C },
    { gate: "hammer-first-transcription", contract: hammerFirstTranscription },
    { gate: "hammer-scoped-live-funding", contract: hammerScopedLiveFunding },
    { gate: "hammer-trigger-acl-hardening", contract: hammerTriggerAclHardening },
    { gate: "hammer-brad-first-transcription-authority", contract: hammerBradFirstTranscriptionAuthority },
    { gate: "hammer-owner-funded-first-transcription", contract: hammerOwnerFundedFirstTranscription },
    { gate: "hammer-owner-sponsorship-reservation-compatibility", contract: hammerOwnerSponsorshipReservationCompatibility },
    { gate: "hammer-owner-sponsorship-authority-renewal", contract: hammerOwnerSponsorshipAuthorityRenewal },
    { gate: "account-admission-authority", contract: accountAdmissionAuthority },
    { gate: "beta-invitation-provisioning", contract: betaInvitationProvisioning },
    { gate: "inactive-admission-enforcement", contract: inactiveAdmissionEnforcement },
    { gate: "account-admission-activation-preparation", contract: accountAdmissionActivationPreparation },
    { gate: "hammer-assemblyai-aggregate-cost-evidence-renewal", contract: hammerAssemblyAiAggregateCostEvidenceRenewal },
    {
      gate: "hammer-assemblyai-aggregate-envelope-alignment",
      contract: {
        sharedTailAddition: {
          version: "20261103185024",
          path: HAMMER_ASSEMBLYAI_AGGREGATE_ENVELOPE_ALIGNMENT_PATH,
          sha256: HAMMER_ASSEMBLYAI_AGGREGATE_ENVELOPE_ALIGNMENT_SHA256,
        },
      },
    },
    ...[
      ["hammer-transcription-integrated-recovery", "20261103193845", HAMMER_TRANSCRIPTION_INTEGRATED_RECOVERY_PATH, HAMMER_TRANSCRIPTION_INTEGRATED_RECOVERY_SHA256],
      ["shared-spending-quote-financial-environment", "20261103234636", SHARED_SPENDING_QUOTE_FINANCIAL_ENVIRONMENT_PATH, SHARED_SPENDING_QUOTE_FINANCIAL_ENVIRONMENT_SHA256],
      ["hammer-aggregate-attempt-smallint-signature", "20261104003358", HAMMER_AGGREGATE_ATTEMPT_SMALLINT_SIGNATURE_PATH, HAMMER_AGGREGATE_ATTEMPT_SMALLINT_SIGNATURE_SHA256],
      ["owner-hearth-aggregate-admission-enforcement", "20261104071802", OWNER_HEARTH_AGGREGATE_ADMISSION_ENFORCEMENT_PATH, OWNER_HEARTH_AGGREGATE_ADMISSION_ENFORCEMENT_SHA256],
      ["provider-request-financial-alignment", "20261104143249", PROVIDER_REQUEST_FINANCIAL_ALIGNMENT_PATH, PROVIDER_REQUEST_FINANCIAL_ALIGNMENT_SHA256],
      ["hammer-canary-renewal-tooling-compatibility", "20261104212918", HAMMER_CANARY_RENEWAL_TOOLING_COMPATIBILITY_PATH, HAMMER_CANARY_RENEWAL_TOOLING_COMPATIBILITY_SHA256],
      ["scalable-forge-financial-admission", "20261105025313", SCALABLE_FORGE_FINANCIAL_ADMISSION_PATH, SCALABLE_FORGE_FINANCIAL_ADMISSION_SHA256],
      ["storage-capacity-authority", "20261111180013", STORAGE_CAPACITY_AUTHORITY_PATH, STORAGE_CAPACITY_AUTHORITY_SHA256],
      ["storage-subscription-lifecycle", "20261111192458", STORAGE_SUBSCRIPTION_LIFECYCLE_PATH, STORAGE_SUBSCRIPTION_LIFECYCLE_SHA256],
      ["workpiece-manifest-concurrency", "20261113214832", "supabase/migrations/20261113214832_workpiece_manifest_optimistic_concurrency.sql", "beb2d1dfe797666e8b11c7e62f89ce76450a87520b662100c12b7afb604291f0"],
      ["storage-historical-accounting", "20261113175455", STORAGE_HISTORICAL_ACCOUNTING_PATH, STORAGE_HISTORICAL_ACCOUNTING_SHA256],
      ["storage-historical-quarantine", "20261111201029", STORAGE_HISTORICAL_QUARANTINE_PATH, STORAGE_HISTORICAL_QUARANTINE_SHA256],
      ["storage-capacity-statement", "20261111185031", STORAGE_CAPACITY_STATEMENT_PATH, STORAGE_CAPACITY_STATEMENT_SHA256],
      ["storage-accounting-identity-admission", "20261120161347", "supabase/migrations/20261120161347_storage_accounting_identity_admission.sql", "0b4d5a53bf73ca3f10f1b6dc90ab91ecd74c0e58c6bb0dbf714e7d3814040eda"],
      ["quench-public-execute-convergence", "20261125023622", "supabase/migrations/20261125023622_quench_public_execute_convergence.sql", "89ed0357954f9a23a45dd620a1689bb044a11688419e93cb4703f295b78adde1"],
      ["cleanup-review-bounded-conflicts", "20261203234235", "supabase/migrations/20261203234235_tongs_cleanup_review_bounded_conflicts.sql", "0a731582f7724a8a0c4f85053c17161406cce5222324e0873a115c62353b6d82"],
      ["hearth-stt-upload-object-authority", "20261206050000", "supabase/migrations/20261206050000_hearth_stt_upload_object_authority.sql", "9f1f2b55e12062f02aaca8366e72e1c6a13091100bbbe7be6d02a14d13a203af"],
      ["tongs-authorization-boundary", "20261206100519", "supabase/migrations/20261206100519_tongs_authorization_boundary.sql", "52b1e18d19f544174c06ac9d940f997f665b5ed9213bccf6950c749c20f9ce46"],
      ["tongs-atomic-script-publication", "20261210003101", TONGS_ATOMIC_SCRIPT_PUBLICATION_PATH, TONGS_ATOMIC_SCRIPT_PUBLICATION_SHA256],
      ["tongs-episode-split-atomic-publication", "20261210003434", TONGS_EPISODE_SPLIT_ATOMIC_PUBLICATION_PATH, TONGS_EPISODE_SPLIT_ATOMIC_PUBLICATION_SHA256],
      ["quench-publication-execution-authority", "20261210060536", "supabase/migrations/20261210060536_quench_publication_execution_authority.sql", "9f230c4596584df0223bf588a3653b17782cdfcdabdcc3a5c1b9bd57556e9902"],
      ["anvil-authenticated-pairing-issuance", "20261210061643", "supabase/migrations/20261210061643_anvil_authenticated_pairing_issuance.sql", "568f53423659e83cae674df07738d63ac0852da9043b90669f3420b40c608c52"],
      ["quench-publication-authorization-revision-pins", "20261210065349", "supabase/migrations/20261210065349_quench_publication_authorization_revision_pins.sql", "4d93afada99f31a0608f56d6ac3e9d1f4d0afaf9c47c795366650c90284ade15"],
      ["workspace-authority-write-boundaries", "20261210130545", "supabase/migrations/20261210130545_workspace_authority_write_boundaries.sql", "c61574675272680fc642478777fbcbd220c254bd77cccfe0ac674bf841899821"],
      ["billing-profile-authority", "20261210131217", "supabase/migrations/20261210131217_billing_profile_authority.sql", "4b0492aacead0087c234f89ec3e1abdc75de0885a42432e604702d9129e965b7"],
      ["targeted-financial-enforcement", "20261210182742", "supabase/migrations/20261210182742_targeted_financial_enforcement.sql", "a716db672258c634ba51ab362d483f16f39838899b1bfa96824959836eb70138"],
      ["youtube-publication-worker-trigger", "20261211003902", "supabase/migrations/20261211003902_youtube_publication_worker_trigger.sql", "40c0e91840cb75f9055e2481348a7d3073857e5de944b6d55bc9cbe0990e5e6e"],
      ["workspace-creation-org-authority", "20261211022254", "supabase/migrations/20261211022254_workspace_creation_org_authority.sql", "97e56e9b7c36874b387aa9cd23b5bc5dda5fb4f49008d48895d75b0f44a64c9f"],
      ["entitlement-reads-self-scoped", "20261211023035", "supabase/migrations/20261211023035_entitlement_reads_self_scoped.sql", "eb2111f5ed5dd5d7cbf94860fd151eddacfae634635c030b5c83c9d6afada2b7"],
      ["ai-key-metadata-private-access", "20261211042629", "supabase/migrations/20261211042629_ai_key_metadata_private_access.sql", "ff783960ebdc4d78dff37f517a94bcca18a8b02675a0aa8e8042b14d5bbbb557"],
      ["brand-video-attestation-authority", "20261211044957", "supabase/migrations/20261211044957_brand_video_attestation_authority.sql", "425066daed64c1219682af0920db924644844fa775cac21a0d886005dc502cb7"],
      ["native-media-inspection-admission", "20261211152045", "supabase/migrations/20261211152045_native_media_inspection_admission.sql", "8fb3eee84d47f502750e4f341efcbe1ee517ca6a18a3ae846abfbf502ca4975e"],
      ["daybreak-high-authority", "20261211181514", "supabase/migrations/20261211181514_daybreak_high_authority.sql", "bfb1db0f40e73c29c6a395753a26e1468149180491915c9e9cf79d64fbb53ae5"],
      ["daybreak-remaining-authority", "20261211190213", "supabase/migrations/20261211190213_daybreak_remaining_authority.sql", "3a371d4fdf6deaeb2a21276e4272ce95fa67b401e14c09796b3eed2b664075b8"],
      ["brand-video-inspection-admission", "20261211234322", "supabase/migrations/20261211234322_brand_video_inspection_admission.sql", "a561a6fcdd3b005d0ec645d285d4fc2764e785fe1145a04f510666cf5d81bd6c"],
      ["hammer-retained-take-selection", "20261229180953", "supabase/migrations/20261229180953_hammer_retained_take_selection.sql", "192e92da76432bd347fd364cbdb716ce3e1885b263de81f5c25641c04651aece"],
      ["anvil-asr-reservation-settlement", "20261229193408", "supabase/migrations/20261229193408_anvil_asr_reservation_settlement.sql", "eef141d9b28d586993e5cb0e87862c94db0770c5bbacfcfd4e12ab033d25c2d4"],
      ["canonical-platform-owner-entitlements", "20261230022736", "supabase/migrations/20261230022736_canonical_platform_owner_entitlements.sql", "79513527a8ba8f11afba3c593ca73db3916193155a449e5b714b9c6523b77ce8"],
      ["anvil-customer-accounting", "20261230112521", "supabase/migrations/20261230112521_anvil_customer_accounting.sql", "5af0f120021f4f045575d0bd9c523167d8befa7d6a57b6c1966d8f365a5c4c22"],
      ["henry-operating-authority", "20261231091702", "supabase/migrations/20261231091702_henry_operating_authority.sql", "86115e22917741d99c559edd08652444a3b26ee7f076a931200979c9f137538b"],
      ["henry-model-configuration", "20261231164803", "supabase/migrations/20261231164803_henry_governed_model_configuration.sql", "6fe889161d0ac4c4c62ab135d25805ca58452145bee562bea9d761862b09d04f"],
      ["hammer-editorial-integrity", "20270101041326", "supabase/migrations/20270101041326_hammer_editorial_pointer_integrity.sql", "add273025339de0153c62f88343d638a2f4b47fd5c2f383bf725b9afb4ec73ae"],
      ["hearth-visual-groups", "20270101064809", "supabase/migrations/20270101064809_hearth_visual_group_decisions.sql", "60abb48a1ff4011b46c1090ffa15735461e9b178be2f2cfcd1faf0c4f5866af8"],
      ["tongs-missing-metadata", "20270101113000", "supabase/migrations/20270101113000_tongs_missing_asset_metadata.sql", "e6d1c0f0b27d1c2ea5735382fcc0bc508605bb3d14bdf4da57dd1da72d6c84a3"],
    ].map(([gate, version, path, sha256]) => ({ gate, contract: { sharedTailAddition: { version, path, sha256 } } })),
  ];
  return verifyAnchoredFileSet({ root, head, anchor, trustSuccessor, successors, scope, requireExactWorktreeBytes });
}

export function materializeFrozenEvidence(options = {}) {
  const before = verifyFrozenEvidence(options);
  const blobs = readBlobs(before.repositoryRoot, before.verifiedCommit, before.records.map((item) => item.path));
  let changed = 0;
  for (const item of before.records) {
    const target = path.join(before.repositoryRoot, ...item.path.split("/"));
    const bytes = blobs.get(item.path);
    if (!fs.readFileSync(target).equals(bytes)) {
      fs.writeFileSync(target, bytes, { flag: "w" });
      changed += 1;
    }
  }
  const after = verifyFrozenEvidence({ ...options, requireExactWorktreeBytes: true });
  if (after.worktreeByteDifferences !== 0) throw new Error("Canonical frozen-byte materialization was incomplete.");
  return { ...after, materializedFiles: changed };
}
