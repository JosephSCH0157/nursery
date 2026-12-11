# AI-key metadata authority

Status: Source operating contract; not evidence of hosted remediation.

Browser roles cannot SELECT `tongs.user_ai_keys_safe`, including through column
privileges or a foreign-user filter. Service-role metadata reads remain available.
The private base table retains its existing RLS and browser denial; this change
grants browsers no access to encrypted keys or raw table rows.

Self-service metadata and key management use the existing `get_my_ai_key_status`,
`connect_user_ai_key` and `disconnect_user_ai_key` RPCs. They derive identity from
`auth.uid()` and project explicit safe fields. Hearth authenticates the bearer
first and forwards that caller token to these RPCs, with no service-authority
fallback. Client-supplied user IDs do not select the owner. Encryption remains
server-side; the browser response excludes ciphertext and raw keys.

The historical view contains more metadata columns than the reduced fresh-install
baseline view. The self RPCs read explicit fields from the private table inside
their existing definer/auth.uid boundary, so both shapes remain supported without
expanding the browser view. Checked legacy admin inspection also reads explicit
base-table metadata while retaining item 3's authorization. Other checked admin
inspection continues to use the private provider/timestamp view. Trusted key
resolution remains service-only. Ambiguous PL/pgSQL UPDATE/conflict column
references are qualified so legitimate connect, reconnect, disconnect and trusted
resolution execute under the default PostgreSQL ambiguity checks.

Apply `20261211042629_ai_key_metadata_private_access.sql` only through the
[database runbook](../database/DATABASE_OPERATIONS.md) during a separately approved
hosted release. Verify real API-role denial, self connect/status/disconnect and
checked admin inspection then. No hosted migration or release is authorized by
source integration. Keep automatic production builds stopped and financial holds
intact; follow [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).

Focused regressions:

- `node scripts/test-ai-key-metadata-access.mjs`
- `node scripts/test-ai-key-metadata-access.mjs --fresh-baseline`
- `pnpm --filter nursery exec tsx --test tests/ai-key-metadata-access.test.mts tests/ai-key-crypto.test.mts tests/admin-panel.test.mts`
- `pnpm --filter nursery typecheck` and `pnpm build`

The SQL checks use actual affected definitions in disposable, network-disabled
PostgreSQL fixtures for the two view shapes. They do not replay either lineage,
certify historical installations or establish current hosted state. Route tests
use inert database transport; no provider execution or external spending occurs.
