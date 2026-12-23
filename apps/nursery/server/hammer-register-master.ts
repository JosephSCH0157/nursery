import crypto from "node:crypto";
import type { CanonicalAssetId } from "@forge/tongs/canonical-asset-authority";
import type { HammerRenderRequestContext } from "../scripts/hammer-studio-rack-render";

export function masterRegistrar(supabaseService: {
  auth: { getUser(token: string): Promise<{ data: { user: {id: string} | null }; error: unknown }> };
  schema(name: "tongs"): unknown;
}, rawAuthorization: string, bucket = "forge-workpieces"): NonNullable<HammerRenderRequestContext["commitFinalAudioMaster"]> {
  return async (commitArgs) => {
    const accessToken = rawAuthorization.replace(/^Bearer\s+/i, "").trim();
    if (!accessToken) throw new Error("Final audio master commit requires authenticated user authority.");
    const userResult = await supabaseService.auth.getUser(accessToken);
    const actorId = userResult.data.user?.id ?? null;
    if (userResult.error || !actorId) throw new Error("Final audio master actor could not be verified.");
    const rpc = supabaseService.schema("tongs") as unknown as { rpc(name: string, args: Record<string, unknown>): Promise<{ data: unknown; error: { message?: string } | null }> };
    const identity = commitArgs.identity;
    const begun = await rpc.rpc("begin_hammer_audio_render", {
      p_operation_id: identity.render_job_id,
      p_operation_fingerprint: identity.operation_fingerprint,
      p_workspace_id: commitArgs.request.workspace_id,
      p_workpiece_id: commitArgs.request.workpiece_id,
      p_recording_revision_id: identity.recording_revision_id,
      p_composition_revision: identity.composition_revision,
      p_composition_fingerprint: identity.composition_fingerprint,
      p_render_plan_fingerprint: identity.render_plan_fingerprint,
      p_renderer_version: identity.renderer_version,
      p_output_profile_id: identity.output_profile_id,
      p_actor_id: actorId,
    });
    if (begun.error) throw new Error(begun.error.message ?? "Final audio render reservation failed.");
    if (!["started", "replay"].includes(String((begun.data as { disposition?: unknown })?.disposition))) throw new Error("Render identity conflict.");
    const contentHash = crypto.createHash("sha256").update(commitArgs.bytes).digest("hex");
    const storageBucket = bucket;
    const storageKey = `workpieces/${commitArgs.request.workpiece_id}/${commitArgs.outputWorkpiecePath}`;
    const committed = await rpc.rpc("commit_hammer_audio_master", {
      p_operation_id: identity.render_job_id,
      p_operation_fingerprint: identity.operation_fingerprint,
      p_path: commitArgs.outputWorkpiecePath,
      p_mime_type: commitArgs.mimeType,
      p_byte_size: commitArgs.bytes.byteLength,
      p_content_hash: contentHash,
      p_storage_bucket: storageBucket,
      p_storage_key: storageKey,
      p_duration_ms: commitArgs.durationMs,
      p_render_evidence: commitArgs.renderEvidence,
    });
    if (committed.error) throw new Error(committed.error.message ?? "Final audio master commit failed.");
    const receipt = committed.data as { asset?: Record<string, unknown> } | null;
    const asset = receipt?.asset;
    const canonicalAssetId = typeof asset?.id === "string" ? asset.id as CanonicalAssetId : null;
    if (!canonicalAssetId || asset?.content_hash !== contentHash || asset.storage_bucket !== storageBucket
      || asset.storage_key !== storageKey || asset.workpiece_id !== commitArgs.request.workpiece_id
      || asset.workspace_id !== commitArgs.request.workspace_id || asset.bytes !== commitArgs.bytes.byteLength
      || asset.path !== commitArgs.outputWorkpiecePath || asset.mime_type !== commitArgs.mimeType
      || asset.operation_id !== identity.render_job_id || asset.operation_fingerprint !== identity.operation_fingerprint)
      throw new Error("Final audio master registration does not match the rendered asset.");
    const acknowledgedResultFingerprint = crypto.createHash("sha256").update(JSON.stringify({ render_job_id: identity.render_job_id, asset_id: canonicalAssetId, content_hash: contentHash })).digest("hex");
    return {
      workspace_id: commitArgs.request.workspace_id,
      workpiece_id: commitArgs.request.workpiece_id,
      recording_revision_id: identity.recording_revision_id,
      composition_revision: identity.composition_revision,
      composition_fingerprint: identity.composition_fingerprint,
      render_job_id: identity.render_job_id,
      render_plan_fingerprint: identity.render_plan_fingerprint,
      renderer_version: identity.renderer_version,
      output_profile_id: identity.output_profile_id,
      acknowledged_result_fingerprint: acknowledgedResultFingerprint,
      dsp_fingerprint: commitArgs.request.dsp_plan.dspFingerprint,
      render_fingerprint: commitArgs.request.render_identity.renderFingerprint,
      exact_audio_receipt_fingerprint: typeof (commitArgs.renderEvidence.exact_audio_receipt as { receiptFingerprint?: unknown } | undefined)?.receiptFingerprint === "string" ? (commitArgs.renderEvidence.exact_audio_receipt as { receiptFingerprint: string }).receiptFingerprint : undefined,
      canonical_asset_id: canonicalAssetId,
      canonical_content_hash: contentHash,
      storage_bucket: storageBucket,
      storage_key: storageKey,
      mime_type: commitArgs.mimeType,
      duration_ms: commitArgs.durationMs,
      readiness: "ready" as const,
    };
  };
}
