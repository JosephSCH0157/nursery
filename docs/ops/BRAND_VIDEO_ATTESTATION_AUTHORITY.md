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
unpinned video uploads must satisfy the byte cap below. Finalization checks object identity/version/size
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

Item 10 adds a service-only revision claim before download or probe. It reuses
the existing native media gate and leases: two pipelines globally, one per
organization across workspaces, and one live worker per brand revision. The
organization comes from the canonical workspace. Completion requires the exact
live worker, actor, pinned object/version and expected bytes; it rechecks current
scope and consumes the lease. The old service finalizer is now internal only.
Verified-ready replay returns without a download, probe or new lease.

Brand video uploads, stored-object metadata, admission, streamed Edge readback
and the worker's brand probe request share a 32 MiB ceiling. Other worker routes
retain their existing caps. The browser rejects oversize before buffering; SQL
rejects oversize Storage metadata and requires a positive canonical object size.
Edge uses a caller-authorized 60-second signed URL on the canonical Storage
origin and rejects redirects. It checks decoded chunks before retaining them in
fixed-size blocks, verifies exact size and hashes the same bytes it probes.
Missing or misleading Content-Length cannot bypass the cap. Probe JSON is
bounded to 64 KiB and incoming request JSON to 4 KiB.

The whole request has a 60-second deadline, Storage fetch/read has 15 seconds,
and probe fetch/read has 35 seconds. Request abort reaches SDK RPC/signing,
Storage and probe HTTP. Cleanup has an independent five-second budget. Early
failures release only their exact worker; native outcomes that remain uncertain
retain the fixed five-minute lease until expiry. HTTP cancellation does not
prove native process termination. The existing worker probe timeout and global
containment remain in place. Expiry pruning cascades the brand association;
stale release cannot clear a replacement. No new financial authority, ledger,
spending permission or activation is introduced.

Apply `20261211044957_brand_video_attestation_authority.sql` only in a separately
approved hosted release through [database operations](../database/DATABASE_OPERATIONS.md).
Also apply the shared-tail `20261211234322_brand_video_inspection_admission.sql`
only with separate hosted authorization (depends on the existing native media
admission migration). Coordinate migration, Edge, worker and client releases.
Source integration alone activates none of them; missing admission fails closed. The inspector requires the
existing Functions-only SUPABASE_SERVICE_ROLE_KEY and fails closed without it.
Verify real Storage version metadata, mutation blocking/access timestamps, API
role denial, legacy reinspection and logo/upload paths during that release.
Keep automatic builds stopped and financial holds intact; follow
[AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).

Focused checks:

- `node scripts/test-brand-video-attestation.mjs --admission`
- `pnpm --filter nursery exec tsx --test tests/brand-video-attestation.test.mts tests/brand-media-inspection.test.mts tests/brand-library-authority.test.mts`
- `pnpm --filter nursery typecheck` (includes handler/real SDK compatibility)
- `pnpm --dir forge-ffmpeg test`
- `pnpm build`

SQL tests use network-disabled synthetic PostgreSQL fixtures, not lineage
installation or historical certification. Local checks do not establish hosted
catalog state or deployed Edge behavior.
