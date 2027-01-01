import { provisionBrowserStorageEntitlement } from './browser-storage-entitlement.mts';
import { ensureBrowserFixtureAdmission } from "./browser-fixture-admission.mts";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getNurseryRoot, loadNurseryEnv } from "../playwright/helpers/hearth-phase4-fixtures.ts";
import {
  assertMutableSupabaseTarget,
} from "./supabase-target-authority.mjs";

export { extractSupabaseProjectRef } from "./supabase-target-authority.mjs";

export const BROWSER_FIXTURE_SCHEMA = "forge.browser-fixtures.v1" as const;
export const BROWSER_FIXTURE_NAMESPACE = "forge-browser-release-v1";
export const DEFAULT_MANIFEST_PATH = "playwright/.cache/browser-fixtures.v1.json";
export const DEFAULT_RECEIPT_PATH = "playwright/.cache/browser-fixtures-verification.v1.json";
export const DEFAULT_AUTH_PATH = "playwright/.auth/state.json";

export type BrowserFixtureManifest = {
  schema_version: typeof BROWSER_FIXTURE_SCHEMA;
  fixture_namespace: typeof BROWSER_FIXTURE_NAMESPACE;
  project_ref: string;
  user_id: string;
  org_id: string;
  workspace_id: string;
  hearth_workpiece_id: string;
  ready_workpiece_ids: [string, string];
  hammer_workpiece_id: string;
  hammer_recording_id: string;
  hammer_revision_id: string;
  artifact_hashes: Record<string, string>;
  provisioned_at: string;
  verified_at: string | null;
};

type FixtureConfig = {
  supabaseUrl: string;
  anonKey: string;
  serviceKey: string;
  email: string;
  password: string;
  projectRef: string;
  origin: string;
  manifestPath: string;
  receiptPath: string;
  authPath: string;
  bucket: string;
};

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function assertNonProductionTarget(url: string, allowlistRaw: string | null | undefined): string {
  return assertMutableSupabaseTarget(url, allowlistRaw, "browser fixture mutation");
}

export function deterministicFixtureUuid(key: string): string {
  const bytes = Buffer.from(createHash("sha256").update(`${BROWSER_FIXTURE_NAMESPACE}:${key}`).digest("hex").slice(0, 32), "hex");
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function sanitizeFixtureDiagnostic(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeFixtureDiagnostic);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (/password|service.?key|access.?token|refresh.?token|authorization/i.test(key)) out[key] = "[redacted]";
    else out[key] = sanitizeFixtureDiagnostic(entry);
  }
  return out;
}

export function validateBrowserFixtureManifest(value: unknown, expectedProjectRef?: string): BrowserFixtureManifest {
  if (!value || typeof value !== "object") throw new Error("Browser fixture manifest is not an object.");
  const row = value as Record<string, unknown>;
  if (row.schema_version !== BROWSER_FIXTURE_SCHEMA || row.fixture_namespace !== BROWSER_FIXTURE_NAMESPACE) throw new Error("Browser fixture manifest version is obsolete.");
  const uuidKeys = ["user_id", "org_id", "workspace_id", "hearth_workpiece_id", "hammer_workpiece_id", "hammer_recording_id", "hammer_revision_id"];
  for (const key of uuidKeys) if (!/^[0-9a-f-]{36}$/i.test(String(row[key] ?? ""))) throw new Error(`Browser fixture manifest has invalid ${key}.`);
  if (!Array.isArray(row.ready_workpiece_ids) || row.ready_workpiece_ids.length !== 2 || row.ready_workpiece_ids.some((id) => !/^[0-9a-f-]{36}$/i.test(String(id)))) throw new Error("Browser fixture manifest has invalid Ready workpieces.");
  if (expectedProjectRef && row.project_ref !== expectedProjectRef) throw new Error("Browser fixture manifest belongs to a different Supabase project.");
  const projectRef = String(row.project_ref ?? "");
  const expectedIds = {
    workspace_id: deterministicFixtureUuid(`${projectRef}:workspace`),
    hearth_workpiece_id: deterministicFixtureUuid(`${projectRef}:hearth`), hammer_workpiece_id: deterministicFixtureUuid(`${projectRef}:hammer`),
    hammer_recording_id: deterministicFixtureUuid(`${projectRef}:hammer:recording`), hammer_revision_id: deterministicFixtureUuid(`${projectRef}:hammer:revision`),
  };
  for (const [key, expected] of Object.entries(expectedIds)) if (row[key] !== expected) throw new Error(`Browser fixture manifest ${key} is outside the deterministic fixture namespace.`);
  const expectedReady = [deterministicFixtureUuid(`${projectRef}:ready:1`), deterministicFixtureUuid(`${projectRef}:ready:2`)];
  if (JSON.stringify(row.ready_workpiece_ids) !== JSON.stringify(expectedReady)) throw new Error("Browser fixture manifest Ready IDs are outside the deterministic fixture namespace.");
  return row as BrowserFixtureManifest;
}

function resolvePath(env: Record<string, string>, key: string, fallback: string): string {
  const configured = readString(env[key]);
  return path.resolve(getNurseryRoot(), configured ?? fallback);
}

export function loadFixtureConfig(): FixtureConfig {
  const env = loadNurseryEnv();
  const supabaseUrl = readString(env.TONGS_SUPABASE_URL) ?? readString(env.SUPABASE_URL) ?? readString(env.VITE_SUPABASE_URL);
  const anonKey = readString(env.TONGS_SUPABASE_ANON_KEY) ?? readString(env.SUPABASE_ANON_KEY) ?? readString(env.VITE_SUPABASE_ANON_KEY);
  const serviceKey = readString(env.TONGS_SERVICE_ROLE_KEY) ?? readString(env.SUPABASE_SERVICE_ROLE_KEY);
  const password = readString(env.FORGE_BROWSER_FIXTURE_PASSWORD) ?? readString(env.FORGE_CI_AUTH_PASSWORD);
  if (!supabaseUrl || !anonKey || !serviceKey || !password) throw new Error("Browser fixture provisioning requires Supabase URL, anon key, service-role key, and FORGE_BROWSER_FIXTURE_PASSWORD.");
  const projectRef = assertNonProductionTarget(supabaseUrl, env.FORGE_NONPROD_SUPABASE_PROJECT_REFS);
  return {
    supabaseUrl, anonKey, serviceKey, password, projectRef,
    email: readString(env.FORGE_BROWSER_FIXTURE_EMAIL) ?? `forge-browser-fixture-${projectRef}@example.invalid`,
    origin: new URL(readString(env.FORGE_SMOKE_BASE_URL) ?? readString(env.FORGE_TEST_BASE_URL) ?? readString(env.PLAYWRIGHT_BASE_URL) ?? "http://127.0.0.1:5173").origin,
    manifestPath: resolvePath(env, "FORGE_BROWSER_FIXTURE_MANIFEST", DEFAULT_MANIFEST_PATH),
    receiptPath: resolvePath(env, "FORGE_BROWSER_FIXTURE_RECEIPT", DEFAULT_RECEIPT_PATH),
    authPath: resolvePath(env, "PLAYWRIGHT_STORAGE_STATE", DEFAULT_AUTH_PATH),
    bucket: readString(env.TONGS_WORKPIECE_BUCKET) ?? "forge-workpieces",
  };
}

function sha256(bytes: Uint8Array | string): string { return createHash("sha256").update(bytes).digest("hex"); }
function jsonBytes(value: unknown): Buffer { return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8"); }
function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value as Record<string, unknown>).sort().flatMap((key) => typeof (value as Record<string, unknown>)[key] === "undefined" ? [] : [`${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`]).join(",")}}`;
  throw new Error("Fixture canonical JSON contains an unsupported value.");
}
function canonicalJsonBytes(value: unknown): Buffer { return Buffer.from(canonicalJson(value), "utf8"); }

async function requireSuccess<T extends { error: { message: string } | null }>(promise: PromiseLike<T>, label: string): Promise<T> {
  const result = await promise;
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result;
}

async function findOrCreateUser(admin: SupabaseClient, config: FixtureConfig): Promise<string> {
  let page = 1;
  while (page <= 20) {
    const listed = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (listed.error) throw listed.error;
    const users = listed.data.users as unknown as Array<{ id: string; email?: string | null; user_metadata?: Record<string, unknown> }>;
    const found = users.find((user) => user.email?.toLowerCase() === config.email.toLowerCase());
    if (found) {
      if (found.user_metadata?.fixture_namespace !== BROWSER_FIXTURE_NAMESPACE) throw new Error("Configured browser fixture email belongs to a non-fixture account; refusing to reset it.");
      const updated = await admin.auth.admin.updateUserById(found.id, { password: config.password, email_confirm: true, user_metadata: { fixture_namespace: BROWSER_FIXTURE_NAMESPACE } });
      if (updated.error) throw updated.error;
      return found.id;
    }
    if (users.length < 1000) break;
    page += 1;
  }
  const created = await admin.auth.admin.createUser({ email: config.email, password: config.password, email_confirm: true, user_metadata: { fixture_namespace: BROWSER_FIXTURE_NAMESPACE } });
  if (created.error || !created.data.user) throw created.error ?? new Error("Managed browser fixture user was not created.");
  return created.data.user.id;
}

async function uploadWorkpieceFile(admin: SupabaseClient, bucket: string, workpieceId: string, filePath: string, contentType: string, bytes: Buffer): Promise<string> {
  if (filePath === "script/script.md") throw new Error("Canonical scripts require atomic publication.");
  const storageKey = `workpieces/${workpieceId}/${filePath}`;
  const upload = await admin.storage.from(bucket).upload(storageKey, bytes, { upsert: true, contentType });
  if (upload.error) throw new Error(`Upload ${filePath}: ${upload.error.message}`);
  const hash = sha256(bytes);
  await requireSuccess(admin.schema("tongs").from("workpiece_files").upsert({ workpiece_id: workpieceId, path: filePath, revision: 1, storage_bucket: bucket, storage_key: storageKey, content_type: contentType, file_type: contentType === "application/json" ? "json" : contentType.startsWith("text/") ? "text" : "media", hash_algo: "sha256", hash_value: hash, bytes: bytes.byteLength, written_by_tool: "browser-fixture-provisioner", written_by_tool_version: "1", written_by_lane: "non-production-fixture", updated_at: new Date().toISOString() }, { onConflict: "workpiece_id,path" }), `Registry ${filePath}`);
  return hash;
}

function makeSilentWav(durationSec = 30, sampleRate = 8000): Buffer {
  const dataBytes = durationSec * sampleRate * 2; const out = Buffer.alloc(44 + dataBytes);
  out.write("RIFF", 0); out.writeUInt32LE(36 + dataBytes, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(sampleRate, 24); out.writeUInt32LE(sampleRate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(dataBytes, 40); return out;
}

async function signIn(config: FixtureConfig) {
  const client = createClient(config.supabaseUrl, config.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await client.auth.signInWithPassword({ email: config.email, password: config.password });
  if (signed.error || !signed.data.session || !signed.data.user) throw signed.error ?? new Error("Managed fixture sign-in returned no session.");
  return { client, session: signed.data.session, user: signed.data.user };
}

export async function provisionBrowserFixtures(): Promise<BrowserFixtureManifest> {
  const config = loadFixtureConfig();
  const admin = createClient(config.supabaseUrl, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userId = await findOrCreateUser(admin, config);
  await ensureBrowserFixtureAdmission(admin, config, userId);
  const authenticated = await signIn(config);
  const { createTongsCommitService } = await import("../../../packages/tongs/src/workpiece-commit-api.ts");
  const publication = createTongsCommitService({supabaseUrl:config.supabaseUrl,supabaseServiceRoleKey:config.serviceKey,bucket:config.bucket});
  const tongs = admin.schema("tongs");
  const personalOrg = await tongs.from("orgs").select("id").eq("personal_owner_user_id", userId).maybeSingle();
  if (personalOrg.error) throw new Error(`Managed personal organization lookup failed: ${personalOrg.error.message}`);
  const orgId = personalOrg.data?.id ?? deterministicFixtureUuid(`${config.projectRef}:org`); const workspaceId = deterministicFixtureUuid(`${config.projectRef}:workspace`);
  const hearthId = deterministicFixtureUuid(`${config.projectRef}:hearth`); const readyIds = [deterministicFixtureUuid(`${config.projectRef}:ready:1`), deterministicFixtureUuid(`${config.projectRef}:ready:2`)] as [string, string];
  const hammerId = deterministicFixtureUuid(`${config.projectRef}:hammer`); const recordingId = deterministicFixtureUuid(`${config.projectRef}:hammer:recording`); const revisionId = deterministicFixtureUuid(`${config.projectRef}:hammer:revision`);
  const previous = await tongs.from("canonical_recordings")
    .select("workspace_id,workpiece_id,source_kind,source_authority_id,sealed_at").eq("id",recordingId).maybeSingle();
  if (previous.error) throw new Error("Could not verify the disposable Hammer recording.");
  if (previous.data && (previous.data.workspace_id !== workspaceId || previous.data.workpiece_id !== hammerId ||
      !previous.data.sealed_at || previous.data.source_kind !== "hammer_import" || !previous.data.source_authority_id)) {
    throw new Error("The existing Hammer fixture has incompatible provenance. Use a fresh isolated database.");
  }
  const now = new Date().toISOString();
  await requireSuccess(tongs.from("orgs").upsert({ id: orgId, name: `[fixture] Forge Browser Release ${config.projectRef}`, personal_owner_user_id: userId, created_by: userId, updated_at: now }), "Org");
  await requireSuccess(tongs.from("org_members").upsert({ org_id: orgId, user_id: userId, org_role: "owner", created_by: userId }, { onConflict: "org_id,user_id" }), "Org membership");
  await requireSuccess(tongs.from("workspaces").upsert({ id: workspaceId, org_id: orgId, name: `[fixture] Browser Release ${config.projectRef}`, created_by: userId, reference_material_review_enabled: true }), "Workspace");
  await requireSuccess(tongs.from("workspace_members").upsert({ workspace_id: workspaceId, user_id: userId, role: "owner", created_by: userId }, { onConflict: "workspace_id,user_id" }), "Workspace membership");
  await requireSuccess(tongs.from("account_balances").upsert({ user_id: userId, plan_item_id: "creator", plan_status: "active", plan_entitled: true }, { onConflict: "user_id" }), "Fixture plan entitlement");
  if (process.env.FORGE_BROWSER_SUPABASE_WORKDIR) await provisionBrowserStorageEntitlement(admin,config.supabaseUrl,userId);
  await requireSuccess(tongs.from("recording_sessions").delete().eq("workspace_id", workspaceId).eq("created_by", userId).like("title", `[fixture:${BROWSER_FIXTURE_NAMESPACE}]%`), "Stale fixture session cleanup");
  const episodes = [{ id: hearthId, label: "[fixture] Hearth authenticated handoff" }, { id: readyIds[0], label: "[fixture] Ready candidate Alpha" }, { id: readyIds[1], label: "[fixture] Ready candidate Beta" }, { id: hammerId, label: "[fixture] Hammer authenticated recording" }];
  const fixtureScript = (label: string) => `[s1]\n${label.replace(/^\[fixture\]\s*/u, "")}.\n\nThis authenticated non-production fixture proves canonical script access. The material is synthetic and exists only to verify bounded creator workflows. It describes a creator reviewing a neutral recording plan, walking from the desk to a reference board, checking each supplied source, and returning to the microphone. The creator then compares the proposed visuals, confirms that every moment uses a distinct script anchor, and saves the result through the normal application authority. No real audience, customer work, purchased asset, external search, or paid provider is involved. Every statement is deliberately harmless and traceable to this fixture. The longer passage provides enough canonical narration for separate image and motion moments while retaining exact source text. Test outputs must stay isolated from Live reports and production workpieces. This fixture must never be published.\n[/s1]\n`;
  for (const episode of episodes) await requireSuccess(tongs.from("episodes").upsert({ id: episode.id, workspace_id: workspaceId, label: episode.label, lifecycle_state: "active", storage_tier: "hot", created_by: userId, creation_origin: BROWSER_FIXTURE_NAMESPACE, deleted_at: null, archived_at: null, updated_at: now }), `Episode ${episode.label}`);
  const hashes: Record<string, string> = {};
  for (const episode of episodes.slice(0, 3)) {
    const script = fixtureScript(episode.label);
    const hash = sha256(Buffer.from(script));
    const current = await tongs.from("workpiece_files").select("revision,hash_value").eq("workpiece_id",episode.id).eq("path","script/script.md").maybeSingle();
    if(current.error) throw new Error("Fixture script authority lookup failed.");
    if(current.data?.hash_value !== hash) {
      const result = await publication.publishScript(episode.id, {workspace_id:workspaceId,
        operation_id:deterministicFixtureUuid(`${episode.id}:script:${current.data?.revision ?? 0}:${hash}`),
        expected_revision:current.data?.revision ?? 0,expected_hash:current.data?.hash_value ?? null,text:script,
      }, authenticated.session.access_token);
      if(result.state !== "committed" || result.receipt?.sha256 !== hash || result.receipt?.workpiece_id !== episode.id
        || result.receipt?.workspace_id !== workspaceId || result.receipt?.bytes !== Buffer.byteLength(script)) throw new Error("Fixture publication receipt mismatch.");
    }
    const verified = await publication.readWorkpieceText(episode.id,"script/script.md");
    if(sha256(Buffer.from(verified.text ?? "")) !== hash) throw new Error("Fixture canonical script readback mismatch.");
    hashes[`${episode.id}:script/script.md`] = hash;
  }
  const handoffScript = fixtureScript(episodes[0]!.label);
  const handoffDrafts = {
    schemaVersion: 1,
    workspaceId,
    updatedAt: now,
    drafts: [{
      id: hearthId,
      title: episodes[0]!.label,
      body: handoffScript,
      createdAt: Date.parse(now),
      updatedAt: Date.parse(now),
      revisionCount: 0,
      archived: false,
      pinned: false,
      createdBy: { userId, displayName: "Forge Browser Fixture Local" },
      updatedBy: { userId, displayName: "Forge Browser Fixture Local" },
      scriptValidationMeta: null,
      scriptAuthoringMeta: null,
    }],
  };
  hashes[`${hearthId}:hearth/drafts.v1.json`] = await uploadWorkpieceFile(admin, config.bucket, hearthId, "hearth/drafts.v1.json", "application/json", Buffer.from(JSON.stringify(handoffDrafts)));
  for (const [index, workpieceId] of readyIds.entries()) {
    const userTongs = authenticated.client.schema("tongs");
    const scriptText = fixtureScript(episodes[index + 1]!.label);
    const scriptFile = await userTongs.from("workpiece_files").select("revision,hash_value").eq("workpiece_id", workpieceId).eq("path", "script/script.md").maybeSingle();
    if (scriptFile.error || !scriptFile.data || scriptFile.data.hash_value !== hashes[`${workpieceId}:script/script.md`]) throw new Error(`Ready script authority ${index + 1} is missing or stale.`);
    const preflightSequence = await userTongs.from("workpiece_hearth_preflight_sequences").select("current_revision,current_report_id").eq("workspace_id", workspaceId).eq("workpiece_id", workpieceId).maybeSingle();
    if (preflightSequence.error) throw new Error(`Ready preflight sequence ${index + 1}: ${preflightSequence.error.message}`);
    const preflight = await userTongs.rpc("commit_hearth_editorial_preflight_v1", {
      p_workspace_id: workspaceId, p_workpiece_id: workpieceId,
      p_expected_revision: preflightSequence.data?.current_revision ?? 0,
      p_expected_revision_id: preflightSequence.data?.current_report_id ?? null,
      p_expected_source_file_revision: scriptFile.data.revision,
      p_expected_script_hash: hashes[`${workpieceId}:script/script.md`], p_script_text: scriptText,
      p_research_artifact_id: null, p_research_artifact_hash: null,
      p_checker_contract_version: "forge.browser-fixture-preflight.v1",
      p_report_json: { schema: "forge.hearth.editorial-preflight.v1", fixture_namespace: BROWSER_FIXTURE_NAMESPACE, findings: [] },
      p_operation_id: `forge:hearth-preflight:${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:preflight:${scriptFile.data.revision}:${hashes[`${workpieceId}:script/script.md`]}`)}`,
    });
    if (preflight.error || !preflight.data || typeof preflight.data !== "object") throw new Error(`Ready preflight ${index + 1}: ${preflight.error?.message ?? "malformed receipt"}`);
    const preflightReportValue = (preflight.data as Record<string, unknown>).report;
    const preflightReportId = String(preflightReportValue && typeof preflightReportValue === "object" ? (preflightReportValue as Record<string, unknown>).id ?? "" : "");
    if (!preflightReportId) throw new Error(`Ready preflight ${index + 1} returned no report identity (${JSON.stringify(preflight.data)}).`);
    const review = await userTongs.rpc("review_hearth_editorial_preflight_v1", { p_workspace_id: workspaceId, p_workpiece_id: workpieceId, p_report_id: preflightReportId, p_operation_id: `forge:hearth-preflight-review:${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:review:${preflightReportId}`)}` });
    if (review.error || !review.data || !["reviewed", "duplicate"].includes(String((review.data as Record<string, unknown>).disposition ?? ""))) throw new Error(`Ready preflight review ${index + 1}: ${review.error?.message ?? "not reviewed"}`);
    const sequence = await userTongs.from("workpiece_script_approval_sequences").select("current_revision,current_approval_id").eq("workspace_id", workspaceId).eq("workpiece_id", workpieceId).maybeSingle();
    if (sequence.error) throw new Error(`Ready approval sequence ${index + 1}: ${sequence.error.message}`);
    const expectedApprovalRevision = Number(sequence.data?.current_revision ?? 0);
    const expectedSourceRevision = Number(scriptFile.data.revision);
    const expectedSourceHash = hashes[`${workpieceId}:script/script.md`];
    const approvalBase = {
      p_workpiece_id: workpieceId,
      p_expected_current_approval_revision: expectedApprovalRevision,
      p_expected_source_file_revision: expectedSourceRevision,
      p_expected_source_content_hash: expectedSourceHash,
      p_script_text: scriptText,
      p_creator_version_label: "Authenticated browser fixture",
    };

    const legacyDenial = await userTongs.rpc("approve_canonical_script_v3", {
      ...approvalBase,
      p_workspace_id: workspaceId,
      p_preflight_report_id: preflightReportId,
      p_operation_id: `forge:script-approval:browser-fixture-v3-denied-${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:legacy-denial`)}`,
    });
    if (!legacyDenial.error || !/permission denied/iu.test(legacyDenial.error.message)) {
      throw new Error(`Ready legacy authority ${index + 1} did not remain denied to the authenticated creator.`);
    }

    const unauthorized = await userTongs.rpc("approve_canonical_script_v4", {
      ...approvalBase,
      p_workspace_id: deterministicFixtureUuid(`${config.projectRef}:unauthorized-workspace`),
      p_operation_id: `forge:script-approval:browser-fixture-v4-denied-${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:unauthorized`)}`,
    });
    if (unauthorized.error || !unauthorized.data || typeof unauthorized.data !== "object" ||
      String((unauthorized.data as Record<string, unknown>).disposition ?? "") !== "denied" ||
      String((unauthorized.data as Record<string, unknown>).reason ?? "") !== "editor_required") {
      throw new Error(`Ready unauthorized creator probe ${index + 1} did not fail closed.`);
    }

    const stale = await userTongs.rpc("approve_canonical_script_v4", {
      ...approvalBase,
      p_workspace_id: workspaceId,
      p_expected_source_file_revision: expectedSourceRevision + 1,
      p_operation_id: `forge:script-approval:browser-fixture-v4-stale-${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:stale`)}`,
    });
    if (stale.error || !stale.data || typeof stale.data !== "object" ||
      String((stale.data as Record<string, unknown>).disposition ?? "") !== "stale_source" ||
      String((stale.data as Record<string, unknown>).reason ?? "") !== "source_revision_changed") {
      throw new Error(`Ready stale creator probe ${index + 1} did not fail closed.`);
    }

    const approval = await userTongs.rpc("approve_canonical_script_v4", {
      ...approvalBase,
      p_workspace_id: workspaceId,
      p_operation_id: `forge:script-approval:browser-fixture-v4-${deterministicFixtureUuid(`${config.projectRef}:ready:${index + 1}:approval:${expectedApprovalRevision}:${expectedSourceRevision}:${expectedSourceHash}`)}`,
    });
    if (approval.error || !approval.data || typeof approval.data !== "object") throw new Error(`Ready approval ${index + 1}: ${approval.error?.message ?? "malformed receipt"}`);
    const approvalData = approval.data as Record<string, unknown>;
    const approvalDisposition = String(approvalData.disposition ?? "malformed");
    const approvalReason = String(approvalData.reason ?? "unspecified");
    const approvalRow = approvalData.approval;
    const approvalRecord = approvalRow && typeof approvalRow === "object" ? approvalRow as Record<string, unknown> : null;
    const approvalId = String(approvalRecord?.id ?? "");
    const approvalRevision = Number(approvalRecord?.approval_revision);
    const recordingReadiness = approvalData.recording_readiness;
    const readinessRecord = recordingReadiness && typeof recordingReadiness === "object" ? recordingReadiness as Record<string, unknown> : null;
    const readyValue = readinessRecord?.ready;
    const readyRecord = readyValue && typeof readyValue === "object" ? readyValue as Record<string, unknown> : null;
    const transitionId = String(readyRecord?.transition_id ?? "");
    if (!["committed", "no_change"].includes(approvalDisposition) || !approvalId || !Number.isInteger(approvalRevision) ||
      String(approvalRecord?.script_content_hash ?? "") !== expectedSourceHash ||
      Number(approvalRecord?.source_file_revision) !== expectedSourceRevision ||
      readinessRecord?.state !== "ready" || readinessRecord?.basis !== "current_script_approval" || !transitionId) {
      throw new Error(`Ready approval ${index + 1} returned incomplete v4 authority (${approvalDisposition}:${approvalReason}).`);
    }

    const persistedReady = await userTongs.from("current_workpiece_ready_scripts")
      .select("script_revision,script_hash,script_approval_id,script_approval_revision,script_approval_hash,transition_id,preflight_report_id")
      .eq("workspace_id", workspaceId).eq("workpiece_id", workpieceId).eq("script_path", "script/script.md").maybeSingle();
    if (persistedReady.error || !persistedReady.data ||
      persistedReady.data.script_revision !== expectedSourceRevision || persistedReady.data.script_hash !== expectedSourceHash ||
      persistedReady.data.script_approval_id !== approvalId || persistedReady.data.script_approval_revision !== approvalRevision ||
      persistedReady.data.script_approval_hash !== expectedSourceHash || persistedReady.data.transition_id !== transitionId ||
      persistedReady.data.preflight_report_id !== null) {
      throw new Error(`Ready approval ${index + 1} did not persist the exact creator-readiness v4 authority.`);
    }
  }
  const transcriptPath = `hammer/revisions/${revisionId}/transcript.v1.json`; const editorPath = `hammer/revisions/${revisionId}/editor-session.v1.json`; const timelinePath = `hammer/revisions/${revisionId}/visual-timeline.v2.json`; const placementsPath = `hammer/revisions/${revisionId}/visual-placements.v1.json`; const audioPath = `hammer/revisions/${revisionId}/audio-polish.v1.json`; const authorityPath = `hammer/revisions/${revisionId}/editorial-authority.v1.json`; const historyPath = `hammer/revisions/${revisionId}/history.v1.json`;
  // A sealed editor fixture needs the same committed source as an actual import.
  const wav = makeSilentWav();
  const mediaSignature = sha256(wav);
  const operation = deterministicFixtureUuid(config.projectRef + ":hammer:import");
  const mediaPath = "recordings/imports/" + operation + "/" + mediaSignature + ".wav";
  const imported = await publication.importHammerRecording(hammerId, {
    workspace_id: workspaceId, operation_id: operation, original_filename: "browser-fixture.wav",
    media_hash: mediaSignature, media_bytes: wav.byteLength, media_content_type: "audio/wav",
    hammer_version: "browser-fixture-v1", provenance: { fixture_namespace: BROWSER_FIXTURE_NAMESPACE },
    bytes_base64: wav.toString("base64"), user_access_token: authenticated.session.access_token,
  });
  const receipt = imported.import;
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt) ||
      typeof receipt.id !== "string" || !receipt.id || receipt.state !== "committed" ||
      receipt.workspace_id !== workspaceId || receipt.workpiece_id !== hammerId ||
      receipt.media_path !== mediaPath || receipt.storage_bucket !== config.bucket ||
      receipt.storage_key !== "workpieces/" + hammerId + "/" + mediaPath ||
      receipt.verified_media_bytes !== wav.byteLength || receipt.verified_media_hash !== mediaSignature) {
    throw new Error("The disposable Hammer import did not produce a matching committed receipt.");
  }
  if (previous.data && previous.data.source_authority_id !== receipt.id) throw new Error("Disposable Hammer receipt changed.");
  const mediaId = "hammer-import:" + receipt.id;
  hashes[`${hammerId}:${mediaPath}`] = mediaSignature;
  const segments = Array.from({ length: 8 }, (_, index) => ({ segment_id: `fixture-segment-${index + 1}`, speaker: index % 2 ? "S2" : "S1", text: `Authenticated browser fixture segment ${index + 1}.`, start_sec: index * 3.5, end_sec: index * 3.5 + 3 }));
  hashes[`${hammerId}:${transcriptPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, transcriptPath, "application/json", canonicalJsonBytes({
    schema_version: 1,
    transcript_id: `fixture-transcript-${hammerId}`,
    media_id: mediaId,
    media_signature: mediaSignature,
    prepared_at: now,
    structure: "speaker_turns",
    source_media_ref: { media_id: mediaId, kind: "recording_audio", source_hint: "cloud", cloud_uri: mediaPath, byte_size: wav.byteLength, duration_ms: 30000, sha256: mediaSignature },
    diarization: { label_scheme: "forge-neutral-speakers.v1", labels: ["S1", "S2"], raw_labels: ["S1", "S2"], version: "browser-fixture.v1", provider: "openai", provider_request_id: null, model: null },
    confidence_flags: [],
    segments,
  }));
  hashes[`${hammerId}:${editorPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, editorPath, "application/json", jsonBytes({ schema_version: 1, session_id: `fixture-session-${hammerId}`, source_mode: "tongs", preview_mode: "edit-aware", transcript_source_id: `fixture-transcript-${hammerId}`, selected_segment_id: null, selected_overlay_row_id: null, media_ref: { media_id: mediaId, kind: "recording_audio", source_hint: "cloud", cloud_uri: mediaPath, duration_ms: 30000 }, workspace_mapping: null, media_source_label: "authenticated browser fixture", visual_preview: { white_balance: 0, color_amount: 0, background_blur: false }, last_opened_at: now }));
  hashes[`${hammerId}:${timelinePath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, timelinePath, "application/json", canonicalJsonBytes({ version: 2, revision: 1, updated_at: now, source_mode: "packaging", selected_clip_id: null, assets: [], lanes: [], clips: [], packaging: { version: 1, intro_asset_id: null, outro_asset_id: null, intro_source: null, outro_source: null } }));
  hashes[`${hammerId}:${placementsPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, placementsPath, "application/json", canonicalJsonBytes({ schema_version: 1, status: "not_started", source_refs: [], uncertainty_flags: [], placements: [] }));
  hashes[`${hammerId}:${audioPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, audioPath, "application/json", canonicalJsonBytes({ schema_version: 1, status: "not_started", prepared_passes: [], source_artifact_paths: [], settings_summary: {}, analysis: null, audio_edit: null, source_media_id: null, source_media_signature: null, processor_version: "forge-v1.2.0/audio-polish.v4", prepared_at: null, output_local_relpath: null, output_workpiece_path: null, output_mime_type: null, output_duration_ms: null, failure_code: null, failure_reason: null }));
  hashes[`${hammerId}:${authorityPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, authorityPath, "application/json", canonicalJsonBytes({ schema_version: 1, workspace_id: workspaceId, workpiece_id: hammerId, canonical_recording_id: recordingId, recording_revision_id: revisionId, authority: { schema_version: 1, workspace_id: workspaceId, workpiece_id: hammerId, graph_id: `fixture-authority-${hammerId}`, graph_version: 1, operation_order: [], operations: [], created_at: now, updated_at: now } }));
  hashes[`${hammerId}:${historyPath}`] = await uploadWorkpieceFile(admin, config.bucket, hammerId, historyPath, "application/json", jsonBytes({ version: 1, workpieceId: hammerId, sessionId: `fixture-session-${hammerId}`, baseRevisionId: `fixture-base-${revisionId}`, createdAt: now, updatedAt: now, headEntryId: null, entries: [], checkpoints: [], undoStack: [], redoStack: [], metadata: { fixture_namespace: BROWSER_FIXTURE_NAMESPACE } }));
  if (!previous.data) await requireSuccess(tongs.from("canonical_recordings").insert({ id: recordingId, workspace_id: workspaceId, workpiece_id: hammerId, media_id: mediaId, media_path: mediaPath, media_signature: mediaSignature, media_content_type: "audio/wav", media_bytes: wav.byteLength, media_duration_ms: 30000, source_kind: "hammer_import", source_authority_id: receipt.id, status: "sealed", sealed_at: now, baseline_transcript_path: transcriptPath, created_by: userId, updated_by: userId }), "Canonical recording");
  await requireSuccess(tongs.from("recording_revisions").upsert({ id: revisionId, workspace_id: workspaceId, workpiece_id: hammerId, canonical_recording_id: recordingId, status: "active", label: "Authenticated browser fixture", editor_session_path: editorPath, revision_transcript_path: transcriptPath, audio_polish_path: audioPath, visual_timeline_path: timelinePath, visual_placements_path: placementsPath, history_path: historyPath, editorial_authority_path: authorityPath, editorial_authority_fingerprint: hashes[`${hammerId}:${authorityPath}`], editorial_authority_revision: 1, created_by: userId, updated_by: userId }), "Hammer revision");
  await requireSuccess(tongs.from("episodes").update({ canonical_recording_id: recordingId, active_revision_id: revisionId, updated_at: now }).eq("id", hammerId), "Hammer pointers");
  const { session } = authenticated;
  const workspaceCache = [{ id: workspaceId, name: `[fixture] Browser Release ${config.projectRef}`, role: "owner", createdAt: now }];
  const storageState = { cookies: [], origins: [{ origin: config.origin, localStorage: [{ name: "forge-auth", value: JSON.stringify(session) }, { name: "forge_workspace_id_v1", value: workspaceId }, { name: "barstock_workspace_id", value: workspaceId }, { name: "forge_workspaces_cache_v1", value: JSON.stringify(workspaceCache) }] }] };
  fs.mkdirSync(path.dirname(config.authPath), { recursive: true }); fs.writeFileSync(config.authPath, `${JSON.stringify(storageState, null, 2)}\n`);
  const manifest: BrowserFixtureManifest = { schema_version: BROWSER_FIXTURE_SCHEMA, fixture_namespace: BROWSER_FIXTURE_NAMESPACE, project_ref: config.projectRef, user_id: userId, org_id: orgId, workspace_id: workspaceId, hearth_workpiece_id: hearthId, ready_workpiece_ids: readyIds, hammer_workpiece_id: hammerId, hammer_recording_id: recordingId, hammer_revision_id: revisionId, artifact_hashes: hashes, provisioned_at: now, verified_at: null };
  fs.mkdirSync(path.dirname(config.manifestPath), { recursive: true }); fs.writeFileSync(config.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export async function verifyBrowserFixtures(): Promise<BrowserFixtureManifest> {
  const config = loadFixtureConfig();
  if (!fs.existsSync(config.manifestPath)) throw new Error("Browser fixture manifest is missing. Run browser:fixtures:provision.");
  const manifest = validateBrowserFixtureManifest(JSON.parse(fs.readFileSync(config.manifestPath, "utf8")), config.projectRef);
  const { client, session, user } = await signIn(config);
  if (user.id !== manifest.user_id) throw new Error("Authenticated fixture user does not match the manifest.");
  // Workpiece objects are private: browsers read through authenticated Tongs,
  // not direct Storage RLS (which only authorizes other scoped asset classes).
  const { createTongsCommitApiHandler } = await import("../../../packages/tongs/src/workpiece-commit-api.ts");
  const handler = createTongsCommitApiHandler({ supabaseUrl: config.supabaseUrl, supabaseServiceRoleKey: config.serviceKey });
  const evidence = await verifyBrowserFixtureRecords(client, manifest, createFixtureArtifactReader(handler, session.access_token));
  const verified = { ...manifest, verified_at: new Date().toISOString() };
  fs.writeFileSync(config.manifestPath, `${JSON.stringify(verified, null, 2)}\n`);
  const receipt = sanitizeFixtureDiagnostic({ schema_version: BROWSER_FIXTURE_SCHEMA, project_ref: config.projectRef, fixture_namespace: BROWSER_FIXTURE_NAMESPACE, verified_at: verified.verified_at, user_id: user.id, workspace_id: manifest.workspace_id, workpiece_ids: [manifest.hearth_workpiece_id, ...manifest.ready_workpiece_ids, manifest.hammer_workpiece_id], checks: { authentication: true, membership_rls: true, owner_role: true, plan_entitlement_rls: true, episodes_rls: true, ready_candidates: 2, hammer_transcript_segments: evidence.transcriptSegments, transcript_hash: evidence.transcriptHash, canonical_recording: true, active_revision: true, authenticated_storage_hashes: evidence.verifiedObjects, editor_session: true, visual_timeline: true, history: true }, session_expires_at: session.expires_at ?? null });
  fs.mkdirSync(path.dirname(config.receiptPath), { recursive: true }); fs.writeFileSync(config.receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
  return verified;
}

type FixtureArtifactReader = (workpieceId: string, filePath: string) => Promise<Uint8Array>;

export function createFixtureArtifactReader(handler: (request: Request) => Promise<Response>, accessToken: string): FixtureArtifactReader {
  if (!accessToken.trim()) throw new Error("Authenticated fixture token is missing.");
  return async (workpieceId, filePath) => {
    const url = new URL(`http://127.0.0.1/tongs/workpieces/${encodeURIComponent(workpieceId)}/read-file`);
    url.searchParams.set("path", filePath); url.searchParams.set("encoding", "binary");
    const response = await handler(new Request(url, { headers: { "x-forge-user-authorization": `Bearer ${accessToken}` } }));
    if (!response.ok) throw new Error(`Authenticated fixture Storage retrieval failed: ${filePath} (HTTP ${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

// Registry queries use the signed-in client; byte reads must use the existing
// Tongs handler with the same actor. No service-role-only read fallback.
export async function verifyBrowserFixtureRecords(client: SupabaseClient, manifest: BrowserFixtureManifest, readArtifact: FixtureArtifactReader) {
  if (manifest.hearth_workpiece_id === manifest.hammer_workpiece_id) throw new Error("Hearth and Hammer fixture identities must differ.");
  const userTongs = client.schema("tongs");
  const entitlement = await userTongs.from("account_balances").select("user_id,plan_item_id,plan_entitled").eq("user_id", manifest.user_id).maybeSingle();
  if (entitlement.error || entitlement.data?.plan_item_id !== "creator" || entitlement.data.plan_entitled !== true) throw new Error("Fixture plan entitlement is missing or inaccessible through RLS.");
  const membership = await userTongs.from("workspace_members").select("workspace_id,role").eq("workspace_id", manifest.workspace_id).eq("user_id", manifest.user_id).maybeSingle();
  if (membership.error || membership.data?.workspace_id !== manifest.workspace_id || membership.data.role !== "owner") throw new Error("Fixture workspace owner membership is missing through normal RLS.");
  const episodes = await userTongs.from("episodes").select("id,workspace_id,canonical_recording_id,active_revision_id").in("id", [manifest.hearth_workpiece_id, ...manifest.ready_workpiece_ids, manifest.hammer_workpiece_id]);
  if (episodes.error || episodes.data?.length !== 4 || episodes.data.some((row) => row.workspace_id !== manifest.workspace_id)) throw new Error("Fixture workpieces are missing, cross-workspace, or inaccessible through RLS.");
  const hammer = episodes.data.find((row) => row.id === manifest.hammer_workpiece_id);
  if (hammer?.canonical_recording_id !== manifest.hammer_recording_id || hammer.active_revision_id !== manifest.hammer_revision_id) throw new Error("Hammer workpiece recording/revision pointers are stale.");
  const ready = await userTongs.from("current_workpiece_ready_scripts").select("workpiece_id,script_path").eq("workspace_id", manifest.workspace_id).in("workpiece_id", manifest.ready_workpiece_ids);
  if (ready.error || ready.data?.length !== 2) throw new Error("Fixture Ready candidates are incomplete through normal RLS.");
  const revision = await userTongs.from("recording_revisions").select("id,workspace_id,workpiece_id,status,canonical_recording_id,revision_transcript_path,editor_session_path,audio_polish_path,visual_timeline_path,visual_placements_path,history_path,editorial_authority_path").eq("id", manifest.hammer_revision_id).maybeSingle();
  const rev = revision.data;
  if (revision.error || !rev || rev.id !== manifest.hammer_revision_id || rev.workspace_id !== manifest.workspace_id || rev.workpiece_id !== manifest.hammer_workpiece_id || rev.canonical_recording_id !== manifest.hammer_recording_id || rev.status !== "active") throw new Error("Hammer fixture revision identity/status is missing or stale.");
  const canonical = await userTongs.from("canonical_recordings").select("id,workspace_id,workpiece_id,media_id,media_path,media_signature,media_bytes,media_duration_ms,status,sealed_at,baseline_transcript_path,source_kind,source_authority_id").eq("id", manifest.hammer_recording_id).eq("workpiece_id", manifest.hammer_workpiece_id).maybeSingle();
  const recording = canonical.data;
  if (canonical.error || !recording || recording.id !== manifest.hammer_recording_id || recording.workspace_id !== manifest.workspace_id || recording.workpiece_id !== manifest.hammer_workpiece_id || recording.status !== "sealed" || !recording.sealed_at || recording.media_duration_ms < 25000) throw new Error("Hammer canonical recording is missing or malformed through normal RLS.");
  if (recording.source_kind !== "hammer_import" || !recording.source_authority_id ||
      recording.media_id !== "hammer-import:" + recording.source_authority_id) {
    throw new Error("Hammer fixture import identity is missing or stale.");
  }
  const source = await userTongs.from("current_workpiece_recorded_takes")
    .select("workspace_id,workpiece_id,media_hash,media_bytes,media_path,source_kind,source_authority_id")
    .eq("workspace_id", manifest.workspace_id).eq("workpiece_id", manifest.hammer_workpiece_id)
    .eq("source_kind", "hammer_import").eq("source_authority_id", recording.source_authority_id).maybeSingle();
  if (source.error || !source.data || source.data.media_hash !== recording.media_signature ||
      source.data.media_bytes !== recording.media_bytes || source.data.media_path !== recording.media_path) {
    throw new Error("Hammer fixture import evidence is unavailable or mismatched through authenticated access.");
  }
  const paths = [rev.revision_transcript_path, rev.editor_session_path, rev.audio_polish_path, rev.visual_timeline_path, rev.visual_placements_path, rev.history_path, rev.editorial_authority_path, recording.media_path];
  if (paths.some((value) => !readString(value)) || new Set(paths).size !== paths.length) throw new Error("Required Hammer artifact path is missing or duplicated.");
  if (recording.baseline_transcript_path !== rev.revision_transcript_path) throw new Error("Fixture baseline transcript is not the active revision transcript.");
  const required = new Map<string, string[]>([
    [manifest.hearth_workpiece_id, ["script/script.md", "hearth/drafts.v1.json"]],
    ...manifest.ready_workpiece_ids.map((id): [string, string[]] => [id, ["script/script.md"]]),
    [manifest.hammer_workpiece_id, paths as string[]],
  ]);
  const objects = new Map<string, Buffer>();
  for (const [workpieceId, requiredPaths] of required) {
    const files = await userTongs.from("workpiece_files").select("workpiece_id,path,revision,storage_bucket,storage_key,hash_algo,hash_value,bytes").eq("workpiece_id", workpieceId).in("path", requiredPaths);
    if (files.error || files.data?.length !== requiredPaths.length) throw new Error("Required fixture artifact registry is incomplete through RLS.");
    for (const filePath of requiredPaths) {
      const row = files.data.find((file) => file.path === filePath);
      const key = `${workpieceId}:${filePath}`;
      const legacyKey = `workpieces/${workpieceId}/${filePath}`;
      const immutableScriptKey = filePath === "script/script.md" && typeof row?.storage_key === "string"
        && new RegExp(`^workpieces/${workpieceId}/script/publications/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/script\\.md$`).test(row.storage_key);
      if (!row || row.workpiece_id !== workpieceId || row.storage_bucket !== "forge-workpieces" || (row.storage_key !== legacyKey && !immutableScriptKey) || row.hash_algo !== "sha256" || !/^[a-f0-9]{64}$/.test(row.hash_value ?? "") || manifest.artifact_hashes[key] !== row.hash_value) throw new Error("Fixture registry/manifest identity or hash mismatch.");
      const bytes = Buffer.from(await readArtifact(workpieceId, filePath));
      if (bytes.length !== row.bytes || sha256(bytes) !== row.hash_value) throw new Error(`Downloaded fixture bytes/hash mismatch: ${filePath}`);
      if (filePath.endsWith(".json")) JSON.parse(bytes.toString("utf8"));
      objects.set(key, bytes);
    }
  }
  const transcriptKey = `${manifest.hammer_workpiece_id}:${rev.revision_transcript_path}`;
  const transcript = JSON.parse(objects.get(transcriptKey)!.toString("utf8"));
  const media = objects.get(`${manifest.hammer_workpiece_id}:${recording.media_path}`)!;
  if (!Array.isArray(transcript.segments) || transcript.segments.length < 6 || transcript.media_id !== recording.media_id || transcript.media_signature !== recording.media_signature || transcript.source_media_ref?.media_id !== recording.media_id || transcript.source_media_ref?.sha256 !== recording.media_signature || transcript.source_media_ref?.cloud_uri !== recording.media_path || transcript.source_media_ref?.byte_size !== recording.media_bytes || transcript.source_media_ref?.duration_ms !== recording.media_duration_ms || media.length !== recording.media_bytes || sha256(media) !== recording.media_signature) throw new Error("Fixture transcript/media identity or signature mismatch.");
  return { transcriptSegments: transcript.segments.length, transcriptHash: manifest.artifact_hashes[transcriptKey], verifiedObjects: objects.size };
}

export async function cleanBrowserFixtures(confirm: boolean): Promise<void> {
  if (!confirm) throw new Error("Fixture cleanup requires --confirm-fixture-destruction.");
  const config = loadFixtureConfig();
  if (!fs.existsSync(config.manifestPath)) throw new Error("Browser fixture manifest is missing; refusing an unscoped cleanup.");
  const manifest = validateBrowserFixtureManifest(JSON.parse(fs.readFileSync(config.manifestPath, "utf8")), config.projectRef);
  const admin = createClient(config.supabaseUrl, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }); const tongs = admin.schema("tongs");
  const workpieceIds = [manifest.hearth_workpiece_id, ...manifest.ready_workpiece_ids, manifest.hammer_workpiece_id];
  const scope = await tongs.from("episodes").select("id,workspace_id,creation_origin").in("id", workpieceIds);
  if (scope.error || scope.data?.length !== workpieceIds.length || scope.data.some((row) => row.workspace_id !== manifest.workspace_id || row.creation_origin !== BROWSER_FIXTURE_NAMESPACE)) throw new Error("Fixture cleanup scope proof failed; no records were removed.");
  const workspace = await tongs.from("workspaces").select("id,name,org_id").eq("id", manifest.workspace_id).maybeSingle();
  if (workspace.error || !workspace.data || workspace.data.org_id !== manifest.org_id || !workspace.data.name.startsWith("[fixture]")) throw new Error("Fixture workspace scope proof failed; no records were removed.");
  const authenticated = await signIn(config);
  if(authenticated.user.id !== manifest.user_id) throw new Error("Fixture cleanup actor mismatch.");
  const { createTongsCommitService } = await import("../../../packages/tongs/src/workpiece-commit-api.ts");
  const service = createTongsCommitService({supabaseUrl:config.supabaseUrl,supabaseServiceRoleKey:config.serviceKey,bucket:config.bucket});
  for(const workpieceId of workpieceIds) {
    const row = await tongs.from("episodes").select("deleted_at,archived_at,creation_origin").eq("id",workpieceId).eq("workspace_id",manifest.workspace_id).maybeSingle();
    if(row.error || !row.data || row.data.creation_origin !== BROWSER_FIXTURE_NAMESPACE) throw new Error("Fixture cleanup episode scope mismatch.");
    if(row.data.deleted_at) continue;
    if(!row.data.archived_at) await service.archiveWorkpiece(workpieceId,{workspace_id:manifest.workspace_id,reason:"Disposable browser fixture cleanup"},{userAccessToken:authenticated.session.access_token});
    await service.deleteWorkpiece(workpieceId,{workspace_id:manifest.workspace_id,deletion_mode:"full_delete"},{userAccessToken:authenticated.session.access_token});
    const objects = await admin.storage.from(config.bucket).list(`workpieces/${workpieceId}`,{limit:1000});
    if(objects.error || objects.data?.length) throw new Error("Fixture cleanup left scoped Storage artifacts.");
  }
  const remaining = await tongs.from("workpiece_files").select("workpiece_id").in("workpiece_id",workpieceIds);
  if(remaining.error || remaining.data?.length) throw new Error("Fixture cleanup left registry artifacts.");
  // Retain admission identities, workspace, tombstones and immutable receipts.
  // The job-owned database is removed by the existing guarded CI teardown.
  for (const target of [config.manifestPath, config.receiptPath, config.authPath]) if (fs.existsSync(target)) fs.rmSync(target);
}

export function readFixtureManifestForEnvironment(env: NodeJS.ProcessEnv = process.env): BrowserFixtureManifest | null {
  const configured = readString(env.FORGE_BROWSER_FIXTURE_MANIFEST); const manifestPath = path.resolve(getNurseryRoot(), configured ?? DEFAULT_MANIFEST_PATH);
  if (!fs.existsSync(manifestPath)) return null;
  return validateBrowserFixtureManifest(JSON.parse(fs.readFileSync(manifestPath, "utf8")));
}

export function applyFixtureManifestToEnvironment(env: NodeJS.ProcessEnv = process.env): BrowserFixtureManifest | null {
  const manifest = readFixtureManifestForEnvironment(env); if (!manifest) return null;
  env.FORGE_TEST_WORKSPACE_ID = manifest.workspace_id; env.FORGE_TEST_WORKPIECE_ID = manifest.hearth_workpiece_id;
  env.FORGE_TEST_HAMMER_WORKSPACE_ID = manifest.workspace_id; env.FORGE_TEST_HAMMER_WORKPIECE_ID = manifest.hammer_workpiece_id;
  return manifest;
}
