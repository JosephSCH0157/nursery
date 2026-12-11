# Workspace creation authority

Status: Source operating contract; not evidence of hosted remediation.

Browser workspace creation uses `tongs.create_workspace_with_owner`. The existing
one-argument (or default-name) signature creates a personal workspace. The
explicit two-argument form accepts `_name` and `_org_id`; a null organization
means personal creation. An explicit organization requires the caller's current
organization owner/admin membership, locked through the creation transaction.
An ordinary organization member cannot create an organization workspace.
Creator and owner identity come from `auth.uid()`, never caller attribution.
Workspace and owner membership creation succeed or roll back together.

Authenticated/anonymous direct INSERT access is removed from both the Tongs
base table and the public compatibility view, including historical column grants.
The browser does not retry failed RPCs with direct writes. Existing service-only
signup provisioning remains available; this change grants no service credentials,
financial authority, balances or activation.

Source integration does not apply a hosted migration or authorize production
release. Before a separately authorized release, apply
`20261211022254_workspace_creation_org_authority.sql` through the supported
[database operations](../database/DATABASE_OPERATIONS.md) procedure. Refresh the
Data API schema cache through that release procedure and verify both RPC
signatures and denied direct INSERT under real API roles. No hosted API smoke
test or historical certification is performed by the local synthetic checks.
Keep automatic production builds stopped under the owner hold; follow the
[canonical production policy](../../AGENTS.md#production-deployment-policy-canonical).

Focused local checks:

- `node scripts/test-workspace-creation-authority.mjs`
- `node scripts/test-workspace-authority-boundary.mjs`
- `pnpm --filter nursery exec tsx --test tests/workspace-creation-authority.test.mts tests/org-workspace-access-authority.test.mts`
- `pnpm --filter nursery typecheck`

The SQL fixture uses actual baseline creation functions/policies and the prior
workspace-write correction in a disposable, network-disabled PostgreSQL instance.
It reproduces the old foreign-organization insertion and verifies the new
migration, ACLs, positive creation, denial rollback, revocation and concurrent
authority locking. It is not a historical or baseline database installation.
