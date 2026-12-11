# Entitlement read authority

Status: Source operating contract; not evidence of hosted remediation.

`tongs.resolve_membership_entitlement` retains its existing arguments, defaults
and result shape. Authenticated self-service callers must supply their own
`auth.uid()` as `p_user_id`; missing identity and cross-user reads are denied,
including direct cross-user calls by organization administrators.

The private `_resolve_membership_entitlement_internal` computation derives plans
from the same server-owned `tongs.account_balances` projection. No entitlement,
price, spending or funding rules change. Both policy resolvers remain service-only
and use this computation internally. The browser policy wrapper retains its
existing self, organization-membership and workspace-access checks.

Authorized organization administrators use the existing
`admin_get_user_ai_access_inspection` wrapper, which checks current admin authority
and target organization membership. A supplied workspace must belong to that
organization. A target does not need a workspace assignment to be inspected;
its workspace role may be null. The legacy service-only admin wrapper retains
its existing caller-admin requirement. Both use the private checked inspection
helper rather than the public self-service RPC.

Service-role calls to the entitlement RPC use the checked inspection helper:
organization targets must be members of that organization; a workspace supplied
with an organization must belong to it. A workspace without an organization must
belong to, or have a membership for, the target user. A service request without
organization/workspace context may inspect the target's global plan. Neither
private helper is directly executable by browser or service API roles.

No browser API change is required: existing self reads and the Admin inspection
caller already use the correct public entrypoints.

Apply `20261211023035_entitlement_reads_self_scoped.sql` only during a separately
authorized hosted release through [database operations](../database/DATABASE_OPERATIONS.md).
The migration refreshes the Data API schema cache. Verify real API-role denial,
self read and authorized admin/service inspection in that approved release.
Local synthetic SQL checks do not prove current hosted remediation.

Keep automatic production builds stopped under the owner hold. Production
release follows [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
This change does not authorize deployment, hosted migrations, production writes,
financial activation, external spending or historical certification.

Focused checks: `node scripts/test-entitlement-read-scope.mjs`,
`node scripts/test-billing-profile-authority.mjs`,
`node --test packages/tongs/tests/ai-policy.test.mjs` (after Tongs build),
`pnpm --filter nursery typecheck`, and `pnpm build`.
