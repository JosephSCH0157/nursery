// UNADOPTED PUBLIC PURE CONTRACT PROPOSAL. No IO, main, executor or publication.
import {createHash} from 'node:crypto';
import {types} from 'node:util';
// Implemented from the reviewed 54ffaafdf9f374b2 public proposal. Importing
// this module performs no IO; real access requires the separate runtime gate.
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
export const LATE08_BINDINGS=freeze({
  "annexName": "h444-er1-inspection08-late-metadata-data-annex-20261219-v3.json",
  "annexSha": "1477dd45b4f0f7eb9c106d51949deacd5167437416fa6d9eb5f02f48f7e2b477",
  "operationId": "a3802733-9dea-493b-a2df-c31ea87216a0",
  "attemptOrdinal": 4,
  "inspection": "08",
  "revisionOrdinal": 4,
  "repositoryCandidate": "90143fdb867eb92bfb97f9e9d18eb6c90d514442",
  "standingAuthority": {
    "orderSha256": "33b9dfa4b31ea27aa25dd19259ed45c5e7bf2fbdba0f6a42cff93248154a25ca",
    "sessionSha256": "72846e7adcf5c947ae8f03f5accce0815aaa8db88467d5a676c09aaed2dc1e47",
    "attemptOrdinal": 4,
    "reservationSha256": "69696b101e9069f5eced1249a27fa50471893bbe09bb5535277f690593d61f58",
    "revisionOrdinal": 4,
    "revisionSha256": "ff34a171c87294c04472aa47b6138d253049ebc8358239a055feeb9febc8fbbb",
    "renewalSha256": "262c0e0e67f8a04edf3323eadc41298a6d423931a2f693c1b3eb0f62277008b5"
  },
  "packageSha256": "244902658696092ec5c861eea4675d9caa4abc3af7ded2d0592feb1722afe3f2",
  "sourceBindingSha256": "541c8071fa511904c2313026b7fe154fd029dda8622c5f9a91f8a2dee2f7d6f9",
  "originalWindow": {
    "notBefore": "2026-12-19T21:00:28.759Z",
    "dispatchBefore": "2026-12-19T21:25:28.759Z",
    "expiresAt": "2026-12-19T21:30:28.759Z"
  },
  "context": {
    "accountContextSha256": "9f03b159eef0f4b7516e6827c743560d2400522a7fe4a6aee8c4ac1b390650e1",
    "hostContextSha256": "9e3e957e202fff8fafb7c50e0ee1984d13facc3702f253a2865dc0eea24c4a5e"
  },
  "limits": {
    "workDeadline": "2026-12-20T03:19:40Z",
    "cleanupDeadline": "2026-12-20T04:19:40Z",
    "retentionNotAfter": "2026-12-21T02:23:21.0365844Z",
    "maximumAttempts": 6,
    "consumedGlobalAttempts": 4,
    "remainingAttemptOrdinals": [
      5,
      6
    ],
    "remainingInspectionNames": [
      "09",
      "10"
    ],
    "maximumToolingRevisions": 12,
    "sealedRevisionOrdinal": 4,
    "automaticRetries": 0,
    "hostReserveBytes": 2147483648,
    "maximumAuditWindowMs": 1800000
  },
  "slot": {
    "pendingName": "partial-a3802733-9dea-493b-a2df-c31ea87216a0.h444enc",
    "finalName": "h444-er1-inspection-a3802733-9dea-493b-a2df-c31ea87216a0.h444enc",
    "deviceId": "2491945741",
    "inodeId": "1688849860627766",
    "expectedBytes": "0",
    "expectedLinks": "1",
    "identitySourcePublicRecord": "h444-er1-r4-attempt04-slot-metadata-20261219.json",
    "identitySourceObservedAt": "2026-12-19T21:08:06.951Z",
    "sizeLinkSource": "Reviewed allocation contract plus PARENT_SLOT_PREPARED receipt, not a current slot stat",
    "currentPendingState": "UNOBSERVED",
    "currentFinalState": "UNOBSERVED",
    "readPolicy": "LSTAT_IDENTITY_SIZE_LINKCOUNT_ACL_ONLY_NEVER_OPEN_READ_HASH",
    "deleteAuthorized": false
  },
  "knownPids": [
    74880,
    106516,
    110868,
    129624,
    136096,
    136892,
    150776,
    165652,
    180120,
    181160,
    182456,
    184360,
    184488,
    184532,
    185028,
    186300,
    186664,
    187412,
    189408,
    189464,
    190524,
    190796,
    190956,
    191288,
    191308,
    191640,
    191644,
    191732,
    192100,
    192240,
    192292,
    192408,
    192796,
    193156,
    193200,
    193816,
    194088,
    194604,
    194812,
    195004,
    195036,
    195184,
    195296,
    195396,
    195512,
    195544,
    195556,
    195560,
    197692,
    197868,
    198072
  ],
  "birthAnchors": [
    {
      "pid": 191640,
      "role": "observer",
      "birthAt": "2026-12-19T21:12:51.407504Z",
      "sourcePublicRecord": "h444-er1-r4-attempt04-authentic-reviewer-execution-20261219.json",
      "sourceJsonPath": "$.ready.observerBirthAt",
      "kind": "OBSERVED_CIM_BIRTH_RETAINED_IN_READY"
    }
  ],
  "retainedCloseFactsSha256": "03a4f9a13368e3df2886297f3601153fc33cd82d0121cddc89b3262ac741865d",
  "rootCarrierCopyName": "h444-er1-inspection08-historical-root-carrier-close-copy-20261219.json",
  "rootCarrierCopySha256": "2eec5f9fabf017237bdf08ccddb0838f10d773efce34ae34612e1add116883e3",
  "metadata": [
    {
      "area": "base",
      "name": "autonomous-standing-session.json",
      "rawSha256": "72846e7adcf5c947ae8f03f5accce0815aaa8db88467d5a676c09aaed2dc1e47"
    },
    {
      "area": "base",
      "name": "autonomous-standing-renewal-20261219.json",
      "rawSha256": "262c0e0e67f8a04edf3323eadc41298a6d423931a2f693c1b3eb0f62277008b5"
    },
    {
      "area": "base",
      "name": "autonomous-revision-04-source-bindings.json",
      "rawSha256": "541c8071fa511904c2313026b7fe154fd029dda8622c5f9a91f8a2dee2f7d6f9"
    },
    {
      "area": "base",
      "name": "autonomous-revision-04-package.json",
      "rawSha256": "244902658696092ec5c861eea4675d9caa4abc3af7ded2d0592feb1722afe3f2"
    },
    {
      "area": "base",
      "name": "autonomous-revision-04-independent-code-review.json",
      "rawSha256": "79cb6d2ea64a4ac8734f1f1b8e1acaa04f384030ec5d41666c4c957f1d8606b2"
    },
    {
      "area": "base",
      "name": "autonomous-revision-04.json",
      "rawSha256": "ff34a171c87294c04472aa47b6138d253049ebc8358239a055feeb9febc8fbbb"
    },
    {
      "area": "base",
      "name": "autonomous-attempt-04-reservation.json",
      "rawSha256": "69696b101e9069f5eced1249a27fa50471893bbe09bb5535277f690593d61f58"
    },
    {
      "area": "base",
      "name": "autonomous-attempt-04-precreation-review.json",
      "rawSha256": "9bb41c5f55a66b58a4b3b70b1405b30036c3c3cf2fbf7efcb5c6ad9b51d3f9eb"
    },
    {
      "area": "output",
      "name": "owner-approval.json",
      "rawSha256": "614a1bc8a0f1da10c473f662d3b7c9fdeac540cb98fe5cbc7dafd3f7d2bd628b"
    },
    {
      "area": "output",
      "name": "module-graph-proof.json",
      "rawSha256": "3059c026909cf68500021a8c1e892c7e6864a860410234e3bd0aef8d74432832"
    },
    {
      "area": "output",
      "name": "slot-preparation-packet.json",
      "rawSha256": "d39faf13d00b2ae31d3dea7ca7a16b87a27642008d549b33832f147466bb3ccb"
    },
    {
      "area": "output",
      "name": "custody.json",
      "rawSha256": "109b5bfca389b3972ea25c70fe53d13d212ab2c9b3307431eab47e1343fb3ebc"
    },
    {
      "area": "output",
      "name": "risk-renewal.json",
      "rawSha256": "720a257bcbf72b2d1eec1268a09a27712108faefc94c0e1f18cdfd6ef4bf3274"
    },
    {
      "area": "output",
      "name": "request.json",
      "rawSha256": "8b935af57a0949b0981aa38f1c3b0be530cbd7723889f2de96ed3fe27a2c49f6"
    },
    {
      "area": "output",
      "name": "observer-config.json",
      "rawSha256": "63fffaa6156f6102e792db12411c26d89d34a668c41a9e90206f0fdcab3360b8"
    },
    {
      "area": "output",
      "name": "authentic-reviewer-config.json",
      "rawSha256": "63342f094d764896ea557dee7cb87de161fb19622fe9ccbe1a9c9e7d4d19f7ef"
    },
    {
      "area": "output",
      "name": "publication-slot.json",
      "rawSha256": "1d45fef1a3fc5ac093f8390c13a0e25734f68c519fa5a474ad9fa0c4aaf2f0e6"
    },
    {
      "area": "output",
      "name": "operator-packet-core.json",
      "rawSha256": "bc92c2a19ca8aea3f3fc40a6c3f7b77a37422e54ba1cf24f193aeb2950c3c414"
    },
    {
      "area": "output",
      "name": "operator-packet.json",
      "rawSha256": "71b17dd3f125ff71acd5d1d8fed4df0a2dd38b2f5782b4f0fb4772f5507a7170"
    },
    {
      "area": "output",
      "name": "publisher-config.json",
      "rawSha256": "5a021e10fa24ceb73fb7aec53ddbb273942684ca01a1d339e47ad319e0692793"
    },
    {
      "area": "output",
      "name": "core-independent-review.json",
      "rawSha256": "6afe265ea641e4764ce43846854dc935a18a7a94585c95c2e51d3c5acf18c256"
    },
    {
      "area": "output",
      "name": "prechecked-review.json",
      "rawSha256": "e37926bdb1dab30de417c1f9ea0e774288d46c6a14f3f4c15317960677684656"
    },
    {
      "area": "output",
      "name": "publisher-ready.json",
      "rawSha256": "6c129c991de92305ff4dd2f73732ebfa4ababc3bf54a6b133848291f8aad9470"
    }
  ],
  "unknown": [
    {
      "area": "output",
      "name": "observer-armed.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "observer-ready.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "operator-dispatch-intent.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "parent-waiting.json",
      "readPolicy": "UNADOPTED_PROSPECTIVE_BOUNDED_METADATA_ENVELOPE_READ"
    },
    {
      "area": "output",
      "name": "publisher-refused.json",
      "readPolicy": "UNADOPTED_PROSPECTIVE_BOUNDED_METADATA_ENVELOPE_READ"
    },
    {
      "area": "output",
      "name": "parent-review-rejected.json",
      "readPolicy": "UNADOPTED_PROSPECTIVE_BOUNDED_METADATA_ENVELOPE_READ"
    },
    {
      "area": "output",
      "name": "independent-review.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "independent-review-publication.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "parent-review-accepted.json",
      "readPolicy": "EXACT_ABSENCE_LSTAT_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "launch-binding.json",
      "readPolicy": "EXACT_ABSENCE_LSTAT_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "supervisor-observation.json",
      "readPolicy": "EXACT_ABSENCE_LSTAT_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "operator-disposition.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "retained-inventory-metadata.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "h444-er1-inspection-attempt-a3802733-9dea-493b-a2df-c31ea87216a0.json",
      "readPolicy": "EXACT_ABSENCE_LSTAT_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "base",
      "name": "autonomous-attempt-04-independent-terminal-review.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "base",
      "name": "autonomous-attempt-04-terminal.json",
      "readPolicy": "EXACT_LSTAT_ACL_ONLY_NEVER_OPEN_READ_HASH"
    },
    {
      "area": "output",
      "name": "independent-inspection-observer-hold.json",
      "readPolicy": "UNADOPTED_PROSPECTIVE_BOUNDED_METADATA_ENVELOPE_READ"
    }
  ],
  "producerContracts": [
    {
      "name": "publisher-refused.json",
      "schema": "forge.h444-er1-inspection-publisher-refusal.v1",
      "exactKeys": [
        "schema",
        "status",
        "profile",
        "operationId",
        "observedAt",
        "publisherScenario",
        "reason",
        "armed",
        "waitingReceiptSha256",
        "actualApprovalPublished",
        "actualPublicationReceiptPublished",
        "automaticRetries",
        "authenticInputRead",
        "certified"
      ],
      "reasonCodes": [
        "PRECHECK_OR_FRESH_OBSERVATION_OR_ORIGINAL_DEADLINE_REJECTED"
      ],
      "authorityUse": "GROUPED_CAUSE_ONLY_NOT_NOJOB_OR_EXACT_ASSERTION",
      "rawSha256BeforeObservation": null,
      "maximumBytes": 131072,
      "canonicalSourceContract": {
        "name": "publisher-refused.json",
        "schema": "forge.h444-er1-inspection-publisher-refusal.v1",
        "keys": [
          "schema",
          "status",
          "profile",
          "operationId",
          "observedAt",
          "publisherScenario",
          "reason",
          "armed",
          "waitingReceiptSha256",
          "actualApprovalPublished",
          "actualPublicationReceiptPublished",
          "automaticRetries",
          "authenticInputRead",
          "certified"
        ],
        "reasonAllowlist": [
          "PRECHECK_OR_FRESH_OBSERVATION_OR_ORIGINAL_DEADLINE_REJECTED"
        ],
        "sourcePublishedArmed": true,
        "nullableHashFields": [
          "waitingReceiptSha256"
        ],
        "triStateFields": [
          "actualApprovalPublished",
          "actualPublicationReceiptPublished"
        ]
      }
    },
    {
      "name": "independent-inspection-observer-hold.json",
      "schema": "forge.h444-er1-inspection-metadata-observer-hold.v1",
      "exactKeys": [
        "schema",
        "status",
        "profile",
        "operationId",
        "observedAt",
        "configSha256",
        "operatorPacketSha256",
        "waitingReceiptSha256",
        "reason",
        "helperAudits",
        "acceptedSourceOpened",
        "inventoryContentRead",
        "restored",
        "certified"
      ],
      "reasonCodes": [
        "METADATA_READINESS_OR_CLOSURE_UNVERIFIED"
      ],
      "helperAuditExactKeys": [
        "pid",
        "startedAt",
        "finishedAt",
        "actualClose",
        "code",
        "killRequested",
        "stdoutBytes",
        "stderrBytes"
      ],
      "authorityUse": "GROUPED_CAUSE_AND_ACTUAL_HELPER_FACTS_ONLY_NOT_NOJOB",
      "rawSha256BeforeObservation": null,
      "maximumBytes": 131072,
      "canonicalSourceContract": {
        "name": "independent-inspection-observer-hold.json",
        "schema": "forge.h444-er1-inspection-metadata-observer-hold.v1",
        "keys": [
          "schema",
          "status",
          "profile",
          "operationId",
          "observedAt",
          "configSha256",
          "operatorPacketSha256",
          "waitingReceiptSha256",
          "reason",
          "helperAudits",
          "acceptedSourceOpened",
          "inventoryContentRead",
          "restored",
          "certified"
        ],
        "reasonAllowlist": [
          "METADATA_READINESS_OR_CLOSURE_UNVERIFIED"
        ],
        "nullableHashFields": [
          "operatorPacketSha256",
          "waitingReceiptSha256"
        ],
        "helperAuditKeys": [
          "pid",
          "startedAt",
          "finishedAt",
          "actualClose",
          "code",
          "killRequested",
          "stdoutBytes",
          "stderrBytes"
        ],
        "helperAuditMaximumCount": 64
      }
    },
    {
      "name": "parent-review-rejected.json",
      "schema": "forge.h444-er1-inspection-parent-rejected.v1",
      "exactKeys": [
        "schema",
        "status",
        "profile",
        "operationId",
        "rootPid",
        "parentWaitingAt",
        "waitDeadline",
        "parentRejectedAt",
        "waitingReceiptSha256",
        "packetSha256",
        "precheckedReviewSha256",
        "reviewSha256",
        "publicationReceiptSha256",
        "reason",
        "childStarted",
        "automaticRetries",
        "authenticInputRead",
        "certified"
      ],
      "reasonCodes": [
        "HANDOFF_DEADLINE_REACHED",
        "LIVE_HANDOFF_REJECTED"
      ],
      "childStarted": false,
      "authorityUse": "CASE_BOUND_NOJOB_WITNESS_ONLY_WITH_MATCHING_WAITING_AND_FOUR_EXACT_ABSENCES",
      "rawSha256BeforeObservation": null,
      "maximumBytes": 131072,
      "canonicalSourceContract": {
        "name": "parent-review-rejected.json",
        "schema": "forge.h444-er1-inspection-parent-rejected.v1",
        "keys": [
          "schema",
          "status",
          "profile",
          "operationId",
          "rootPid",
          "parentWaitingAt",
          "waitDeadline",
          "parentRejectedAt",
          "waitingReceiptSha256",
          "packetSha256",
          "precheckedReviewSha256",
          "reviewSha256",
          "publicationReceiptSha256",
          "reason",
          "childStarted",
          "automaticRetries",
          "authenticInputRead",
          "certified"
        ],
        "reasonAllowlist": [
          "HANDOFF_DEADLINE_REACHED",
          "LIVE_HANDOFF_REJECTED"
        ],
        "nullableHashFields": [
          "reviewSha256",
          "publicationReceiptSha256"
        ],
        "childStarted": false
      }
    },
    {
      "name": "parent-waiting.json",
      "schema": "forge.h444-er1-inspection-parent-waiting.v1",
      "exactKeys": [
        "schema",
        "profile",
        "operationId",
        "packetCoreSha256",
        "precheckedReviewSha256",
        "operatorProgramSha256",
        "programClosureSha256",
        "moduleGraphProofSha256",
        "ownerApprovalSha256",
        "slotRecordSha256",
        "outputDirectorySha256",
        "rootPid",
        "parentWaitingAt",
        "waitDeadline",
        "window",
        "packetSha256",
        "automaticRetries",
        "authenticInputRead",
        "certified"
      ],
      "authorityUse": "STRICT_ORIGINAL_WINDOW_PACKET_PRECHECK_ROOT_BINDING_NOT_NOJOB_ALONE",
      "rawSha256BeforeObservation": null,
      "maximumBytes": 131072,
      "canonicalSourceContract": {
        "name": "parent-waiting.json",
        "schema": "forge.h444-er1-inspection-parent-waiting.v1",
        "keys": [
          "schema",
          "profile",
          "operationId",
          "packetCoreSha256",
          "precheckedReviewSha256",
          "operatorProgramSha256",
          "programClosureSha256",
          "moduleGraphProofSha256",
          "ownerApprovalSha256",
          "slotRecordSha256",
          "outputDirectorySha256",
          "rootPid",
          "parentWaitingAt",
          "waitDeadline",
          "window",
          "packetSha256",
          "automaticRetries",
          "authenticInputRead",
          "certified"
        ],
        "historicalDeadlineRule": "min(parentWaitingAt+300000,originalWindow.dispatchBefore)"
      }
    }
  ],
  "noJob": {
    "adopted": false,
    "actualState": "UNVERIFIED",
    "requiredNoJobWitnessName": "parent-review-rejected.json",
    "waitingName": "parent-waiting.json",
    "requiredAbsentNames": [
      "parent-review-accepted.json",
      "launch-binding.json",
      "supervisor-observation.json",
      "h444-er1-inspection-attempt-a3802733-9dea-493b-a2df-c31ea87216a0.json"
    ],
    "operationId": "a3802733-9dea-493b-a2df-c31ea87216a0",
    "profile": "accepted-inspection-standing-v1",
    "rootPid": 198072,
    "operatorPacketRawSha256": "71b17dd3f125ff71acd5d1d8fed4df0a2dd38b2f5782b4f0fb4772f5507a7170",
    "operatorPacketCoreRawSha256": "bc92c2a19ca8aea3f3fc40a6c3f7b77a37422e54ba1cf24f193aeb2950c3c414",
    "precheckedReviewRawSha256": "e37926bdb1dab30de417c1f9ea0e774288d46c6a14f3f4c15317960677684656",
    "ownerApprovalRawSha256": "614a1bc8a0f1da10c473f662d3b7c9fdeac540cb98fe5cbc7dafd3f7d2bd628b",
    "publicationSlotRawSha256": "1d45fef1a3fc5ac093f8390c13a0e25734f68c519fa5a474ad9fa0c4aaf2f0e6",
    "outputDirectorySha256": "f873da5ab6a09a6c6f41242be4eb00cd41d6b6c607050825704e572476281344",
    "operatorProgramSha256": "ce40abdd3c55b76bf812456ec14d5f27886d7353445054772df20de81b6936ad",
    "workerClosureSha256": "a3623d5dcdef38f1c1b2a95c349b41e54f3fd60f9d3143a25600c1ecd60a1b73",
    "moduleGraphSha256": "3059c026909cf68500021a8c1e892c7e6864a860410234e3bd0aef8d74432832",
    "originalWindow": {
      "notBefore": "2026-12-19T21:00:28.759Z",
      "dispatchBefore": "2026-12-19T21:25:28.759Z",
      "expiresAt": "2026-12-19T21:30:28.759Z"
    },
    "matchingRules": [
      "Strict exact producer schemas and data-only descriptors, no extra keys.",
      "NoJob witness childStarted must be false and reason one of HANDOFF_DEADLINE_REACHED or LIVE_HANDOFF_REJECTED.",
      "Both records must match operation/profile/root/packet/prechecked and each other waiting times/raw waiting SHA.",
      "Waiting record must bind unchanged original window and all existing source/owner/slot commitments; canonical core fingerprint is derived from the raw-hash-bound packet, not guessed from a file SHA.",
      "Actual producer times must be within the unchanged original window; late observation time must remain separately recorded.",
      "Parent-review-accepted must be absent: its childStarted:false alone is a prelaunch marker and never sufficient.",
      "All four exact absence checks and actual known actor closure/current identity evidence are required; publisher/observer HOLD messages and pathname absence alone cannot establish NoJob.",
      "If any launch/Job/conflict evidence appears, preserve it and HOLD; do not claim Job0 or read inventory."
    ],
    "freshObservedMetadataHashUse": "New audit-observed hash plus independent producer validation, never mislabeled as a preexisting trusted raw commitment",
    "resultFlagsOnSuccess": {
      "status": "HOLD",
      "timeliness": "LATE",
      "jobLaunched": false,
      "jobZeroVerified": null,
      "certified": false
    },
    "packetCoreFingerprint": null,
    "packetCoreFingerprintState": "UNBOUND_IN_PUBLIC_RECEIPTS_FUTURE_KNOWN_HASH_PACKET_DERIVATION_REQUIRED",
    "historicalDeadlineRule": "min(parentWaitingAt+300000,originalWindow.dispatchBefore)",
    "launchBindingPresenceProvesJob": false
  },
  "sharedHandoffSourceSha256": "6d740c2b0d1ed6dae7d8a27be9237809d9a481e9492b48d60f6525e2cc29c952",
  "coreFingerprintSha256": "b3a6bbea4e0cf56f697b4dc577206d46dc3aa316f7d9068ce7e96170405fce0e",
  "coreFingerprintPublicRecordSha256": "f8fab116af775317b8961a2d8377adc3763a8207fd4198a9053a50057c646e0f"
});
const C=LATE08_BINDINGS;
export const LATE08_LIMITS=freeze({hostReserveBytes:2147483648,maximumAuditWindowMs:1800000,maximumHelperMs:10000,maximumMetadataBytes:1048576,maximumProducerBytes:131072,maximumHelperAudits:64,automaticRetries:0});
const H=b=>createHash('sha256').update(b).digest('hex');
class Hold extends Error{constructor(code){super(code);this.code=code;}}
function need(v,code){if(!v)throw new Hold(code);}
function data(v){let count=0;const active=new Set();function walk(x,depth){need(++count<=30000&&depth<=24,'L08_DATA_BOUND');if(x===null||typeof x==='string'||typeof x==='boolean')return;if(typeof x==='number'){need(Number.isFinite(x),'L08_DATA_NUMBER');return;}need(x&&typeof x==='object'&&!types.isProxy(x),'L08_DATA_OBJECT');need(Array.isArray(x)?Object.getPrototypeOf(x)===Array.prototype:Object.getPrototypeOf(x)===Object.prototype,'L08_DATA_PROTOTYPE');need(!active.has(x),'L08_DATA_CYCLE');active.add(x);const ds=Object.getOwnPropertyDescriptors(x),ks=Reflect.ownKeys(ds);need(ks.every(k=>typeof k==='string'),'L08_DATA_SYMBOL');if(Array.isArray(x)){need(ks.length===x.length+1,'L08_DATA_ARRAY');for(let n=0;n<x.length;n++)need(Object.hasOwn(ds,String(n)),'L08_DATA_ARRAY');}for(const k of ks){const p=ds[k];need(Object.hasOwn(p,'value'),'L08_DATA_ACCESSOR');if(k==='length'&&Array.isArray(x))continue;need(p.enumerable,'L08_DATA_HIDDEN');walk(p.value,depth+1);}active.delete(x);}walk(v,0);return v;}
function exact(v,keys){data(v);need(v&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype,'L08_RECORD');need(JSON.stringify(Object.keys(v).sort())===JSON.stringify([...keys].sort()),'L08_KEYS');}
const same=(a,b,code='L08_BINDING')=>need(JSON.stringify(a)===JSON.stringify(b),code);
const hash=v=>need(typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),'L08_HASH');
const nullableHash=v=>{if(v!==null)hash(v);};
function time(v){need(typeof v==='string','L08_TIME');const m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v);need(m,'L08_TIME');const base=Date.parse(m[1]+'Z');need(Number.isFinite(base)&&new Date(base).toISOString().slice(0,19)===m[1],'L08_TIME');return BigInt(base)*1000000n+BigInt((m[2]??'').padEnd(9,'0'));}
function inside(stamp,w){const n=time(stamp);need(n>=time(w.notBefore)&&n<time(w.expiresAt),'L08_AUDIT_EXPIRED');return n;}
function falseFlags(v,keys){for(const k of keys)need(v[k]===false,'L08_SCOPE_FLAG');}
export function late08CanonicalBytes(v){data(v);return Buffer.from(JSON.stringify(v,null,2)+'\n');}
export const late08ProposalSha256=v=>H(late08CanonicalBytes(v));
function context(v){exact(v,['accountContextSha256','hostContextSha256']);same(v,C.context,'L08_CONTEXT');}
function window(v){exact(v,['notBefore','expiresAt']);const n=time(v.notBefore),e=time(v.expiresAt);need(e>n&&e-n<=1800000000000n,'L08_AUDIT_WINDOW');need(n>time(C.originalWindow.expiresAt),'L08_LATE_WINDOW');need(e<=time(C.limits.cleanupDeadline)&&e<=time(C.limits.retentionNotAfter),'L08_GLOBAL_DEADLINE');}
export function validateLate08ProposalPlan(p,{at}={}){
 exact(p,['schema','operationId','attemptOrdinal','revisionOrdinal','standingAuthority','originalWindow','dataAnnexSha256','recordedAt','auditWindow','context','limits','auditAuthoritySha256','contractSourceSha256','executorBindings','actualAuditWindowIssued','adopted']);
 need(p.schema==='forge.h444-er1.inspection08.late-plan.proposal.v1','L08_SCHEMA');need(p.operationId===C.operationId&&p.attemptOrdinal===4&&p.revisionOrdinal===4,'L08_CASE');same(p.standingAuthority,C.standingAuthority);same(p.originalWindow,C.originalWindow);need(p.dataAnnexSha256===C.annexSha,'L08_ANNEX');context(p.context);same(p.limits,LATE08_LIMITS,'L08_LIMITS');hash(p.auditAuthoritySha256);hash(p.contractSourceSha256);
 exact(p.executorBindings,['executorSourceSha256','nativeHelperSourceSha256','publicationSourceSha256','independentSourceReviewSha256']);Object.values(p.executorBindings).forEach(hash);window(p.auditWindow);need(time(p.recordedAt)>=time(C.originalWindow.expiresAt)&&time(p.recordedAt)<=time(p.auditWindow.notBefore),'L08_PLAN_TIME');inside(at,p.auditWindow);falseFlags(p,['actualAuditWindowIssued','adopted']);return p;
}
function preflight(r,p,at){exact(r,['schema','reviewAgent','reviewedAt','verdict','planSha256','contractSourceSha256','executorBindingsSha256','auditAuthoritySha256','authenticInputRead','certified']);need(r.schema==='forge.h444-er1.inspection08.late-preflight.proposal.v1'&&r.reviewAgent==='/root/final_stage_review'&&r.verdict==='PROPOSED_NAMED_METADATA_AUDIT_REVIEWED','L08_PREFLIGHT');need(r.planSha256===late08ProposalSha256(p)&&r.contractSourceSha256===p.contractSourceSha256&&r.executorBindingsSha256===late08ProposalSha256(p.executorBindings)&&r.auditAuthoritySha256===p.auditAuthoritySha256,'L08_PREFLIGHT_HASH');need(time(r.reviewedAt)>=time(p.recordedAt)&&time(r.reviewedAt)<=time(p.auditWindow.notBefore)&&time(r.reviewedAt)<=time(at),'L08_PREFLIGHT_TIME');falseFlags(r,['authenticInputRead','certified']);}
function attributes(r,{empty=false}={}){need(r.regular===true&&r.reparseFree===true&&r.aclVerified===true&&r.links==='1','L08_PHYSICAL');need(typeof r.deviceId==='string'&&/^\d+$/.test(r.deviceId)&&typeof r.inodeId==='string'&&/^[1-9]\d*$/.test(r.inodeId),'L08_IDENTITY');need(Number.isSafeInteger(r.bytes)&&r.bytes>=0,'L08_SIZE');if(empty)need(r.bytes===0,'L08_SLOT_NONEMPTY');}
function producerMapShape(v){need(v&&typeof v==='object'&&!types.isProxy(v)&&Object.getPrototypeOf(v)===Object.prototype,'L08_PRODUCER_MAP');const ds=Object.getOwnPropertyDescriptors(v);need(Reflect.ownKeys(ds).every(k=>typeof k==='string'&&C.producerContracts.some(x=>x.name===k)),'L08_PRODUCER_NAME');for(const d of Object.values(ds))need(d.enumerable&&Object.hasOwn(d,'value')&&!types.isProxy(d.value)&&Buffer.isBuffer(d.value)&&d.value.length>0&&d.value.length<=131072,'L08_PRODUCER_BYTES');}
function parseProducer(name,bytes,rawSha){need(!types.isProxy(bytes)&&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=131072,'L08_PRODUCER_BYTES');need(H(bytes)===rawSha,'L08_PRODUCER_HASH');const txt=new TextDecoder('utf-8',{fatal:true}).decode(bytes),v=JSON.parse(txt);const def=C.producerContracts.find(x=>x.name===name);need(def,'L08_PRODUCER_NAME');exact(v,def.exactKeys);need(txt===JSON.stringify(v,null,2)+'\n','L08_PRODUCER_FRAMING');need(v.schema===def.schema&&v.profile===C.noJob.profile&&v.operationId===C.operationId,'L08_PRODUCER_CASE');return v;}
function validateDiagnostics(v,name,w,waitingSha){if(name==='publisher-refused.json'){need(v.status==='HOLD'&&v.publisherScenario==='normal'&&v.reason==='PRECHECK_OR_FRESH_OBSERVATION_OR_ORIGINAL_DEADLINE_REJECTED','L08_DIAGNOSTIC');need(v.armed===true&&(v.actualApprovalPublished===null||typeof v.actualApprovalPublished==='boolean')&&(v.actualPublicationReceiptPublished===null||typeof v.actualPublicationReceiptPublished==='boolean'),'L08_DIAGNOSTIC');nullableHash(v.waitingReceiptSha256);if(v.waitingReceiptSha256!==null)need(v.waitingReceiptSha256===waitingSha,'L08_DIAGNOSTIC_WAITING');need(v.automaticRetries===0,'L08_RETRY');falseFlags(v,['authenticInputRead','certified']);}
 if(name==='independent-inspection-observer-hold.json'){need(v.status==='HOLD'&&v.reason==='METADATA_READINESS_OR_CLOSURE_UNVERIFIED','L08_DIAGNOSTIC');need(v.configSha256===C.metadata.find(x=>x.name==='observer-config.json').rawSha256,'L08_DIAGNOSTIC_CONFIG');nullableHash(v.operatorPacketSha256);if(v.operatorPacketSha256!==null)need(v.operatorPacketSha256===C.noJob.operatorPacketRawSha256,'L08_DIAGNOSTIC_PACKET');nullableHash(v.waitingReceiptSha256);if(v.waitingReceiptSha256!==null)need(v.waitingReceiptSha256===waitingSha,'L08_DIAGNOSTIC_WAITING');need(Array.isArray(v.helperAudits)&&v.helperAudits.length<=64,'L08_DIAGNOSTIC');for(const h of v.helperAudits){exact(h,['pid','startedAt','finishedAt','actualClose','code','killRequested','stdoutBytes','stderrBytes']);need(h.pid===null||(Number.isSafeInteger(h.pid)&&h.pid>0),'L08_PID');need(h.actualClose===null||typeof h.actualClose==='boolean','L08_DIAGNOSTIC');need(h.code===null||Number.isInteger(h.code),'L08_DIAGNOSTIC');need(h.killRequested===null||typeof h.killRequested==='boolean','L08_DIAGNOSTIC');need(Number.isSafeInteger(h.stdoutBytes)&&h.stdoutBytes>=0&&Number.isSafeInteger(h.stderrBytes)&&h.stderrBytes>=0,'L08_DIAGNOSTIC');need(time(h.startedAt)>=time(C.originalWindow.notBefore)&&time(h.finishedAt)>=time(h.startedAt)&&time(h.finishedAt)<=time(v.observedAt),'L08_DIAGNOSTIC_HELPER_TIME');need(h.actualClose===true,'L08_DIAGNOSTIC_HELPER_CLOSE_UNRESOLVED');}falseFlags(v,['acceptedSourceOpened','inventoryContentRead','restored','certified']);}
 need(time(v.observedAt)>=time(C.originalWindow.notBefore)&&time(v.observedAt)<time(C.originalWindow.expiresAt),'L08_DIAGNOSTIC_TIME');}
function noJob(producers,o){const w=producers['parent-waiting.json'],r=producers['parent-review-rejected.json'];need(w&&r,'L08_NOJOB_WITNESS');const n=C.noJob;need(w.rootPid===n.rootPid&&r.rootPid===n.rootPid,'L08_NOJOB_ROOT');same(w.window,C.originalWindow,'L08_ORIGINAL_WINDOW');for(const v of [w,r]){need(v.packetSha256===n.operatorPacketRawSha256&&v.precheckedReviewSha256===n.precheckedReviewRawSha256,'L08_NOJOB_PACKET');need(v.automaticRetries===0,'L08_RETRY');falseFlags(v,['authenticInputRead','certified']);}
 const fields={operatorProgramSha256:n.operatorProgramSha256,programClosureSha256:n.workerClosureSha256,moduleGraphProofSha256:n.moduleGraphSha256,ownerApprovalSha256:n.ownerApprovalRawSha256,slotRecordSha256:n.publicationSlotRawSha256,outputDirectorySha256:n.outputDirectorySha256};for(const [k,v]of Object.entries(fields))need(w[k]===v,'L08_NOJOB_BINDING');
 const deriv=o.packetCoreDerivation;exact(deriv,['packetRawSha256','coreFingerprintSha256','algorithmSourceSha256','derivedFromBoundPacket','independentlyVerified']);need(deriv.packetRawSha256===n.operatorPacketRawSha256&&deriv.algorithmSourceSha256===C.sharedHandoffSourceSha256&&deriv.derivedFromBoundPacket===true&&deriv.independentlyVerified===true,'L08_CORE_DERIVATION');hash(deriv.coreFingerprintSha256);need(deriv.coreFingerprintSha256===C.coreFingerprintSha256&&deriv.coreFingerprintSha256!==n.operatorPacketCoreRawSha256&&w.packetCoreSha256===deriv.coreFingerprintSha256,'L08_CORE_RAW_NOT_FINGERPRINT');
 const start=time(w.parentWaitingAt),end=time(w.waitDeadline),cut=time(C.originalWindow.dispatchBefore);need(start>=time(C.originalWindow.notBefore)&&start<cut,'L08_WAIT_TIME');need(end===(start+300000000000n<cut?start+300000000000n:cut),'L08_WAIT_LIMIT');need(r.status==='HOLD'&&r.childStarted===false&&['HANDOFF_DEADLINE_REACHED','LIVE_HANDOFF_REJECTED'].includes(r.reason),'L08_NOJOB_REJECTION');need(r.parentWaitingAt===w.parentWaitingAt&&r.waitDeadline===w.waitDeadline&&r.waitingReceiptSha256===o.producerRawSha256s['parent-waiting.json'],'L08_NOJOB_WAITING_HASH');const rejected=time(r.parentRejectedAt);need(rejected>=start&&rejected<time(C.originalWindow.expiresAt),'L08_REJECTION_TIME');need(r.reason==='HANDOFF_DEADLINE_REACHED'?rejected>=end:rejected<end,'L08_REJECTION_REASON_TIME');nullableHash(r.reviewSha256);nullableHash(r.publicationReceiptSha256);
 for(const name of ['autonomous-attempt-04-independent-terminal-review.json','autonomous-attempt-04-terminal.json'])need(o.unknownMetadata.find(x=>x.name===name)?.state==='ABSENT','L08_CONTROL_RECORD_CONFLICT');for(const name of [...n.requiredAbsentNames,'operator-disposition.json','retained-inventory-metadata.json'])need(o.unknownMetadata.find(x=>x.name===name)?.state==='ABSENT','L08_NOJOB_CONFLICT');need(o.jobState==='NO_JOB_VERIFIED','L08_JOB_UNVERIFIED');}
function inObservation(stamp,o){need(time(stamp)>=time(o.startedAt)&&time(stamp)<=time(o.finishedAt),'L08_OBSERVATION_INTERVAL');}
function observation(o,p,producerBytes,at){exact(o,['schema','operationId','originalWindow','auditWindow','startedAt','finishedAt','context','headroom','protection','metadataRecords','unknownMetadata','processes','ownedCloseEvidence','helperAudits','slot','finalAbsent','packetCoreDerivation','producerRawSha256s','jobState','acceptedSourceOpened','inventoryContentRead','deletionPerformed','certified']);need(o.schema==='forge.h444-er1.inspection08.late-observation.proposal.v1'&&o.operationId===C.operationId,'L08_OBSERVATION');same(o.originalWindow,C.originalWindow);same(o.auditWindow,p.auditWindow);context(o.context);inside(o.startedAt,p.auditWindow);inside(o.finishedAt,p.auditWindow);need(time(o.finishedAt)>=time(o.startedAt)&&time(o.finishedAt)<=time(at),'L08_OBSERVATION_TIME');exact(o.headroom,['reserveBytes','availableBytes','observedAt']);need(o.headroom.reserveBytes===2147483648&&Number.isSafeInteger(o.headroom.availableBytes)&&o.headroom.availableBytes>=2147483648,'L08_HEADROOM');inside(o.headroom.observedAt,p.auditWindow);inObservation(o.headroom.observedAt,o);
 exact(o.protection,['baseAclVerified','outputAclVerified','ownerAndSystemOnly','reparseFree','aclObservationSha256','observedAt']);for(const k of ['baseAclVerified','outputAclVerified','ownerAndSystemOnly','reparseFree'])need(o.protection[k]===true,'L08_CUSTODY');hash(o.protection.aclObservationSha256);inside(o.protection.observedAt,p.auditWindow);inObservation(o.protection.observedAt,o);
 need(Array.isArray(o.metadataRecords)&&o.metadataRecords.length===C.metadata.length,'L08_METADATA_SET');for(let i=0;i<C.metadata.length;i++){const r=o.metadataRecords[i],def=C.metadata[i];exact(r,['area','name','rawSha256','bytes','deviceId','inodeId','links','regular','reparseFree','aclVerified','observedAt']);need(r.area===def.area&&r.name===def.name&&r.rawSha256===def.rawSha256,'L08_METADATA_HASH');attributes(r);need(r.bytes>0&&r.bytes<=1048576,'L08_METADATA_SIZE');inside(r.observedAt,p.auditWindow);inObservation(r.observedAt,o);}
 need(Array.isArray(o.unknownMetadata)&&o.unknownMetadata.length===C.unknown.length,'L08_UNKNOWN_SET');const parsed={};producerMapShape(producerBytes);exact(o.producerRawSha256s,C.producerContracts.map(x=>x.name));for(let i=0;i<C.unknown.length;i++){const r=o.unknownMetadata[i],def=C.unknown[i];exact(r,['area','name','state','readPolicy','rawSha256','bytes','deviceId','inodeId','links','regular','reparseFree','aclVerified','observedAt']);need(r.area===def.area&&r.name===def.name&&['ABSENT','PRESENT'].includes(r.state),'L08_UNKNOWN_NAME');inside(r.observedAt,p.auditWindow);inObservation(r.observedAt,o);const prod=C.producerContracts.some(x=>x.name===r.name);if(r.state==='ABSENT'){need(r.rawSha256===null&&r.bytes===null&&r.deviceId===null&&r.inodeId===null&&r.links===null&&r.regular===null&&r.reparseFree===null&&r.aclVerified===null&&r.readPolicy==='ABSENCE_ONLY','L08_ABSENCE');if(prod)need(o.producerRawSha256s[r.name]===null&&!Object.hasOwn(producerBytes,r.name),'L08_ABSENT_PRODUCER');}else{attributes(r);if(prod){need(r.readPolicy==='STRICT_NAMED_METADATA_ENVELOPE'&&r.bytes<=131072,'L08_PRODUCER_POLICY');hash(r.rawSha256);need(o.producerRawSha256s[r.name]===r.rawSha256&&Object.hasOwn(producerBytes,r.name)&&producerBytes[r.name].length===r.bytes,'L08_PRODUCER_METADATA');parsed[r.name]=parseProducer(r.name,producerBytes[r.name],r.rawSha256);if(!r.name.startsWith('parent-'))validateDiagnostics(parsed[r.name],r.name,p.auditWindow,o.producerRawSha256s['parent-waiting.json']);}else need(r.readPolicy==='ATTRIBUTES_ONLY'&&r.rawSha256===null,'L08_UNKNOWN_NEVER_READ');}}
 exact(o.processes,['requestedPids','exactNamedIdQuery','querySha256','observedAt','rows']);same(o.processes.requestedPids,C.knownPids,'L08_PROCESS_SET');need(o.processes.exactNamedIdQuery===true,'L08_PROCESS_QUERY');hash(o.processes.querySha256);inside(o.processes.observedAt,p.auditWindow);inObservation(o.processes.observedAt,o);need(Array.isArray(o.processes.rows)&&o.processes.rows.length<=C.knownPids.length,'L08_PROCESS_ROWS');const seen=new Set();for(const r of o.processes.rows){exact(r,['pid','birthAt']);need(C.knownPids.includes(r.pid)&&!seen.has(r.pid),'L08_PROCESS_PID');seen.add(r.pid);need(time(r.birthAt)>time(C.originalWindow.expiresAt)&&time(r.birthAt)<=time(o.processes.observedAt),'L08_ORIGINAL_IDENTITY_PRESENT_OR_UNKNOWN');}
 exact(o.ownedCloseEvidence,['retainedCloseFactsSha256','rootCarrierCopySha256','allKnownOwnedHandleClosesVerified','omittedFieldsKeptUnknown']);need(o.ownedCloseEvidence.retainedCloseFactsSha256===C.retainedCloseFactsSha256&&o.ownedCloseEvidence.rootCarrierCopySha256===C.rootCarrierCopySha256&&o.ownedCloseEvidence.allKnownOwnedHandleClosesVerified===true&&o.ownedCloseEvidence.omittedFieldsKeptUnknown===true,'L08_OWNED_CLOSES');
 need(Array.isArray(o.helperAudits)&&o.helperAudits.length>0&&o.helperAudits.length<=64,'L08_HELPERS');for(const h of o.helperAudits){exact(h,['pid','startedAt','finishedAt','actualClose','code','signal','killRequested','stderrBytes','headroomAvailableBytes','reserveBytes']);need(Number.isSafeInteger(h.pid)&&h.pid>0,'L08_PID');inside(h.startedAt,p.auditWindow);inside(h.finishedAt,p.auditWindow);inObservation(h.startedAt,o);inObservation(h.finishedAt,o);need(time(h.finishedAt)>=time(h.startedAt)&&time(h.finishedAt)-time(h.startedAt)<10000000000n,'L08_HELPER_TIME');need(h.actualClose===true&&h.code===0&&h.signal===null&&h.killRequested===false&&h.stderrBytes===0,'L08_HELPER_CLOSE');need(h.reserveBytes===2147483648&&Number.isSafeInteger(h.headroomAvailableBytes)&&h.headroomAvailableBytes>=2147483648,'L08_HEADROOM');need(time(h.finishedAt)<=time(o.finishedAt),'L08_HELPER_TIME');}
 exact(o.slot,['name','deviceId','inodeId','bytes','links','regular','reparseFree','aclVerified','observedAt']);attributes(o.slot,{empty:true});need(o.slot.name===C.slot.pendingName&&o.slot.deviceId===C.slot.deviceId&&o.slot.inodeId===C.slot.inodeId,'L08_SLOT_IDENTITY');inside(o.slot.observedAt,p.auditWindow);inObservation(o.slot.observedAt,o);need(o.finalAbsent===true,'L08_FINAL_PRESENT');falseFlags(o,['acceptedSourceOpened','inventoryContentRead','deletionPerformed','certified']);noJob(parsed,o);return{unknownMetadataPresent:o.unknownMetadata.filter(x=>x.state==='PRESENT'&&x.readPolicy==='ATTRIBUTES_ONLY').map(x=>x.name),distinctPostExpiryPidCount:o.processes.rows.length};}
function review(r,p,pf,o,at){exact(r,['schema','reviewAgent','reviewedAt','verdict','operationId','planSha256','preflightSha256','observationSha256','originalWindow','auditWindow','context','namedMetadataVerified','knownIdentitiesCurrentlyAbsent','actualOwnedClosesVerified','originalEmptySlotVerified','finalAbsentVerified','noJobWitnessVerified','unknownsNotPromoted','originalTimelyClosureVerified','absenceAtOriginalExpiry','certified']);need(r.schema==='forge.h444-er1.inspection08.late-independent-review.proposal.v1'&&r.reviewAgent==='/root/final_stage_review'&&r.verdict==='PROPOSED_LATE_ADMINISTRATIVE_FACTS_VERIFIED'&&r.operationId===C.operationId,'L08_REVIEW');need(r.planSha256===late08ProposalSha256(p)&&r.preflightSha256===late08ProposalSha256(pf)&&r.observationSha256===late08ProposalSha256(o),'L08_REVIEW_HASH');same(r.originalWindow,C.originalWindow);same(r.auditWindow,p.auditWindow);context(r.context);inside(r.reviewedAt,p.auditWindow);need(time(r.reviewedAt)>=time(o.finishedAt)&&time(r.reviewedAt)<=time(at),'L08_REVIEW_TIME');for(const k of ['namedMetadataVerified','knownIdentitiesCurrentlyAbsent','actualOwnedClosesVerified','originalEmptySlotVerified','finalAbsentVerified','noJobWitnessVerified','unknownsNotPromoted'])need(r[k]===true,'L08_REVIEW_CHECK');need(r.originalTimelyClosureVerified===false&&r.absenceAtOriginalExpiry==='UNOBSERVED'&&r.certified===false,'L08_HISTORICAL_UPGRADE');}
export function evaluateLate08ProspectiveGate(input,{at}={}){const base={proposalOnly:true,adopted:false,executionReady:false,authorityGranted:false,auditWindowIssued:false,nextReservationAuthorized:false,sourceEditBarrierLifted:false,status:'HOLD',timeliness:'LATE',operationId:C.operationId,jobLaunched:null,jobZeroVerified:null,originalTimelyClosureCertified:false,absenceAtOriginalExpiry:'UNOBSERVED',certified:false};try{need(input&&typeof input==='object'&&!types.isProxy(input)&&Object.getPrototypeOf(input)===Object.prototype,'L08_INPUT');const ds=Object.getOwnPropertyDescriptors(input);need(JSON.stringify(Reflect.ownKeys(ds).sort())===JSON.stringify(['plan','preflight','observation','independentReview','producerBytes'].sort()),'L08_INPUT');for(const x of Object.values(ds))need(x.enumerable&&Object.hasOwn(x,'value'),'L08_DATA_ACCESSOR');const {plan:p,preflight:pf,observation:o,independentReview:r,producerBytes}=input;validateLate08ProposalPlan(p,{at});preflight(pf,p,at);const facts=observation(o,p,producerBytes,at);review(r,p,pf,o,at);return{...base,status:'ELIGIBLE_FOR_PROPOSED_ADMINISTRATIVE_LATE_CLOSURE',reasonCode:'NONE',jobLaunched:false,administrativeFactsVerifiedInModel:true,ownedOutputDisposition:'ORIGINAL_EMPTY_SLOT_PRESERVED',unknownMetadataPresent:facts.unknownMetadataPresent,distinctPostExpiryPidCount:facts.distinctPostExpiryPidCount};}catch(e){return{...base,reasonCode:e instanceof Hold?e.code:'L08_INVALID_DATA',administrativeFactsVerifiedInModel:false};}}

// Validate collected actual facts without fabricating proposal approvals or
// translating them into authority. Only the exact-package runtime can collect.
export function validateLate08CollectedObservation(value, producerBytes, {at}={}) {
  window(value.auditWindow);
  return validateLate08MetadataObservationFacts(value,producerBytes,{at});
}
// Authority-free factual validation shared by an explicitly approved successor.
// It does not select or extend a metadata-access window. The operational adapter
// must independently validate its exact grant before every protected operation.
export function validateLate08MetadataObservationFacts(value,producerBytes,{at}={}) {
  const facts=observation(value,{auditWindow:value.auditWindow},producerBytes,at);
  return {schema:'forge.h444-er1.inspection08.late-collected-facts.v1',
    operationId:C.operationId,status:'VERIFIED_CURRENT_NOJOB_METADATA',
    originalTimelyClosureCertified:false,absenceAtOriginalExpiry:'UNOBSERVED',
    jobLaunched:false,jobZeroVerified:null,certified:false,...facts};
}

// Pure historical bundle verification. Every byte buffer must be supplied by
// the caller's explicitly authorized closed read map. This function performs no
// filesystem IO and never renews confidential/data-access authority. The owner
// commitment is independently supplied, not inferred from a terminal's claim.
export function validateLate08AdministrativeClosureBundle(input,{at}={}) {
 need(input&&Object.getPrototypeOf(input)===Object.prototype&&!types.isProxy(input),'L08_BUNDLE');
 const descriptors=Object.getOwnPropertyDescriptors(input),keys=['ownerAuthorizationBytes','executionPackageBytes','planBytes','preflightBytes','auditBytes','reviewBytes','terminalBytes','expectedOwnerAuthorizationSha256'];
 need(JSON.stringify(Reflect.ownKeys(descriptors).sort())===JSON.stringify(keys.sort()),'L08_BUNDLE_KEYS');for(const d of Object.values(descriptors))need(d.enumerable&&Object.hasOwn(d,'value'),'L08_BUNDLE_ACCESSOR');
 const records={},raw={};for(const key of keys.filter(k=>k.endsWith('Bytes'))){const b=input[key];need(!types.isProxy(b)&&Buffer.isBuffer(b)&&b.length>0&&b.length<=1048576,'L08_BUNDLE_BOUND');const text=new TextDecoder('utf-8',{fatal:true}).decode(b),v=JSON.parse(text);data(v);need(text===JSON.stringify(v,null,2)+'\n','L08_BUNDLE_FRAMING');records[key]=v;raw[key]=H(b);}
 const {ownerAuthorizationBytes:owner,executionPackageBytes:execution,planBytes:plan,preflightBytes:preflight,auditBytes:audit,reviewBytes:review,terminalBytes:terminal}=records;
 hash(input.expectedOwnerAuthorizationSha256);need(raw.ownerAuthorizationBytes===input.expectedOwnerAuthorizationSha256,'L08_EXTERNAL_OWNER_BINDING');
 const permission='9e9145a33df7ca5e2560bb82c71afcdccabd29d2b9226ce339311f197acfc87f';
 const prohibited=v=>{const names=['acquisitionAccess','authentication','decryption','inventoryContent','deletion','restoration','hostedChanges','spending','financialActivation','deployment','certificationPass','authenticRetry'];exact(v,names);falseFlags(v,names);};
 exact(owner,['schema','permissionPackageSha256','owner','approved','approvedAt','expiresAt','scope','prohibited']);need(owner.schema==='forge.h444-er1.inspection08.late-owner-authorization.v1'&&owner.permissionPackageSha256===permission&&owner.owner==='Joe'&&owner.approved===true&&owner.scope==='ONE_INSPECTION08_METADATA_ONLY_LATE_AUDIT','L08_OWNER_AUTHORITY');prohibited(owner.prohibited);
 exact(execution,['schema','permissionPackageSha256','programs','runtimePins','dependencyClosureSha256','syntheticProofSha256','sourceReviewSha256']);need(execution.schema==='forge.h444-er1.inspection08.late-executable-bindings.v1'&&execution.permissionPackageSha256===permission,'L08_EXECUTION_BINDINGS');
 const programs=['scripts/audit-h444-er1-inspection08-late-metadata.mjs','scripts/lib/h444-er1-inspection08-late-contract.mjs','scripts/lib/h444-er1-inspection08-late-reform.mjs','scripts/lib/h444-er1-inspection08-late-runtime.mjs','scripts/lib/h444-er1-metadata-supervisor.mjs','scripts/lib/h444-er1-metadata-supervisor.ps1','scripts/lib/h444-er1-execution-admission.mjs','scripts/lib/h444-er1-host-headroom.mjs','scripts/lib/h444-er1-inspection08-late-supervisor-closure.mjs','scripts/lib/h444-er1-administrative-closure.mjs'];need(Array.isArray(execution.programs),'L08_EXECUTION_BINDINGS');same(execution.programs.map(r=>r.path),programs);for(const r of execution.programs){exact(r,['path','sha256']);hash(r.sha256);}need(execution.dependencyClosureSha256===H(Buffer.from(JSON.stringify(execution.programs))),'L08_EXECUTION_CLOSURE');hash(execution.syntheticProofSha256);hash(execution.sourceReviewSha256);
 exact(execution.runtimePins,['node','powershell']);for(const [kind,sha,path]of [['node','fda2b2a8857735f7958ba9771a2b24734ff36434e85ae606bcf7744d41d7adc0','C:/Users/Iam11/AppData/Local/Volta/tools/image/node/20.20.0/node.exe'],['powershell','95ce2acbc6cd9d7f4a22759d39a8d40fc2a53ceeecf068ef856849f0d2076961','C:/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe']]){exact(execution.runtimePins[kind],['absolutePath','sha256']);need(execution.runtimePins[kind].sha256===sha&&execution.runtimePins[kind].absolutePath.replaceAll('\\','/')===path,'L08_RUNTIME_PIN');}
 exact(plan,['schema','permissionPackageSha256','auditOperationId','originalOperationId','originalWindow','recordedAt','auditWindow','ownerAuthorizationSha256','executionPackageSha256','automaticRetries','prohibited']);need(plan.schema==='forge.h444-er1.inspection08.late-issued-plan.v1'&&plan.permissionPackageSha256===permission&&plan.originalOperationId===C.operationId,'L08_PLAN_CASE');need(typeof plan.auditOperationId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(plan.auditOperationId)&&plan.auditOperationId!==C.operationId,'L08_AUDIT_ID');same(plan.originalWindow,C.originalWindow);window(plan.auditWindow);need(plan.ownerAuthorizationSha256===raw.ownerAuthorizationBytes&&plan.executionPackageSha256===raw.executionPackageBytes&&plan.automaticRetries===0,'L08_PLAN_BINDING');prohibited(plan.prohibited);need(time(owner.approvedAt)<=time(plan.recordedAt)&&time(plan.recordedAt)<=time(plan.auditWindow.notBefore)&&time(owner.expiresAt)>=time(plan.auditWindow.expiresAt)&&time(owner.expiresAt)<=time(C.limits.retentionNotAfter),'L08_PLAN_AUTHORITY_TIME');
 exact(preflight,['schema','reviewAgent','reviewedAt','verdict','permissionPackageSha256','ownerAuthorizationSha256','executionPackageSha256','planSha256','sourceReviewSha256','syntheticProofSha256','pathAndClosedReadMapReviewed','independentOwnerApprovalVerified','prohibited']);need(preflight.schema==='forge.h444-er1.inspection08.late-executable-preflight.v1'&&preflight.reviewAgent==='/root/final_stage_review'&&preflight.verdict==='APPROVED_EXACT_METADATA_ONLY_EXECUTABLE'&&preflight.permissionPackageSha256===permission,'L08_EXECUTABLE_PREFLIGHT');need(preflight.ownerAuthorizationSha256===raw.ownerAuthorizationBytes&&preflight.executionPackageSha256===raw.executionPackageBytes&&preflight.planSha256===raw.planBytes&&preflight.sourceReviewSha256===execution.sourceReviewSha256&&preflight.syntheticProofSha256===execution.syntheticProofSha256&&preflight.pathAndClosedReadMapReviewed===true&&preflight.independentOwnerApprovalVerified===true,'L08_PREFLIGHT_BINDING');prohibited(preflight.prohibited);need(time(preflight.reviewedAt)>=time(plan.recordedAt)&&time(preflight.reviewedAt)<=time(plan.auditWindow.notBefore),'L08_PREFLIGHT_TIME');
 need(audit.schema==='forge.h444-er1.inspection08.late-audit-result.v1'&&audit.permissionPackageSha256===permission&&audit.auditOperationId===plan.auditOperationId&&audit.planSha256===raw.planBytes&&audit.executionPackageSha256===raw.executionPackageBytes&&audit.ownerAuthorizationSha256===raw.ownerAuthorizationBytes&&audit.preflightSha256===raw.preflightBytes,'L08_AUDIT_BINDING');need(audit.originalOutcome==='HOLD'&&audit.timeliness==='LATE'&&audit.certified===false,'L08_AUDIT_HISTORICAL_HOLD');const o=audit.observation;need(o&&o.operationId===C.operationId&&o.jobState==='NO_JOB_VERIFIED','L08_AUDIT_NOJOB');same(o.auditWindow,plan.auditWindow);same(o.originalWindow,C.originalWindow);context(o.context);inside(o.startedAt,plan.auditWindow);inside(o.finishedAt,plan.auditWindow);inside(audit.observedAt,plan.auditWindow);need(time(o.startedAt)<=time(o.finishedAt)&&time(o.finishedAt)<=time(audit.observedAt),'L08_AUDIT_TIME');falseFlags(o,['acceptedSourceOpened','inventoryContentRead','deletionPerformed','certified']);
 need(Array.isArray(o.metadataRecords)&&o.metadataRecords.length===C.metadata.length,'L08_AUDIT_METADATA_SET');for(let i=0;i<C.metadata.length;i++){const r=o.metadataRecords[i],expected=C.metadata[i];need(r.area===expected.area&&r.name===expected.name&&r.rawSha256===expected.rawSha256&&r.aclVerified===true,'L08_AUDIT_METADATA_HASH');attributes(r);inside(r.observedAt,plan.auditWindow);}
 need(Array.isArray(o.unknownMetadata)&&o.unknownMetadata.length===C.unknown.length,'L08_AUDIT_UNKNOWN_SET');for(let i=0;i<C.unknown.length;i++){const r=o.unknownMetadata[i],e=C.unknown[i];need(r.area===e.area&&r.name===e.name,'L08_AUDIT_NAMED_SCOPE');inside(r.observedAt,plan.auditWindow);}
 for(const name of [...C.noJob.requiredAbsentNames,'operator-disposition.json','retained-inventory-metadata.json','autonomous-attempt-04-independent-terminal-review.json','autonomous-attempt-04-terminal.json'])need(o.unknownMetadata.find(r=>r.name===name)?.state==='ABSENT','L08_AUDIT_CONTROL_CONFLICT');
 need(o.headroom.reserveBytes===LATE08_LIMITS.hostReserveBytes&&o.headroom.availableBytes>=LATE08_LIMITS.hostReserveBytes&&o.protection.baseAclVerified===true&&o.protection.outputAclVerified===true&&o.protection.ownerAndSystemOnly===true&&o.protection.reparseFree===true,'L08_AUDIT_CUSTODY');same(o.processes.requestedPids,C.knownPids);need(o.processes.exactNamedIdQuery===true&&Array.isArray(o.processes.rows),'L08_AUDIT_PROCESSES');const seen=new Set();for(const r of o.processes.rows){need(C.knownPids.includes(r.pid)&&!seen.has(r.pid)&&time(r.birthAt)>time(C.originalWindow.expiresAt)&&time(r.birthAt)<=time(o.processes.observedAt),'L08_AUDIT_PROCESS_IDENTITY');seen.add(r.pid);}
 need(o.ownedCloseEvidence.allKnownOwnedHandleClosesVerified===true&&o.ownedCloseEvidence.omittedFieldsKeptUnknown===true&&o.ownedCloseEvidence.retainedCloseFactsSha256===C.retainedCloseFactsSha256&&o.ownedCloseEvidence.rootCarrierCopySha256===C.rootCarrierCopySha256,'L08_AUDIT_OWNED_CLOSES');need(Array.isArray(o.helperAudits)&&o.helperAudits.length>0&&o.helperAudits.length<=64,'L08_AUDIT_HELPERS');for(const h of o.helperAudits){need(h.actualClose===true&&h.code===0&&h.signal===null&&h.killRequested===false&&h.stderrBytes===0&&h.reserveBytes===LATE08_LIMITS.hostReserveBytes&&h.headroomAvailableBytes>=LATE08_LIMITS.hostReserveBytes,'L08_AUDIT_HELPER_CLOSE');inside(h.startedAt,plan.auditWindow);inside(h.finishedAt,plan.auditWindow);need(time(h.finishedAt)>=time(h.startedAt)&&time(h.finishedAt)-time(h.startedAt)<10000000000n,'L08_AUDIT_HELPER_LIMIT');}
 attributes(o.slot,{empty:true});need(o.slot.name===C.slot.pendingName&&o.slot.deviceId===C.slot.deviceId&&o.slot.inodeId===C.slot.inodeId&&o.slot.aclVerified===true&&o.finalAbsent===true,'L08_AUDIT_SLOT');need(o.packetCoreDerivation.coreFingerprintSha256===C.coreFingerprintSha256&&o.packetCoreDerivation.packetRawSha256===C.noJob.operatorPacketRawSha256&&o.packetCoreDerivation.derivedFromBoundPacket===true&&o.packetCoreDerivation.independentlyVerified===true,'L08_AUDIT_PACKET_DERIVATION');
 need(audit.facts.status==='VERIFIED_CURRENT_NOJOB_METADATA'&&audit.facts.jobLaunched===false&&audit.facts.jobZeroVerified===null&&audit.facts.originalTimelyClosureCertified===false&&audit.facts.certified===false,'L08_AUDIT_FACTS');
 exact(review,['schema','reviewAgent','reviewedAt','permissionPackageSha256','auditOperationId','auditSha256','verdict','historicalTimelyClosure','noJobVerified','originalSlotVerified','namedIdentitiesAbsent','actualOwnedClosesVerified','prohibited']);need(review.schema==='forge.h444-er1.inspection08.late-independent-closure-review.v1'&&review.reviewAgent==='/root/final_stage_review'&&review.permissionPackageSha256===permission&&review.auditOperationId===plan.auditOperationId&&review.auditSha256===raw.auditBytes&&review.verdict==='VERIFIED_LATE_NOJOB_ADMINISTRATIVE_CLOSURE','L08_INDEPENDENT_CLOSE_REVIEW');for(const key of ['noJobVerified','originalSlotVerified','namedIdentitiesAbsent','actualOwnedClosesVerified'])need(review[key]===true,'L08_CLOSE_REVIEW_FACTS');need(review.historicalTimelyClosure===false,'L08_NO_HISTORICAL_UPGRADE');prohibited(review.prohibited);inside(review.reviewedAt,plan.auditWindow);need(time(review.reviewedAt)>=time(audit.observedAt),'L08_CLOSE_REVIEW_TIME');
 exact(terminal,['schema','operationId','auditOperationId','recordedAt','status','timeliness','auditSha256','reviewSha256','originalTimelyClosure','jobLaunched','jobZeroVerified','certified']);need(terminal.schema==='forge.h444-er1.inspection08.late-administrative-terminal.v1'&&terminal.operationId===C.operationId&&terminal.auditOperationId===plan.auditOperationId&&terminal.auditSha256===raw.auditBytes&&terminal.reviewSha256===raw.reviewBytes,'L08_TERMINAL_BINDING');need(terminal.status==='HOLD'&&terminal.timeliness==='LATE'&&terminal.originalTimelyClosure===false&&terminal.jobLaunched===false&&terminal.jobZeroVerified===null&&terminal.certified===false,'L08_TERMINAL_OUTCOME');inside(terminal.recordedAt,plan.auditWindow);need(time(terminal.recordedAt)>=time(review.reviewedAt)&&time(terminal.recordedAt)<=time(at),'L08_TERMINAL_ACTUAL_TIME');
 return {schema:'forge.h444-er1.inspection08.verified-late-administrative-closure.v1',operationId:C.operationId,attemptOrdinal:4,reservationSha256:C.standingAuthority.reservationSha256,ownerAuthorizationSha256:raw.ownerAuthorizationBytes,auditOperationId:plan.auditOperationId,recordedAt:terminal.recordedAt,evidenceSha256:raw.terminalBytes,status:'HOLD',timeliness:'LATE',administrativeClosureVerified:true,actualOwnedClosesVerified:true,currentNamedHistoricalIdentitiesAbsentNow:true,ownedOutputDisposition:'PRE_GATE_EMPTY_SLOT_PRESERVED',jobLaunched:false,jobZeroVerified:null,originalTimelyClosureVerified:false,absenceAtOriginalExpiry:'UNOBSERVED',nextReservationAuthorized:false,dataAccessAuthorityRenewed:false,certified:false};
}
