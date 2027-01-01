import { useLayoutEffect, useRef, type RefObject } from "react";
import { cutTime, type WaveCut } from "./hammerWaveformCuts";
import { joinPreviewInput,setPreviewProgramGain } from "./hammerStudioRackNativePreview";
import { needsPlaybackAdvance } from "./hammerAudioEditPlayback";
import { fadeGain } from "./hammerAudioFade";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";

type Preview = {
  audio:RefObject<HTMLVideoElement|null>; video:RefObject<HTMLVideoElement|null>;
  enabled:boolean; time:number; offset:number; duration:number;
  joins:WaveCut[]; cuts:WaveCut[]; graph:HammerEditorialAuthorityGraph|null;
  segments:HammerTranscriptSegment[]; toSource:(t:number)=>number; toTransport:(t:number)=>number;
  progress:(t:number)=>void; warn:(message:string)=>void;
};

export function programGain(p:Pick<Preview,"segments"|"graph">, at:number, segmentGain=true) {
  let db=0;
  for (const s of p.segments) if (at>=s.start_sec && at<s.end_sec) {
    if (s.is_disabled) return 0;
    if (segmentGain) db+=s.gain_db??0;
  }
  for (const {lifecycle,instruction:i} of p.graph?.operations??[]) {
    if (lifecycle==="active" && i.type==="audio_duck" && at>=i.start_sec && at<i.end_sec) db+=i.duck_gain_db;
  }
  return 10**(Math.max(-24,Math.min(24,db))/20);
}

// The outgoing element owns the clock. Stage only the next handle, using
// the same source mapping as seek, then retire it at the skip boundary.
export function useHammerProgramEnvelope(p:Preview) {
  const current=useRef(p);
  const refresh=useRef<(()=>void)|undefined>(undefined);
  useLayoutEffect(()=>{current.current=p; refresh.current?.();});
  useLayoutEffect(()=>{
    if (!p.enabled) return;
    let frame=0, level=1, disposed=false;
    let primary:HTMLVideoElement|null=null;
    let incoming:HTMLVideoElement|null=null, picture:HTMLVideoElement|null=null;
    let mix:ReturnType<typeof joinPreviewInput>=null;
    function release() {
      mix?.release(); mix=null;
      if (primary) setPreviewProgramGain(primary,1);
      for (const el of new Set([incoming,picture])) if (el) {
        el.pause(); el.removeAttribute("src"); el.load(); el.remove();
      }
      incoming=picture=null;
      if (primary?.dataset.hammerEnvelope) {
        primary.volume=level;
        delete primary.dataset.hammerEnvelope;
      }
    }
    function stage(original:HTMLVideoElement,visible:boolean) {
      const el=document.createElement("video");
      el.muted=true; el.playsInline=true; el.preload="auto";
      el.setAttribute("aria-hidden","true");
      el.crossOrigin=original.crossOrigin;
      el.src=original.currentSrc||original.src;
      if (visible) {
        el.dataset.hammerIncoming="true"; el.className="hammer-preview-media";
        el.style.pointerEvents="none"; el.style.opacity="0";
        original.after(el);
      }
      return el;
    }
    function update() {
      const v=current.current;
      const source=v.audio.current, video=v.video.current;
      if (primary!==source || incoming && incoming.src!==(source?.currentSrc||source?.src)) release();
      primary=source;
      if (!source || !v.enabled) return;
      const at=source.paused?v.time:v.toTransport(source.currentTime)-v.offset;
      if (!source.dataset.hammerEnvelope) level=source.volume;
      const join=v.joins.find(j=>at>=j.startSec-1 && at<j.endSec);
      let envelope=1;
      for (const {lifecycle,instruction:i} of v.graph?.operations??[]) {
        if (lifecycle==="active" && i.type==="fade_audio")
          envelope*=fadeGain({start:cutTime(i.start_sec,v.cuts),end:cutTime(i.end_sec,v.cuts),curve:i.fade_curve??"linear"},
            cutTime(at,v.cuts),cutTime(v.duration,v.cuts));
      }
      let alpha=0;
      if (join && (source.currentSrc||source.src)) {
        incoming??=stage(source,source===video);
        mix??=joinPreviewInput(source,incoming);
        if (video && video!==source && video.src) picture??=stage(video,true);
        const elapsed=Math.max(0,at-join.startSec);
        const target=v.toSource(v.offset+join.endSec+elapsed);
        alpha=elapsed/(join.endSec-join.startSec);
        for (const el of [incoming,picture]) if (el) {
          if (!el.seeking && Math.abs(el.currentTime-target)>(source.paused ? .001 : 1/30)) el.currentTime=target;
          el.playbackRate=source.playbackRate;
          if (source.paused || at<join.startSec) el.pause();
          else if (el.paused && !el.dataset.failed) void el.play().catch(()=>{
            if (disposed || !el.src || source.paused) return;
            el.dataset.failed="1";
            current.current.warn("Crossfade preview could not play. Pause and seek back to review the join.");
          });
        }
        incoming.muted=source.muted || alpha===0 || incoming.seeking;
        const nextGain=alpha*envelope*programGain(v,join.endSec+elapsed);
        if (mix) mix.gain.value=nextGain;
        incoming.volume=level*(mix?1:Math.min(1,nextGain));
        (picture??incoming).style.opacity=String(Math.min(1,elapsed/(join.endSec-join.startSec-1/30)));
      } else if (incoming) release();
      const raw=(1-alpha)*envelope*programGain(v,at,!source.dataset.hammerExact);
      // An exact monitor already contains segment gain. The overlap uses
      // live rack processing, with an independent gain for each handle.
      const attached=setPreviewProgramGain(source,Math.max(1,raw));
      const gain=attached && raw>1 ? 1 : Math.min(1,raw);
      if (gain<1 || source.dataset.hammerEnvelope) {
        source.volume=level*gain;
        if (gain<1) source.dataset.hammerEnvelope="active";
        else delete source.dataset.hammerEnvelope;
      }
      if (!source.paused && !source.seeking && v.cuts.some(c=>needsPlaybackAdvance(at,c))) v.progress(source.currentTime);
    }
    function tick() {
      update();
      if (!disposed && primary && !primary.paused) frame=requestAnimationFrame(tick);
      else frame=0;
    }
    refresh.current=()=>{
      update();
      if (primary && !primary.paused && !frame) frame=requestAnimationFrame(tick);
    };
    const start=()=>refresh.current?.();
    const media=current.current.audio.current;
    media?.addEventListener("playing",start);
    refresh.current();
    return ()=>{media?.removeEventListener("playing",start); disposed=true; refresh.current=undefined; cancelAnimationFrame(frame); release();};
  },[p.enabled]);
}
