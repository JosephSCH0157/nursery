import { useState } from "react";
import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";

export function HammerRecordingJoins({graph,selected,valid,editable,add,remove}:{
  graph:HammerEditorialAuthorityGraph|null;selected:HammerTranscriptSegment|null|undefined;
  valid:boolean;editable:boolean;add:(type:"crossfade",seconds:number)=>void;remove:(id:string)=>void;
}) {
  const [seconds,setSeconds]=useState("0.6");
  const rows=graph?.operations.flatMap(({operation_id:id,lifecycle,instruction:i})=>
    lifecycle==="active" && i.type==="crossfade"?[{id,at:i.end_sec,d:i.duration_sec}]:[])??[];
  if (!rows.length && !selected) return null;
  return <details>
    <summary>{valid?"Recording crossfades":"Review crossfades before export"} ({rows.length})</summary>
    <p>Blend the selected recording segment into its neighbor. The program shortens by the overlap.
      Both segments must meet and have enough uncut time. Keep dips and audio fades outside the incoming handle.</p>
    <label>Overlap in seconds <input type="number" step="any" value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>
    <button type="button" disabled={!editable || !selected || !(Number(seconds)>0)}
      onClick={()=>add("crossfade",Number(seconds))}>Blend at {selected?.end_sec ?? "–"} s</button>
    {rows.map(r=><div key={r.id}>{r.d} s crossfade {r.at==null?"with unknown timing":"at "+r.at+" s"}{" "}
      <button type="button" disabled={!editable} onClick={()=>remove(r.id)}>Remove crossfade</button></div>)}
  </details>;
}
