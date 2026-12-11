# YouTube publication worker trigger

Status: **Source operating contract; not evidence of production activation**

Production release policy is [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
Database procedures are [DATABASE_OPERATIONS.md](../database/DATABASE_OPERATIONS.md).
Current deployed state is recorded separately in [PRODUCTION_CURRENT.md](PRODUCTION_CURRENT.md).

## Request flow

Quench queues and retries publication through the existing authenticated Tongs
endpoints. The browser cannot wake a privileged worker or choose a worker job.
The existing recovery schedule runs every five minutes and wakes the background
function using a server-held trigger credential. The schedule is platform-only,
has no public URL, and requires published production context. It uses the site
origin supplied by the runtime, never browser Host/Origin headers or a body URL.
The HTTP wake-up has a ten-second deadline and refuses redirects.

The background endpoint requires POST and the exact internal bearer credential
before reading privileged configuration or constructing a lease client. Valid
requests must acquire the service-only singleton lease before constructing the
publication worker. Missing configuration, missing migration/RPC, invalid
admission results and admission errors fail closed. Busy workers do not drain.

Each admitted invocation processes at most 25 jobs for at most twelve minutes
of new work. Supplier/storage requests share the run abort signal. Existing
job leases, provider dispatch authorization, revocation checks and publication
checkpoints still apply. A stopped run leaves queued/retryable work for recovery.

The private Tongs lease lasts sixteen minutes, exceeding Netlify's fifteen-minute
background hard lifetime. Normal completion/failure releases only its own lease;
hard termination recovers through expiry. A stale worker cannot release a newer
worker's lease. No caller may select a lease duration or mutate the lease table.

## Separately approved release requirements

This change does not authorize deployment, hosted migrations, provider activity
or financial activation. Keep automatic production builds stopped until a
separate owner-authorized release.

For that release, through the supported lineage-specific database procedure,
apply `20261211003902_youtube_publication_worker_trigger.sql`. Provision
`FORGE_YOUTUBE_PUBLICATION_WORKER_TRIGGER_SECRET` with Functions runtime scope,
shared by the scheduler and background function in the same deployment. Use at
least 32 cryptographically random bytes encoded as base64url or hex (43–128
characters). Never use a browser/Vite variable or expose the secret to clients.
Existing Tongs service and Google credentials retain their existing purpose.
No secret or provider activation is supplied by this migration or source change.

An HTTP 202 from a Netlify background function is only an asynchronous
acknowledgement, including for requests the handler will subsequently deny.
Use the safe `youtube_publication_worker` result-code logs and canonical job
progress to diagnose execution; do not infer authorization from that HTTP 202.
Missing/incorrect configuration leaves jobs queued rather than permitting a
legacy public worker fallback. Queue and retry UI messages reflect scheduled
processing rather than immediate completion.

## Focused checks

- `pnpm --filter nursery typecheck` includes both worker entrypoints.
- `pnpm --filter nursery exec tsx --test tests/youtube-publication-trigger.test.mts tests/youtube-publication-authority.test.mts`
- `node scripts/test-youtube-publication-worker-lease.mjs` uses an isolated,
  network-disabled PostgreSQL fixture with synthetic identities. It is not a
  historical database installation or certification exercise.
