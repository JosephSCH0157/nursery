import { requestHammerVideoMaster } from "../../server/tongs/hammer-video-transport";
import { promisify } from "node:util";
import { audioBookends,type Bookend } from "../../../hammer/src/lib/hammerAudioBookends";
import { execFile,execFileSync } from "node:child_process";
import { readFileSync,writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { buildHammerBaseMediaProjection } from "../../../hammer/src/composition/hammerBaseMediaComposition";
import { projectLegacyHammerCompositionV2 } from "../../../hammer/src/composition/hammerLegacyCompositionProjection";
import { compileHammerRenderPlan } from "../../../hammer/src/composition/hammerRenderPlanV1";
import { projectBackgroundTracks } from "../../../hammer/src/editor/hammerBackgroundProjection";
import { crossfadePlan } from "../../../hammer/src/editor/hammerWaveformCuts";
import { backgroundRenderBody, buildBackgroundTimeline } from "../../server/tongs/hammer-background-timeline";
import { hammerVisualTimelineReducer } from "../../../hammer/src/visuals/state/hammerVisualReducer";
import type {HammerVisualAsset,HammerVisualClip} from "../../../hammer/src/visuals/model/hammerVisualTypes";
import { createDefaultSemanticAnchor,createEmptyVisualTimelineState } from "../../../hammer/src/visuals/model/hammerVisualDefaults";
import { buildHammerVisualTimelineSaveRequest, loadHammerVisualTimelineStateFromSnapshot } from "../../../hammer/src/visuals/persistence/hammerVisualTimelinePersistence";
import { migrateLegacyPlacementRecordToAsset, migrateLegacyPlacementRecordToClip } from "../../../hammer/src/visuals/model/hammerVisualMigrations";
import { projectEditorialAuthorityGraphFromEditPlan } from "../../../hammer/src/editor/hammerRenderAssembly";
import { createCrossfadeInstruction } from "../../../hammer/src/editor/hammerAuthorityOps";

const digest=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
const ff=(...args:string[])=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-y",...args],{maxBuffer:16*1024*1024});
const probe=(file:string)=>JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",file],{encoding:"utf8"})).streams;
const saved=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const id=(i:number)=>"10000000-0000-4000-8000-"+String(i+1).padStart(12,"0");
const now="2027-01-01T00:00:00Z";
const motion=["fade_in","fade_out","fade_in_out","flip_in","flip_out","shutter_in","shutter_out","shutter_in_fade_out"] as const;

// No external networking. The only server is the authenticated worker on container loopback.
export async function rehearse(endpoint:string,token:string,render:(source:Buffer,duration:number,joins:{startSec:number;endSec:number}[],pack?:{bookends:Bookend[];intro:Buffer;outro:Buffer})=>Promise<Buffer>) {
  const hd=process.env.HAMMER_FULL_HD==="1";
  const width=hd?1920:640, height=hd?1080:360;
  const peak=()=>Number(readFileSync("/sys/fs/cgroup/memory.peak","utf8").trim());
  if (process.env.HAMMER_REHEARSAL_CASE) assert.ok(["legacy-A","legacy-B","current"].includes(process.env.HAMMER_REHEARSAL_CASE));
  for (const [name,length,count,intro] of [["legacy-A",420,30,6],["legacy-B",300,3,7.168],["current",360,4,7.168]] as const) {
    if (process.env.HAMMER_REHEARSAL_CASE && process.env.HAMMER_REHEARSAL_CASE!==name) continue;
    const began=Date.now(), seam=length/2, overlap=.6;
    console.log("START",name,length,width,height);
    const camera="/tmp/"+name+".mp4";
    await promisify(execFile)("ffmpeg",["-loglevel","error","-y","-f","lavfi","-i","color=red:s="+width+"x"+height+":r=30:d="+seam,"-f","lavfi","-i","color=lime:s="+width+"x"+height+":r=30:d="+seam,
      "-f","lavfi","-i","sine=frequency=400:sample_rate=48000:duration="+seam,"-f","lavfi","-i","sine=frequency=900:sample_rate=48000:duration="+seam,
      "-filter_complex","[0:v][2:a][1:v][3:a]concat=n=2:v=1:a=1[base][a];"+(hd?
        "color=white:s=180x90:r=30[marker];[base][marker]overlay=x='mod(n*12,1740)':y=840:shortest=1[v]":"[base]null[v]"),"-map","[v]","-map","[a]","-c:v","libx264","-preset","veryfast","-threads:v","2","-c:a","aac",camera]);
    const source=readFileSync(camera);
    const graph=projectEditorialAuthorityGraphFromEditPlan({workspaceId:"ws",workpieceId:name,sessionId:name,
      editPlan:{edit_plan_id:name,version:"1",created_at:now,updated_at:now,source_transcript_id:"tx",instructions:[
        createCrossfadeInstruction({segmentId:"left",nextSegmentId:"right",durationSec:overlap,startSec:seam-overlap,endSec:seam})
      ]}});
    const {valid,joins,cuts}=crossfadePlan(saved(graph),length,[],[{segment_id:"left",start_sec:0,end_sec:seam},{segment_id:"right",start_sec:seam,end_sec:length}]);
    assert.ok(valid && joins.length===1);
    const wav=await render(source,length,joins);
    const audio="/tmp/"+name+".wav";
    writeFileSync(audio,wav);
    const sec=length-overlap;
    assert.ok(Math.abs(Number(probe(audio)[0].duration)-sec)<.002);
    ff("-i",audio,"-f","null","-");
    const files=new Map<string,Buffer>();
    const parts=Array.from({length:count+2},(_,i)=>{
      const role=i===0?"intro":i===1?"outro":null;
      const image=!role && i<count;
      const path="assets/"+id(i)+(image?".png":".mp4");
      const file="/tmp/"+path.slice(7);
      const duration=role==="intro"?7.168:role?2:4;
      if(image) ff("-f","lavfi","-i","color=0x"+(0x2020ff+i*0x030000).toString(16)+":s=1536x1024","-frames:v","1","-threads","1",file);
      else ff("-f","lavfi","-i","color="+(role?"blue":"yellow")+":s=320x180:r=30","-f","lavfi","-i","sine=frequency=600:sample_rate=48000","-t",String(duration),"-c:v","libx264","-threads:v","1","-c:a","aac",file);
      const data=readFileSync(file);
      files.set(id(i),data);
      const start=role==="intro"?0:role?length:10+10*Math.floor((i-2)/2);
      const record={placement_id:"position-"+i,entry_id:"entry-"+i,anchor_segment_id:"left",matched_segment_ids:["left"],anchor_text:null,
        asset_id:id(i),asset_ref:id(i),canonical_asset_id:id(i),canonical_asset_state:"canonical_proven" as const,canonical_asset_content_hash:digest(data),
        asset_path:path,storage_key:null,label:"Synthetic "+i,visual_mode:role?"packaging_"+role:image?"image":"broll",start_sec:start,
        end_sec:start+(role==="intro"?intro:duration),confidence:null,timing_source:"ordered_fallback" as const,status:"placed" as const,
        ingest_state:"approved" as const,uncertainty_flags:[],overlay_z_index:i+1,overlay_opacity:1,animation_preset:role?"none" as const:motion[i%8]!,
        overlay_geometry:{x:i%2?.7:0,y:0,width:.3,height:.3,anchor:"top_left" as const}};
      const arg={record,asset_id:id(i)};
      const kind=image?"image" as const:"broll" as const;
      const asset:HammerVisualAsset=name==="current"?{
        asset_id:id(i),asset_ref:id(i),canonical_asset_id:id(i),authority_state:"canonical_proven",authority_content_hash:digest(data),
        label:record.label,path,storage_key:null,kind,mime_type:image?"image/png":"video/mp4",source_mode:role?"packaging":"manual",
        roles:["timeline_visual"],updated_at:now,
      }:{...migrateLegacyPlacementRecordToAsset(arg),kind};
      const clip:HammerVisualClip=name==="current"?{
        clip_id:record.placement_id,asset_id:id(i),canonical_asset_id:id(i),canonical_asset_state:"canonical_proven",lane_id:"lane:primary",
        label:record.label,entry_id:null,visual_mode:record.visual_mode,confidence:null,placement_status:"placed",ingest_state:"approved",
        uncertainty_flags:[],start_sec:start,end_sec:start+duration,geometry:record.overlay_geometry,animation:{preset:record.animation_preset},
        opacity:1,z_index:i+1,enabled:true,locked:false,source_mode:asset.source_mode,updated_at:now,
        anchor_hint:{anchor_segment_id:null,matched_segment_ids:[],anchor_text:null,anchor_label:null,detached:false},
        semantic_anchor:createDefaultSemanticAnchor({origin:"hammer_timeline"}),
        divergence:{state:"not_comparable",start_delta_sec:null,end_delta_sec:null},
      }:migrateLegacyPlacementRecordToClip(arg);
      return {asset,clip:{...clip,...(role?{system_type:role as "intro"|"outro",system_asset_id:id(i),system_managed:true}:{}),
          ...(role==="intro" && intro===6?{package_end_ms:6000}:{})},
        authority:{state:"ready",code:null,canonicalAssetId:id(i),workspaceId:"ws",assetKind:image?"source_desk_image":"source_desk_video",path,
          durationMs:image?null:duration*1000,scope:{kind:"workpiece",workpieceId:name,workspaceReusePolicy:"not_applicable"},contentHash:digest(data),
          storageBucket:"forge-workpieces",storageObjectKey:"workpieces/"+name+"/"+path,assetStatus:"ready",readyAt:now,mimeType:image?"image/png":"video/mp4",bytes:data.length}};
    });
    let state=createEmptyVisualTimelineState({assets:parts.map(p=>p.asset),clips:parts.map(p=>p.clip),
      packaging:{version:1,intro_asset_id:id(0),outro_asset_id:id(1),intro_source:"manual",outro_source:"manual"},
      lanes:[{lane_id:"lane:primary",label:"Visuals",clip_ids:parts.map(p=>p.clip.clip_id)}]});
    if(name==="current"){
      const packaging=state.packaging;
      state=hammerVisualTimelineReducer(createEmptyVisualTimelineState(),{type:"UPSERT_ASSETS",assets:parts.map(p=>p.asset),updated_at:now});
      for(const {clip} of parts) state=hammerVisualTimelineReducer(state,{type:"CREATE_CLIP",clip,updated_at:now});
      state=hammerVisualTimelineReducer(state,{type:"SET_PACKAGING_INTENT",packaging,updated_at:now});
    }
    const restored=loadHammerVisualTimelineStateFromSnapshot(saved({...buildHammerVisualTimelineSaveRequest({timeline:state}),visual_placements:{data:null},editor_session:{data:null}}));
    const bookends=audioBookends(restored);
    assert.equal(bookends?.length,2);
    const standalone=await render(source,length,joins,{bookends:bookends!,intro:files.get(id(0))!,outro:files.get(id(1))!});
    writeFileSync("/tmp/standalone.wav",standalone);
    assert.ok(Math.abs(Number(probe("/tmp/standalone.wav")[0].duration)-(sec+intro+2))<.002);
    ff("-i","/tmp/standalone.wav","-f","null","-");
    const base=buildHammerBaseMediaProjection({workspaceId:"ws",workpieceId:name,recordingRevisionId:"revision",canonicalRecordingId:"recording",
      mediaId:"camera",mediaPath:"camera.mp4",mediaSha256:digest(source),mimeType:"video/mp4",durationMs:length*1000,transcriptId:null,createdAt:now});
    const original=globalThis.fetch;
    Object.assign(globalThis,{window:globalThis,__forge_supabase_client__:{auth:{getSession:async()=>({access_token:"fixture"})}}});
    globalThis.fetch=async resource=>{
      const match=parts.find(p=>String(resource).includes(p.authority.canonicalAssetId));
      assert.ok(match);
      return Response.json({data:{authority:match.authority}});
    };
    const projection=await (async()=>{
      try {
        if(name==="legacy-A") {
          const unverified=saved(restored);
          for(const c of unverified.clips.slice(-2)) c.placement_status="uncertain";
          await assert.rejects(projectBackgroundTracks(base,graph,unverified,cuts),/Confirm/);
        }
        return await projectBackgroundTracks(base,graph,restored,cuts);
      } finally {globalThis.fetch=original; Reflect.deleteProperty(globalThis,"window"); Reflect.deleteProperty(globalThis,"__forge_supabase_client__");}
    })();
    const comp=saved({...projectLegacyHammerCompositionV2(projection),editorial_authority:{...graph}});
    const timeline=buildBackgroundTimeline(comp,compileHammerRenderPlan(comp));
    assert.equal(timeline.layers.length,count);
    const join=timeline.blends![0]!;
    assert.equal(join.end-join.start,18);
    const partsForWorker=backgroundRenderBody(timeline,{effect_kind:"none"},source,wav,null,timeline.assets.map(a=>files.get(a.id)!));
    const packetBytes=partsForWorker.reduce((sum,b)=>sum+b.byteLength,0);
    const started=Date.now();
    console.log("VIDEO",name,packetBytes);
    const {output,encodedEvidence}=await requestHammerVideoMaster({
      baseUrl:endpoint,callerId:"netlify",serviceToken:token,timeoutMs:1800000,maxAttempts:1,retryDelayMs:0,
    },partsForWorker);
    const renderMs=Date.now()-started;
    const evidence=JSON.parse(Buffer.from(encodedEvidence,"base64url").toString());
    const video="/tmp/"+name+"-master.mp4";
    writeFileSync(video,output);
    assert.equal(evidence.kernel,5);
    assert.equal(evidence.width,width);
    assert.equal(evidence.height,height);
    assert.equal(evidence.frame_count,Math.round((sec+intro+2)*30));
    const streams=probe(video);
    const track=streams.find((s:{codec_type:string})=>s.codec_type==="video");
    assert.deepEqual([track.width,track.height,track.avg_frame_rate,Number(track.nb_frames)],[width,height,"30/1",evidence.frame_count]);
    for(const s of streams) assert.ok(Math.abs(Number(s.duration)-evidence.frame_count/30)<1/30);
    ff("-i",video,"-map","0:v","-map","0:a","-f","null","-");
    // Decode a complete opening and closing animation cycle from each pair.
    if(name==="legacy-A"){
      for(let pair=0;pair<4;pair++){
        const left=timeline.layers[2*pair]!,right=timeline.layers[2*pair+1]!;
        assert.equal(left.start,right.start);
        const pixels=ff("-ss",String(left.start/30),"-i",video,"-frames:v","120","-vf","crop="+width+":2:0:"+52*(width/640),"-pix_fmt","rgb24","-f","rawvideo","-");
        for(const layer of [left,right]) {
          const center=Math.round((layer.rect[0]!+layer.rect[2]!/2)*width/100);
          const edge=center-52*(width/640);
          const blue=(tick:number,x:number)=>pixels[(tick*width*2+x)*3+2]!;
          assert.ok(blue(60,center)>190 && blue(60,edge)>190);
          for(const tick of [0,4,115,119]){
            const [opacity,width,inset]=layer.samples![Math.min(tick,119-tick)]![Number(tick>60)]!;
            const expected=opacity!*blue(60,center);
            assert.ok(Math.abs(blue(tick,center)-expected)<35,"Unexpected animation opacity "+pair+" "+tick);
            if(width!<.5 || inset!>.28) assert.ok(blue(tick,edge)<36,"Unmasked overlay edge");
          }
        }
      }
    }
    const frames=ff("-ss",String(join.start/30),"-i",video,"-frames:v","19","-vf","scale=1:1","-pix_fmt","rgb24","-f","rawvideo","-");
    assert.ok(frames[0]!>215 && frames[1]!<25 && Math.abs(frames[27]!-frames[28]!)<30 && frames[55]!>215,frames.toString("hex"));
    for(const f of [audio,video]) {
      const bytes=ff("-ss",String((f===video?Math.round(intro*30)/30:0)+seam-.35),"-i",f,"-t","0.1","-ac","1","-ar","48000","-f","s16le","-");
      const magnitude=(hz:number)=>Math.hypot(...[Math.sin,Math.cos].map(fn=>{
        let total=0;
        for(let i=0;i<4800;i++) total+=bytes.readInt16LE(i*2)*fn(2*Math.PI*hz*i/48000);
        return total/4800;
      }));
      assert.ok(Math.min(magnitude(400),magnitude(900))>400 && Math.abs(magnitude(400)/magnitude(900)-1)<.15);
    }
    if(process.env.HAMMER_SAVE_SYNTHETIC==="1"){
      for(const [ext,data] of [[".wav",wav],["-standalone.wav",standalone],[".mp4",readFileSync(video)]] as const)
        writeFileSync("/results/"+name+ext,data,{flag:"wx"});
    }
    console.log("PASS",name,{sec,width,height,packetBytes,renderMs,peakBytes:hd?peak():undefined,frames:evidence.frame_count,layers:count,wav:wav.length,mp4:readFileSync(video).length,elapsed:(Date.now()-began)/1000});
  }
}
