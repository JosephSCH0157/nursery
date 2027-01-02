import {cloudMediaUrl} from "../../../../packages/tongs/src/server/media-cloud";
import {verifyRecordingStream} from "../../../../packages/tongs/src/server/hammer-stream";
import { createTongsCommitService } from "../../../../packages/tongs/src/workpiece-commit-api";
import { storageReleasePauseResponse } from "../../../../supabase/functions/_shared/storage-release-pause";
import { createClient } from "@supabase/supabase-js";
import { createNetlifyTongsFunction } from "./_tongs-handler";
import { readForgeFfmpegClientConfig } from "../../server/forge-ffmpeg-client";
import { resolveTongsRuntimeConfig } from "../../server/tongs/tongs-runtime-config";
import { masterRegistrar } from "../../server/hammer-register-master";
import type {HammerRenderRequestContext} from "../../scripts/hammer-studio-rack-render";
import { hammerAudioGateway } from "../../server/hammer-audio-gateway";

const tongs = createNetlifyTongsFunction();
export default async function handler(req: Request, context?: { deploy?: { context?: string } }) {
  const paused = storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE);
  if (paused) return paused;
  const config = readForgeFfmpegClientConfig();
  const runtime = resolveTongsRuntimeConfig();
  if (!config || runtime.missing.length) return Response.json({ ok: false }, { status: 503 });
  const { supabaseUrl, supabaseServiceRoleKey, bucket = "forge-workpieces" } = runtime.options;
  const user = req.headers.get("x-forge-user-authorization");
  const service = createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const actor=req.method==="POST" && user && /^Bearer \S+$/i.test(user)
    ? (await service.auth.getUser(user.slice(7))).data.user : null;
  if (req.method === "POST" && !actor)
    return Response.json({ ok: false }, { status: 401 });
  const renderContext: HammerRenderRequestContext={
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
  };
  // Select this rehearsal transport only for the verified owner. Tongs
  // independently rechecks both admission and current editorial authority.
  const owner=actor && process.env.FORGE_HAMMER_REFERENCE_AUDIO==="1"
    ? await service.schema("tongs").from("account_authority_classifications")
      .select("account_class").eq("user_id",actor.id).maybeSingle() : null;
  if(owner?.error)return Response.json({ok:false},{status:503});
  if(owner?.data?.account_class==="owner"){
    const writer=createTongsCommitService(runtime.options);
    renderContext.commitWave=async(request,path,wave,event,checkOnly)=>{
      if(storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE))throw Error("Storage paused.");
      // Repeat the same active revision, recording digest and editor checks
      // immediately before publishing immutable bytes.
      const revalidate=async()=>{
        if(storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE))throw Error("Storage paused.");
        wave.checkTime();
        await renderContext.fileInputs!(request);
        wave.checkTime();
      };
      await revalidate();
      if(checkOnly){
        const cloud=process.env.FORGE_MEDIA_CLOUD==="1"&&actor?await cloudMediaUrl(service.schema("tongs"),actor.id,
          request.workspace_id,request.workpiece_id,"workpieces/"+request.workpiece_id+"/"+path,"audio/wav"):null;
        const signed=cloud?{data:{signedUrl:cloud.url},error:null}:await writer.fileStorage(wave.signal).from(bucket)
          .createSignedUrl("workpieces/"+request.workpiece_id+"/"+path,60);
        if(signed.error || !signed.data?.signedUrl || !await verifyRecordingStream(
            await fetch(signed.data.signedUrl,{redirect:"error",signal:wave.signal}),wave.file.size,wave.sha256,"audio/wav"))
          throw Error("Stored master changed.");
      }else await writer.commitHammerWave(request.workpiece_id,request.workspace_id,user!.slice(7),path,{...wave,revalidate,authority:request.final_audio_identity??undefined},event);
      await revalidate();
    };
    renderContext.fileInputs=async request=>{
      const selected=await service.schema("tongs").from("episodes").select("active_revision_id,canonical_recording_id")
        .eq("id",request.workpiece_id).eq("workspace_id",request.workspace_id).single();
      if(selected.error || !selected.data?.canonical_recording_id || !request.source_sha256 ||
         selected.data.active_revision_id!==request.final_audio_identity?.recording_revision_id)throw Error("Stale recording.");
      const play=await renderContext.tongs!(new URL("/tongs/workspaces/"+encodeURIComponent(request.workspace_id)+
        "/workpieces/"+encodeURIComponent(request.workpiece_id)+"/hammer/playable-media",req.url),{
        method:"POST",headers:{"x-forge-user-authorization":user!,"content-type":"application/json"},
        body:JSON.stringify({canonical_recording_id:selected.data.canonical_recording_id,
          recording_revision_id:selected.data.active_revision_id,source_sha256:request.source_sha256,reference_audio:true})});
      if(!play.ok)throw Error("Recording authority unavailable.");
      const media=(await play.json()).data;
      if(!media.byte_size || media.source_sha256!==request.source_sha256 ||
        media.recording_revision_id!==selected.data.active_revision_id || media.media_path!==request.canonical_workpiece_path)
        throw Error("Recording identity mismatch.");
      const references=[{path:media.media_path,url:media.url,bytes:media.byte_size,sha256:media.source_sha256}];
      for(const part of request.bookends??[]){
        const path=await renderContext.packagePath!(request,part);
        const row=await service.schema("tongs").from("assets").select("bytes").eq("id",part.id).eq("status","ready")
          .eq("workspace_id",request.workspace_id).eq("workpiece_id",request.workpiece_id).eq("content_hash",part.hash).single();
        const key="workpieces/"+request.workpiece_id+"/"+path;
        const cloud=process.env.FORGE_MEDIA_CLOUD==="1"&&actor?await cloudMediaUrl(service.schema("tongs"),actor.id,
          request.workspace_id,request.workpiece_id,key,"audio/wav"):null;
        const link=cloud?{data:{signedUrl:cloud.url}}:await service.storage.from(bucket).createSignedUrl(key,120);
        if(!row.data?.bytes || !link.data?.signedUrl)throw Error("Soundtrack unavailable.");
        references.push({path,url:link.data.signedUrl,bytes:row.data.bytes,sha256:part.hash});
      }
      return references;
    };
  }
  return hammerAudioGateway(req,config,renderContext);
}
