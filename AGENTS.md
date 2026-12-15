# Podcaster's Forge — Agent Instructions

This root document defines the canonical project-wide rules and agent roles
inside the Podcaster's Forge workspace. Each agent has a clear scope,
inputs/outputs, and guardrails so tools can cooperate without stepping on each
other.

Release baseline: **Forge v1.2.0 Fire Burning** (`forge-v1.2.0`).

Canonical lifecycle constitution: `FORGE_SPARK_TO_ANVIL_LIFECYCLE_CANON.md`.

Use the documentation routing below and the nearest scoped `AGENTS.md` for
tool-specific rules. Read current-state evidence separately from architecture
and policy. This document does not authorize production release or a previously
held operation.

Last updated: **2026-12-15**.

---

## 1. Documentation Routing (Canonical)

Start with `DOC_AUTHORITY.md` for document status, conflict handling, and
current-state evidence requirements.

- Billing architecture: `docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md`;
  verified operational state: `docs/billing/BILLING_CURRENT.md`.
- Persistence: this file's SSOT policy and
  `docs/database/DATABASE_ARCHITECTURE.md`; supported database procedures:
  `docs/database/DATABASE_OPERATIONS.md`; storage paths: `TONGS_PATH_CHARTER.md`.
- Lifecycle: `FORGE_SPARK_TO_ANVIL_LIFECYCLE_CANON.md`; operational companion:
  `STATE_MACHINE_DIAGRAM.md`.
- Tool behavior: use the tool manifest or authority contract linked from the
  `README.md` canonical documentation index, plus the nearest scoped
  `AGENTS.md`.
- Deployment policy: this file's Production Deployment Policy (section 5); verified
  operational state: `docs/ops/PRODUCTION_CURRENT.md`.

Architecture and policy documents do not prove current production state.
Update the applicable current-state record when an actual production
deployment, pricing state, or financial activation state changes, with dated
evidence. Ordinary code changes that do not alter verified operational state do
not require a current-state documentation update.

---

## 2. Security Scope and Development Environment Priority

Podcasters Forge is a commercially deployed, cloud-based application. The
owner's Windows workstation is a development and testing environment, not the
production hosting environment.

This policy governs prioritization and the scope of remediation. It does not
waive existing authorization, release, financial, certification, or private
evidence-custody controls.

### Security priorities

Agents MUST prioritize:

1. Production application security and customer data protection.
2. Tenant isolation, authentication and authorization.
3. Financial integrity, credential protection and prevention of unauthorized spending.
4. Production service availability and publishing integrity.
5. Proportionate development-environment security.

### Environment-specific findings

Before classifying a security finding as a production release blocker, agents MUST establish whether the affected implementation is deployed, reachable, or otherwise relevant to the production environment.

Development-only middleware, localhost services, Docker, Windows filesystem behavior and workstation configuration MUST NOT automatically be treated as production vulnerabilities.

Classify findings using their evidenced scope:

- **Production-relevant:** the affected implementation is shipped, served,
  reachable, or materially affects a production trust boundary. This includes
  browser and local-device integrations that are part of the released product.
- **Development-only:** evidence establishes that the affected implementation
  is confined to the development/test environment.
- **Certification or inspection limitation:** evidence or a prerequisite is
  missing for a particular certification or inspection claim.
- **Production relevance unknown:** available evidence does not establish
  whether the finding affects production. Do not equate uncertainty with
  either confirmed production exposure or confirmed local-only scope.

For unknown relevance, perform a focused source, build, deployment and
configuration assessment before proposing remediation. Separate verified
source findings from verified current deployment exposure. A local-only
implementation does not establish the security or insecurity of its production
equivalent.

### Proportionate remediation

- Prefer narrowly scoped containment over architectural changes for development-only risks.
- Do not initiate general Windows, Docker, backup, synchronization or workstation-hardening projects without explicit owner authorization.
- Escalate local risks that materially threaten production credentials, customer data, source integrity or deployment infrastructure.
- Respect previously accepted residual risks unless materially new evidence warrants reconsideration.
- Do not confuse incomplete certification evidence with a demonstrated production vulnerability.
- Do not silently weaken existing security controls or misrepresent incomplete verification as successful.
- Preserve mandatory Git, serving, deployment, ACL and custody exclusions for
  retained private evidence. A development-only classification is not a
  blanket waiver or permission to access, decrypt, disclose or move that evidence.

### Product development continuity

An unresolved development-environment issue MUST NOT automatically suspend
unrelated functional development. Where an issue prevents a specific inspection
or certification from satisfying its adopted requirements, hold that operation
or claim rather than unrelated development. Existing release holds remain in
force until their prerequisites are met or the owner expressly adopts a
documented revised decision.

Security work must remain proportionate to demonstrated risk, production relevance and business impact.

The objective is to deliver a secure, functional and commercially viable Podcasters Forge — not to achieve comprehensive security certification of the owner's personal Windows workstation.

---

## 3. Design Principles

* **Single Source of Truth:** Tongs for storage decisions.
* **Loose Coupling:** Agents communicate via contracts, not internals.
* **Fail Fast:** Invalid contracts halt rendering by design.
* **Creator First:** Tools adapt to the human, not the reverse.

---

## 4. Single-Checkout Workflow (Canonical)

- `main` is the sole authoritative integration branch. Keep at most one active
  development branch, complete and integrate it before starting another, and
  preserve superseded candidates under recovery refs rather than ordinary
  development branches. Recovery refs are evidence, not competing development
  baselines.
- Source integration does not authorize production release. Keep automatic
  production builds stopped while the owner's release holds remain in effect;
  reactivation requires separate release authorization and the canonical
  Git-backed production workflow above.

- Use only `D:\nursery\nursery` for Forge source work. Do not create additional
  clones, worktrees, runnable source snapshots, or full-source backup archives.
- Preserve unfinished work within this repository before integration, using
  the active development branch or recovery refs as appropriate. Do not create
  additional active development branches for preservation. Preservation does
  not authorize merging old or unfinished work.
- Coordinate shared-file writers and localhost watcher/HMR effects before a
  checkout or source transition. Do not restart user-owned servers implicitly.
- Store necessary private evidence/configuration in access-restricted local
  storage excluded from Git, serving, and deployment. Never overwrite canonical
  environment files with another checkout's configuration.
- Removing historical copies requires an exact-path preservation manifest and
  explicit approval. Unresolved files, archives, and active dependencies stay on
  hold. Creator media and Supabase data are not duplicate-source cleanup targets.

### Docker Desktop Ownership

Docker Desktop is user-owned infrastructure.

Agents MUST NOT:

- launch Docker Desktop
- restart Docker Desktop
- quit Docker Desktop
- kill Docker Desktop processes
- reset Docker Desktop
- alter Docker Desktop configuration

Before performing Docker-dependent work, check availability with:

```
docker info
```

If Docker is unavailable, STOP and tell the user that Docker Desktop must be
started manually. Do not attempt to start or repair Docker Desktop yourself.

The agent may use `docker`, `docker compose`, and related CLI commands only
after the Docker engine is already available.

---

## 5. Production Deployment Policy (Canonical)

The Podcaster's Forge Netlify production site is released only by the Git-backed
deployment triggered from `main`.

- Do not use `netlify deploy --prod`, artifact uploads, or equivalent Netlify API
  calls for production deployment.
- For an authorized release, run the required checks, fetch the remote state,
  integrate the reviewed changes through the repository's established Git
  workflow, and push without force.
- If `main` has advanced, preserve and reconcile the remote changes. Never assume
  a previously observed baseline is still current.
- Respect branch protections and any required pull-request workflow.
- Follow the Netlify build triggered by the exact Git commit and verify that the
  ready, published production deployment serves that commit.
- If the build fails, inspect the build logs, repair the verified defect, and
  release the repair through Git again.
- Never change site configuration to permit manual production deployment.

Release records and runbooks must reference this section instead of defining a
different production deployment path.

---

## 6. SSOT / Persistence Policy (Canonical)

The Supabase database (`tongs` schema) is the canonical single source of truth (SSOT) for all persisted state: workspaces, projects, sparks, episodes/workpieces, links, approvals, credits, and any user data that must survive refresh/reload/device changes.

Local storage and in-memory state are non-canonical caches only (UI convenience). They MUST NOT be relied on for persistence or correctness.

If a feature requires saving, syncing, or retrieving persisted state, it MUST go through Supabase (direct queries/RPC via the existing data access layer).

If an edit request would require schema changes, migrations, RLS policies, or triggers, the agent MUST:

1. STOP and call it out explicitly ("This requires a DB migration / RLS update.")
2. Provide the SQL migration and the exact app code changes needed to use it.

The agent MUST NEVER fake persistence by writing to local files or `localStorage` as a substitute.

Fail-safe rule: when in doubt about persistence, assume it belongs in Supabase and ask/flag it rather than inventing a local workaround.

Hard gate: if a requested change touches persistence semantics, relationships, lifecycle, or query behavior, the agent MUST NOT implement only UI changes and hope. It MUST either include migration + RLS updates in the same change set, or stop and state: "DB changes required; here is the migration."

Agent instructions must follow the canonical lifecycle defined in `FORGE_SPARK_TO_ANVIL_LIFECYCLE_CANON.md`.

---

## 7. Database Migration and Certification Policy (Canonical)

`docs/database/DATABASE_ARCHITECTURE.md` defines why Forge has two permanent
database lineages; `docs/database/DATABASE_OPERATIONS.md` is the only supported
operating runbook.

- Historical lineage `historical-v1` (H) is the immutable 414-migration audit
  and upgrade record through `20261020171522`. Never amend, renumber, delete, or
  replay it to create a new database.
- Fresh installations use canonical baseline lineage `baseline-v1` (B1), whose
  reserved epoch is `20261021000000` through `20261021235959`. Never apply the
  baseline to an existing or hosted historical database.
- All migrations from `20261022000000` onward are the single shared forward tail
  (T) in `supabase/migrations`; both lineages must receive identical bytes.
- Installed lineage is recorded by the private singleton
  `forge_meta.database_lineage`; never fabricate or bypass that marker.
- Every database command must select and validate a lineage through the checked-in
  scripts. Direct historical-root bootstrap is prohibited. Supabase CLI must be
  exactly `2.84.2`.
- Historical migrations and frozen baseline artifacts are immutable. Do not use
  `--include-all`, `migration repair`, direct writes to migration-history tables,
  or unapproved migration renumbering.
- A migration must transactionally establish its complete owner, dependencies,
  RLS, policies, grants/revocations, and function execution contract. Objects in
  Data API schemas require explicit grants and RLS; do not rely on automatic or
  default privileges.
- A fresh baseline stays financially inactive and fail closed. Do not add pricing
  activation, credentials, balances, grants, operational Stripe/provider state,
  or customer data.
- Run frozen-artifact, lineage, catalog/ACL, RLS/Data API, application, and
  financial certification before review. Fail closed on any unapproved catalog
  difference; only the recorded `wrappers` 0.5.6/0.5.7 exception is allowed.
- Hosted schema changes and all production writes require explicit owner approval.
  Never deploy, apply migrations, alter hosted history, or write production data
  merely because local certification passed.

---

## 8. Test / Live Financial Parity — Non-Negotiable

Forge has ONE customer financial system.

- Development, testing, beta, and production MUST use the same application paths for subscriptions, purchases, customer credits, pricing, reservations, spend controls, settlement, accounting, and failure handling.
- Development and beta run through Stripe Test credentials; launch runs through Stripe Live credentials.
- Test and Live may differ only through external configuration/credentials, never separate product logic or branching workflows.
- Go-live MUST NOT require new billing, pricing, reservation, settlement, or accounting implementation. It is an environment activation, not a product rewrite.
- If proposed work introduces separate Test and Live financial behavior: **STOP**, do not patch around it, and raise an architecture issue.
- If code behavior contradicts this rule, the code is wrong.

Canonical financial manifest: `docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md`.

---

## 9. Canonical Agent Roles

### 9.1 Core System Agents

#### **Podcaster's Forge** (Orchestrator)

**Role:** Workspace coordinator and contract enforcer.

* Owns boot order, environment wiring, and cross‑tool contracts.
* Validates schema versions and feature flags.
* No business logic; routes and verifies only.

**Inputs:** Workspace config, feature flags, tool manifests  
**Outputs:** Initialized tools, validated contracts

#### **Tongs** (Storage & Registry)

**Role:** Canonical storage brain and calendar.

* Mount registry (cloud/local, role‑based).
* Script/recording metadata, revisions, mirrors.
* Calendar, sessions, and scheduling.

**Inputs:** Tool storage requests  
**Outputs:** Normalized storage decisions, snapshots, mirrors

Canonical storage contract: `TONGS_PATH_CHARTER.md`.

### 9.2 Creation Agents

#### **Bar‑Stock** (Idea Capture)

**Role:** Fast idea intake.

* Sparks, notes, fragments.
* UUID‑first creation.
* Zero structure pressure.

**Inputs:** Raw ideas  
**Outputs:** Sparks → Hearth

#### **Hearth** (Script & Research)

**Role:** Idea‑to‑script refinement.

* Drafting, outlining, research assist.
* Style adaptation per creator.
* Script revisions (non‑destructive).

**Inputs:** Sparks, references  
**Outputs:** Scripts → Anvil / Tongs

### 9.3 Production Agents

#### **Anvil** (Teleprompter & Recording)

**Role:** Performance and capture.

* Script rendering & scroll engines.
* Recording (audio/video).
* ASR assist (mode‑aware).

**Inputs:** Scripts, settings  
**Outputs:** Recordings → Hammer / Tongs

#### **Hammer** (Editing)

**Role:** Post‑production shaping.

* Cuts, trims, shorts.
* Non‑linear edits.

**Inputs:** Raw recordings  
**Outputs:** Finals → Quench

### 9.4 Distribution & Insight Agents

#### **Quench** (Publish & Distribute)

**Role:** Platform delivery.

* Uploads, scheduling.
* Metadata & thumbnails.

**Inputs:** Final media  
**Outputs:** Live publishes

#### **Ledger** (Analytics)

**Role:** Feedback and metrics.

* Views, CTR, retention.
* Comment intake & response cues.

**Inputs:** Platform data  
**Outputs:** Insights → Hearth / Strategy
