# Native media inspection limits

Status: source contract; not evidence of hosted activation.

Timed-media inspection and poster extraction use fixed executable arguments, a
15-second deadline, bounded stdout/stderr and owned process-tree termination.
The primary probe and packet-duration fallback share that deadline. Primary
metadata is capped at 512KiB, stderr at 64KiB; packet output is capped at 16MiB,
250,000 lines and 8KiB per line. A limit failure rejects the operation rather
than trusting partial metadata. Owned temporary directories are removed after
the child closes. The local process ceiling is two. These are application
bounds, not an OS memory sandbox; FFmpeg allocation and thread options also
reduce individual work.

Default Tongs and Nursery-injected runtimes require a service-only database
lease before fetch/probe/poster work. The shared forward migration
`20261211152045_native_media_inspection_admission.sql` derives the organization
from the authorized workspace, admits at most two pipelines globally and one
per organization, and releases only the exact worker UUID. Brand-video
inspection shares these same slots and organization limit; its revision claim
is linked to the canonical native lease. Current workspace
ownership/editor membership is required. Leases expire after five minutes;
work has a 60-second abort signal and each native probe has the shorter budget.
A failed release retains capacity until expiry. Missing migration, authority,
capacity or RPC failure denies work. Client disconnects propagate to the native
runner and remote media client. Existing financial admission remains separate
and unchanged; this lease authorizes resource capacity only.

Tests use local synthetic processes and a disposable SQL fixture, including
process-tree termination, abort cleanup, output limits, exact-worker release,
concurrent organization admission and denial before work. No hosted migrations,
provider spending or financial activation is authorized. The forward migration
must be applied through the supported database runbook only with separate owner
authorization. Production release holds remain under [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
