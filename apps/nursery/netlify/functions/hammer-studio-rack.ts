import { createClient } from "@supabase/supabase-js";
import { createNetlifyTongsFunction } from "./_tongs-handler";
import { readForgeFfmpegClientConfig } from "../../server/forge-ffmpeg-client";
import { resolveTongsRuntimeConfig } from "../../server/tongs/tongs-runtime-config";
import { masterRegistrar } from "../../server/hammer-register-master";
import { hammerAudioGateway } from "../../server/hammer-audio-gateway";

const tongs = createNetlifyTongsFunction();
export default async function handler(req: Request, context?: { deploy?: { context?: string } }) {
  const config = readForgeFfmpegClientConfig();
  const runtime = resolveTongsRuntimeConfig();
  if (!config || runtime.missing.length) return Response.json({ ok: false }, { status: 503 });
  const { supabaseUrl, supabaseServiceRoleKey, bucket = "forge-workpieces" } = runtime.options;
  const user = req.headers.get("x-forge-user-authorization");
  const service = createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (req.method === "POST" && (!user || !/^Bearer \S+$/i.test(user) || !(await service.auth.getUser(user.slice(7))).data.user))
    return Response.json({ ok: false }, { status: 401 });
  return hammerAudioGateway(req, config, {
    origin: new URL(req.url).origin, authorization: null, userAuthorization: user,
    tongs: (url, init) => tongs(new Request(url, init), context),
    packagePath: async (scope, part) => {
      const {data:a,error} = await service.schema("tongs").from("assets")
        .select("path,storage_bucket,storage_key,asset_kind,metadata_json,provenance_classification")
        .eq("workspace_id",scope.workspace_id).eq("workpiece_id",scope.workpiece_id).eq("id",part.id)
        .eq("status","ready").eq("content_hash",part.hash).eq("variant_kind","original").single();
      const duration = Number(a?.metadata_json?.duration_ms);
      if (error || !a || a.storage_bucket !== bucket || a.storage_key !== "workpieces/"+scope.workpiece_id+"/"+a.path
        || !["canonical_native","legacy_resolved"].includes(a.provenance_classification)
        || !(part.override ? ["source_desk_audio"] : ["source_desk_audio","source_desk_video","broll_candidate_video","reference_clip_video"]).includes(a.asset_kind)
        || !Number.isSafeInteger(duration) || duration < part.durationMs || part.fullSource && duration !== part.durationMs)
        throw Error("Invalid audio package authority");
      return a.path;
    },
    commitFinalAudioMaster: masterRegistrar(service, user ?? "", bucket),
  });
}
