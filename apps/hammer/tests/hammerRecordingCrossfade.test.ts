import assert from "node:assert/strict";
import test from "node:test";
import { projectEditorialAuthorityGraphFromEditPlan, type HammerRenderAssemblyResult } from "../src/editor/hammerRenderAssembly";
import { buildProgramSegments, canRenderProgramAudio } from "../src/editor/hammerFinalAudioRenderExecution";
import { createCrossfadeInstruction } from "../src/editor/hammerAuthorityOps";
import { crossfadePlan, applyWaveformCuts,rebaseWaveformEdit,waveformCuts } from "../src/editor/hammerWaveformCuts";
import { releaseCues } from "../src/lib/hammerSubtitleExports";
import { mixCrossfades } from "../src/editor/hammerCrossfadeAudio";
import { needsPlaybackAdvance } from "../src/editor/hammerAudioEditPlayback";
import { programGain } from "../src/editor/useHammerProgramEnvelope";
import { buildHammerBaseMediaProjection } from "../src/composition/hammerBaseMediaComposition";
import { projectBackgroundTracks } from "../src/editor/hammerBackgroundProjection";
import { projectLegacyHammerCompositionV2 } from "../src/composition/hammerLegacyCompositionProjection";
import { compileHammerRenderPlan } from "../src/composition/hammerRenderPlanV1";
import { buildBackgroundTimeline } from "../../nursery/server/tongs/hammer-background-timeline";

const now="2027-01-01T00:00:00Z";
function join(end=2,d=.5) {
  return createCrossfadeInstruction({segmentId:"a",nextSegmentId:"b",durationSec:d,startSec:end-d,endSec:end});
}
function graph(...instructions:ReturnType<typeof join>[]) {
  return projectEditorialAuthorityGraphFromEditPlan({workspaceId:"ws",workpieceId:"ep",sessionId:"session",
    editPlan:{edit_plan_id:"plan",version:"1",created_at:now,updated_at:now,source_transcript_id:"tx",instructions}});
}
const segments=[{segment_id:"a",start_sec:0,end_sec:2,text:"Left",speaker:"Host"},
  {segment_id:"b",start_sec:2,end_sec:5,text:"Right",speaker:"Host"}];
function assembly(){
  return {export_timeline:{final_duration_sec:5,visual_layers:[],unsupported_or_degraded_ops:[],
    transition_layers:[{kind:"crossfade",start_sec:1.5,end_sec:2}],
    audio_layers:[{kind:"primary_dialogue",start_sec:0,end_sec:5,posture:"authoritative"}],
    caption_timing_map:[{start_sec:2,end_sec:2.4}]}} as unknown as HammerRenderAssemblyResult;
}

test("preview consumes a join once even when the browser rounds the seek endpoint down", () => {
  const cut = { startSec: 2, endSec: 2.6 };
  assert.equal(needsPlaybackAdvance(1.999999, cut), false);
  assert.equal(needsPlaybackAdvance(2, cut), true);
  assert.equal(needsPlaybackAdvance(2.55, cut), true);
  assert.equal(needsPlaybackAdvance(2.599999, cut), false);
  assert.equal(needsPlaybackAdvance(2.6, cut), false);
  assert.equal(needsPlaybackAdvance(2.6, { startSec: 2.6, endSec: 3 }), true);
});

test("audio, program, caption and release clocks keep the incoming handle once",()=>{
  const saved=JSON.parse(JSON.stringify(graph(join())));
  const a=assembly();
  const cuts=applyWaveformCuts(a,null,saved,segments);
  assert.deepEqual(a.export_timeline.crossfades,[{startSec:1.5,endSec:2}]);
  assert.deepEqual(a.export_timeline.waveformCuts,[{startSec:2,endSec:2.5}]);
  assert.equal(a.export_timeline.final_duration_ms,4500);
  assert.deepEqual(a.export_timeline.caption_timing_map,[{start_sec:1.5,end_sec:1.9}]);
  assert.equal(canRenderProgramAudio(a,{blockingReasons:[],reviewReasons:[]}),true);
  assert.equal(buildProgramSegments(segments,a,saved,5000)[0]?.end_sec,5);
  for(const format of ["vtt","srt"] as const){
    const content=(format==="vtt"?"WEBVTT\n\n":"1\n")+"00:00:02.000 --> 00:00:02.400\nIncoming\n";
    const output=releaseCues({format,content} as Parameters<typeof releaseCues>[0],7.168,cuts);
    assert.match(output!.content,/08[.,]668 --> 00:00:09[.,]068\nIncoming/);
  }
  assert.equal(programGain({graph:saved,segments:[{...segments[1]!,is_disabled:true}]},2.1),0);
  assert.ok(programGain({graph:saved,segments:[{...segments[1]!,gain_db:6}]},2.1)>1.9);
});

test("ambiguous joins and cuts through either handle need a creator decision",()=>{
  for(const j of [{...join(),next_segment_id:"a"}, {...join(),start_sec:undefined},join(.2),join(2,.01)]){
    const a=assembly(),g=graph(j);
    applyWaveformCuts(a,null,g,segments);
    assert.equal(canRenderProgramAudio(a,{blockingReasons:[],reviewReasons:[]}),false);
    assert.throws(()=>buildProgramSegments(segments,a,g,5000),/crossfade/);
  }
  assert.equal(crossfadePlan(graph(join()),5,[],[{...segments[0]!,end_sec:1},segments[1]!]).valid,false);
  for (const startSec of [1.6,2.1]) assert.ok(!crossfadePlan(graph(join()),5,[{startSec,endSec:startSec+.1}]).valid);
  assert.ok(!crossfadePlan(graph(join(),join(2.6)),5,[]).valid);
  assert.throws(()=>mixCrossfades("anull[outa]",[{startSec:1,endSec:2},{startSec:2,endSec:3}],6));
  const mixed=mixCrossfades("anull[outa]",[{startSec:1,endSec:2},{startSec:4,endSec:4.5}],6);
  assert.equal(mixed.seconds,4.5);
  assert.match(mixed.source,/acrossfade=ns=48000.*acrossfade=ns=24000/);
});

test("overlapping cues sort chronologically and manual cuts remove only inaudible fade ranges",()=>{
  const a=assembly();
  const g=graph(join());
  const incoming=applyWaveformCuts(a,null,g,segments);
  const content="1\n00:00:01,800 --> 00:00:02,000\nOutgoing\n\n2\n00:00:02,000 --> 00:00:02,400\nIncoming\n";
  const result=releaseCues({format:"srt",content} as Parameters<typeof releaseCues>[0],0,incoming);
  assert.equal(result?.content,"1\n00:00:01,500 --> 00:00:01,900\nIncoming\n\n2\n00:00:01,800 --> 00:00:02,000\nOutgoing\n");
  const other=assembly();
  const fade={kind:"fade_audio",start_sec:.1,end_sec:.4,posture:"authoritative"};
  Object.assign(other.export_timeline,{audio_layers:[...other.export_timeline.audio_layers,fade],transition_layers:[fade]});
  applyWaveformCuts(other,{version:"v1",operations:[{id:"program:trim",type:"cut",start_sec:0,end_sec:.5}]},graph(),segments);
  assert.equal(other.export_timeline.audio_layers.length,1);
  assert.equal(other.export_timeline.transition_layers.length,0);
});

test("sequential edits rebase independent text and waveform cuts without double counting or clearing an unknown history",()=>{
  const edit={version:"v1" as const,operations:["cleanup:fillers:item:0","program:cleanup:retake:1","program:audio-cut:1"].map((id,i)=>({
    id,type:"cut" as const,start_sec:5+i*2,end_sec:6+i*2}))};
  const rebased=rebaseWaveformEdit(edit,[{startSec:1,endSec:2}]);
  const prior={operations:[{lifecycle:"active",instruction:{type:"ripple_delete",start_sec:1,end_sec:2}}]} as unknown as ReturnType<typeof graph>;
  const again=rebaseWaveformEdit(rebased,[{startSec:0,endSec:1}],prior);
  assert.deepEqual(waveformCuts(again,10,prior),[3,5,7].map(startSec=>({startSec,endSec:startSec+1})));
  const ambiguous=rebaseWaveformEdit(edit,[{startSec:0,endSec:1}],prior);
  const held=assembly();
  applyWaveformCuts(held,ambiguous,prior);
  assert.equal(held.export_timeline.ambiguousWaveform,true);
});

test("fractional join and 7.168 second introduction do not repeat the resumed source frame",async()=>{
  const g=graph(join(1.016,.1));
  const base=buildHammerBaseMediaProjection({workspaceId:"ws",workpieceId:"ep",recordingRevisionId:"rev",canonicalRecordingId:"rec",
    mediaId:"cam",mediaPath:"cam.mp4",mediaSha256:"a".repeat(64),mimeType:"video/mp4",durationMs:5000,transcriptId:null,createdAt:now});
  const projection=await projectBackgroundTracks(base,g,null,crossfadePlan(g,5,[]).cuts);
  const comp={...projectLegacyHammerCompositionV2(projection),editorial_authority:{...g}};
  const plan=compileHammerRenderPlan(comp);
  const camera=plan.operations.find(o=>o.kind==="video")!;
  const intro={...camera,operation_id:"intro",source_media_id:"intro",package_role:"intro" as const,
    source_start_sec:0,source_end_sec:7.168,start_sec:0,end_sec:7.168,payload:{}};
  const media={...comp.source_media[0]!,media_id:"intro",role:"intro" as const,duration_ms:7168,canonical_asset_id:"intro"};
  const result=buildBackgroundTimeline({...comp,source_media:[...comp.source_media,media]},{
    ...plan,duration_sec:plan.duration_sec+7.168,operations:[intro,...plan.operations.map(o=>({...o,start_sec:o.start_sec+7.168,end_sec:o.end_sec+7.168}))]});
  assert.deepEqual(result.blends,[{start:243,end:246,offset:30}]);
  assert.equal(result.clips.at(-1)?.offset,33);
});
