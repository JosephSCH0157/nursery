import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { probeMediaWithForgeFfmpeg, type ForgeFfmpegClientConfig } from "../forge-ffmpeg-client";

type Scope = { workspace: string; workpiece: string; asset: string; hash: string; bucket: string;
  kind: string; path: string; key: string; bytes: number; mime: string;
  original: {width: number | null; height: number | null; duration_ms: unknown; has_duration: boolean} };
type Measurement = { width: number; height: number } | { duration_ms: number };

export async function inspectHammerInput(bytes: Buffer, mime: string, hash: string, worker: ForgeFfmpegClientConfig): Promise<Measurement> {
  if (createHash("sha256").update(bytes).digest("hex") !== hash) throw Error("Changed media bytes");
  if (mime.startsWith("image/")) {
    const sharp = (await import("sharp")).default;
    const image = sharp(bytes, { limitInputPixels: 4096 * 4096, failOn: "warning" });
    const header = await image.metadata();
    if (!["png","jpeg","webp"].includes(header.format) || mime !== "image/" + header.format
      || (header.pages ?? 1) !== 1 || (header.orientation ?? 1) !== 1) throw Error("Ambiguous image format");
    // Force complete decode, including the final rows. Header hints are insufficient.
    const { info } = await image.raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height };
  }
  if (!mime.startsWith("video/")) throw Error("No trusted measurement for this format");
  const inspection = await probeMediaWithForgeFfmpeg({ client: worker, sourceBytes: new Uint8Array(bytes), contentType: mime });
  if (!inspection.videoDurationMs || !Number.isSafeInteger(inspection.videoDurationMs) || inspection.videoDurationMs <= 0) throw Error("Invalid media duration");
  return { duration_ms: inspection.videoDurationMs };
}

// Internal operator entry only. No HTTP route or automatic repair on playback.
// Supply the previously approved identity, never dimensions from a caller.
export async function repairHammerInput(service: SupabaseClient, token: string, scope: Scope,
  operation: string, worker: ForgeFfmpegClientConfig) {
  const { data, error } = await service.auth.getUser(token);
  const actor = data.user?.id;
  if (error || !actor) throw Error("Authentication required");
  const db = service.schema("tongs");
  const admitted = await db.rpc("require_account_admission", { p_user_id: actor });
  const member = await db.from("workspace_members").select("role").eq("workspace_id",scope.workspace).eq("user_id",actor).single();
  if (admitted.error || member.error || !["editor","admin","owner"].includes(member.data?.role)) throw Error("Editor required");
  const result = await db.from("assets").select("id,workspace_id,workpiece_id,path,storage_bucket,storage_key,mime_type,bytes,content_hash,asset_kind,width,height,metadata_json")
    .eq("workspace_id",scope.workspace).eq("workpiece_id",scope.workpiece).eq("id",scope.asset).eq("status","ready")
    .eq("variant_kind","original").in("provenance_classification",["canonical_native","legacy_resolved"])
    .in("asset_kind",["image_map_candidate_image","reference_visual_image","reference_clip_video","source_desk_video","broll_candidate_video"]).single();
  if (result.error || !result.data) throw Error("Unverified asset");
  const { width, height, metadata_json: meta, ...identity } = result.data;
  const original = scope.original;
  const unchanged = width === original.width && height === original.height
    && Object.hasOwn(meta,"duration_ms") === original.has_duration && (meta.duration_ms ?? null) === original.duration_ms;
  const { storage_key: key, path, bytes, content_hash: hash, mime_type: mime } = identity;
  if (hash !== scope.hash || identity.storage_bucket !== scope.bucket || !(bytes > 0 && bytes <= 128 * 1024 * 1024)
    || !path || path.split("/").some((s: string) => !s || s === "." || s === ".." || /[\\:%]/.test(s))
    || !key.startsWith("workpieces/" + scope.workpiece + "/") || key.split("/").some((s:string) => !s || s === "." || s === ".." || /[\\:%]/.test(s))
    || key !== scope.key || path !== scope.path || mime !== scope.mime || identity.asset_kind !== scope.kind || bytes !== scope.bytes) throw Error("Asset relationship mismatch");
  const object = await service.storage.from(scope.bucket).download(key);
  if (object.error || object.data?.size !== bytes) throw Error("Unverified object");
  const measured = await inspectHammerInput(Buffer.from(await object.data.arrayBuffer()), mime, hash, worker);
  // A lost acknowledgement may be replayed only with the original manifest.
  if (!unchanged && ("width" in measured ? width !== measured.width || height !== measured.height
    : meta.duration_ms !== measured.duration_ms)) throw Error("Unexpected metadata drift");
  const receipt = await db.rpc("repair_missing_asset_metadata", {
    p_operation: operation, p_actor: actor, p_workspace: scope.workspace, p_workpiece: scope.workpiece,
    p_asset: scope.asset, p_identity: identity, p_original: original, p_measured: measured,
  });
  if (receipt.error || receipt.data !== operation) throw Error("Repair not acknowledged");
  const read = await db.rpc("resolve_canonical_asset_authority", {
    p_workspace_id: scope.workspace, p_expected_workpiece_id: scope.workpiece, p_canonical_asset_id: scope.asset,
    p_expected_content_hash: hash, p_expected_storage_bucket: scope.bucket, p_expected_storage_key: key,
    p_required_asset_kind: identity.asset_kind, p_expected_path: path,
  });
  if (read.error || read.data?.state !== "ready" || read.data.canonical_asset_id !== scope.asset
    || ("width" in measured ? read.data.intrinsic_width !== measured.width || read.data.intrinsic_height !== measured.height
      : read.data.duration_ms !== measured.duration_ms)) throw Error("Canonical reread required");
  return operation;
}
