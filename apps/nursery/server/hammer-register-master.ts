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
    if(!Buffer.isBuffer(commitArgs.bytes))commitArgs.bytes.checkTime();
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
    const bytes=commitArgs.bytes;
    // Reserve before Storage. An interrupted upload can resume only against
    // this operation and the same immutable bytes. Do not terminally fail a
    // replayable operation on an uncertain external acknowledgement.
    if(!Buffer.isBuffer(bytes)){
      const row=(begun.data as {operation?:Record<string,unknown>})?.operation;
      if(!row || row.operation_id!==identity.render_job_id || row.operation_fingerprint!==identity.operation_fingerprint ||
        row.created_by!==actorId || row.workspace_id!==commitArgs.request.workspace_id ||
        row.workpiece_id!==commitArgs.request.workpiece_id || row.recording_revision_id!==identity.recording_revision_id ||
        row.composition_revision!==identity.composition_revision || row.composition_fingerprint!==identity.composition_fingerprint ||
        row.render_plan_fingerprint!==identity.render_plan_fingerprint || row.renderer_version!==identity.renderer_version ||
        row.output_profile_id!==identity.output_profile_id || !["pending","rendering","completed"].includes(String(row.state)) ||
        !commitArgs.publishWave)throw Error("Audio registration identity changed.");
      if(row.state==="completed"){
        const asset=(row.receipt_json as {asset?:Record<string,unknown>})?.asset;
        if(!asset || asset.content_hash!==bytes.sha256 || asset.bytes!==bytes.file.size ||
          asset.path!==commitArgs.outputWorkpiecePath)throw Error("Audio replay conflict.");
      }
      bytes.checkTime();
      await commitArgs.publishWave(row.state==="completed");
      bytes.checkTime();
    }
    const contentHash=Buffer.isBuffer(bytes)?crypto.createHash("sha256").update(bytes).digest("hex"):bytes.sha256;
    const byteSize=Buffer.isBuffer(bytes)?bytes.byteLength:bytes.file.size;
    const storageBucket = bucket;
    const storageKey = `workpieces/${commitArgs.request.workpiece_id}/${commitArgs.outputWorkpiecePath}`;
    const committed = await rpc.rpc("commit_hammer_audio_master", {
      p_operation_id: identity.render_job_id,
      p_operation_fingerprint: identity.operation_fingerprint,
      p_path: commitArgs.outputWorkpiecePath,
      p_mime_type: commitArgs.mimeType,
      p_byte_size: byteSize,
      p_content_hash: contentHash,
      p_storage_bucket: storageBucket,
      p_storage_key: storageKey,
      p_duration_ms: commitArgs.durationMs,
      p_render_evidence: commitArgs.renderEvidence,
    });
    if (committed.error) throw new Error(committed.error.message ?? "Final audio master commit failed.");
    const receipt = committed.data as { asset?: Record<string, unknown> } | null;
    let asset = receipt?.asset;
    if(!Buffer.isBuffer(bytes)){
      // commit can return a historical receipt. Read through the current
      // relationship before treating either a first result or a replay as ready.
      const resolved=await rpc.rpc("resolve_hammer_audio_master",{
        p_operation_id:identity.render_job_id,p_operation_fingerprint:identity.operation_fingerprint,
      });
      const row=resolved.data as {disposition?:string;operation?:{output_asset_id?:string};asset?:Record<string,unknown>}|null;
      const live=row?.asset;
      const metadata=live?.metadata_json as Record<string,unknown>|undefined;
      if(resolved.error || row?.disposition!=="resolved" || !live || live.status!=="ready" ||
        live.asset_kind!=="hammer_audio_master" || live.id!==row.operation?.output_asset_id || live.id!==asset?.id ||
        metadata?.recording_revision_id!==identity.recording_revision_id || metadata.duration_ms!==commitArgs.durationMs ||
        metadata.output_profile_id!==identity.output_profile_id)throw Error("Audio master is no longer ready.");
      asset=live;
    }
    const canonicalAssetId = typeof asset?.id === "string" ? asset.id as CanonicalAssetId : null;
    if (!canonicalAssetId || asset?.content_hash !== contentHash || asset.storage_bucket !== storageBucket
      || asset.storage_key !== storageKey || asset.workpiece_id !== commitArgs.request.workpiece_id
      || asset.workspace_id !== commitArgs.request.workspace_id || asset.bytes !== byteSize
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
