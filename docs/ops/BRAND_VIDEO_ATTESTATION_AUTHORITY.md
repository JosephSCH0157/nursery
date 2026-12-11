# Brand video attestation authority

Status: Source operating contract; not evidence of hosted remediation.

Upload/reservation remains an editor operation. Video attestation is server-only.
The inspector verifies Auth identity and caller-scoped revision access before
service-only pin/finalize calls. Those calls revalidate editor authority, coherent
revision/asset/profile scope, state and staleness. They serialize with existing
per-asset reservation locks. Browser revision DML and column grants are revoked.
The existing finalizer preserves nonvideo completion and rejects video roles or
video MIME types before replay handling.

Inspection durably pins the uploaded Storage object ID/version before download.
A trigger prevents pinned content/identity overwrite, rename, replacement and
deletion even through service APIs; access timestamp updates are allowed. Initial
unpinned uploads are unchanged. Finalization checks object identity/version/size
and complete metadata, then records the server-derived hash, bytes, dimensions,
duration and audio flag. Exact replay succeeds; mismatch fails. Privileged
maintenance must create a new revision rather than replace pinned objects.

Profile video slots require matching ready, inspected video revisions and pinned
objects. Profile insertion/updates and bindability reject ready logos in video
slots. Thumbnail logo completion rejects video or incoherent linked revisions.
Legitimate logos/nonvideo assets retain their existing path.

Legacy ready videos are not automatically certified. The same authenticated
inspector can genuinely reinspect them: pin-only preparation preserves all other
fields and leaves inspection_verified_at null. Only readback/probe/finalization
records evidence and enables video binding. The UI offers this inspection and
only reports inspected video readiness. No customer rows are backfilled.

This does not implement item 10 inspection fairness/resource admission. It adds
no spending authority, activation, financial ledger or global inspection lease.

Apply `20261211044957_brand_video_attestation_authority.sql` only in a separately
approved hosted release through [database operations](../database/DATABASE_OPERATIONS.md).
Coordinate migration, Edge and client releases. The inspector requires the
existing Functions-only SUPABASE_SERVICE_ROLE_KEY and fails closed without it.
Verify real Storage version metadata, mutation blocking/access timestamps, API
role denial, legacy reinspection and logo/upload paths during that release.
Keep automatic builds stopped and financial holds intact; follow
[AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).

Focused checks:

- `node scripts/test-brand-video-attestation.mjs`
- `pnpm --filter nursery exec tsx --test tests/brand-video-attestation.test.mts tests/brand-media-inspection.test.mts tests/brand-library-authority.test.mts`
- `pnpm --filter nursery typecheck` (includes handler/real SDK compatibility)
- `pnpm build`

SQL tests use network-disabled synthetic PostgreSQL fixtures, not lineage
installation or historical certification. Local checks do not establish hosted
catalog state or deployed Edge behavior.
