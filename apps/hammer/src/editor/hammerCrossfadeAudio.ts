import type { WaveCut } from "./hammerWaveformCuts";

export function checkCrossfades(input:unknown):WaveCut[] {
  if (!Array.isArray(input) || input.length>1000) throw Error("Invalid crossfade schedule");
  let available = 0;
  return input.map(row=>{
    const {startSec,endSec} = row ?? {};
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec<available-.000001
      || startSec<0 || endSec-startSec<2/30-.000001) throw Error("Invalid crossfade handles");
    available = 2*endSec-startSec;
    return {startSec,endSec};
  });
}

// Split after per-source processing so trims, disabled segments and gain
// apply before the overlap. Work on the same 48 kHz clock as the master.
export function mixCrossfades(source:string, ranges:WaveCut[], seconds:number) {
  if (!ranges.length) return {source,seconds};
  const joins = checkCrossfades(ranges);
  if (!source.endsWith("[outa]")) throw Error("Missing program output");
  const rate = 48000;
  const seams = joins.map(j=>Math.round(j.endSec*rate));
  const labels = Array.from({length:joins.length+1},(_,i)=>"[side"+i+"]");
  const pieces = labels.map((label,i)=>label+"atrim=start_sample="+(seams[i-1]??0)+
    (i<joins.length ? ":end_sample="+seams[i] : "")+",asetpts=PTS-STARTPTS[part"+i+"]");
  const mixes = joins.map((j,i)=>{
    const n = Math.round((j.endSec-j.startSec)*rate);
    if (seams[i]!+n>Math.round(seconds*rate)+1 || seams[i]!-n<(seams[i-1]??0)) throw Error("Insufficient crossfade source");
    const name = i===joins.length-1 ? "outa" : "mix"+i;
    return (i ? "[mix"+(i-1)+"]" : "[part0]")+"[part"+(i+1)+"]acrossfade=ns="+n+":c1=tri:c2=tri["+name+"]";
  });
  return {source:[source.slice(0,-6)+",aresample=48000,asplit="+labels.length+labels.join(""),...pieces,...mixes].join(";"),
    seconds:seconds-joins.reduce((sum,j)=>sum+j.endSec-j.startSec,0)};
}
