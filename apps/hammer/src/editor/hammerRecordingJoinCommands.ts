import type { HammerEditorStateSerializable as State } from "./hammerWorkspaceHistory";
import type { createHammerTransitionCommands } from "./hammerWorkspaceShellTransitionCommands";
import { createCrossfadeInstruction, setAuthorityOperationLifecycle } from "./hammerAuthorityOps";
import { crossfadePlan, waveformCuts } from "./hammerWaveformCuts";

type Commands = Parameters<typeof createHammerTransitionCommands>[0];

export function addRecordingJoin(args:Commands,before:State,seconds:number):State {
  const index=before.transcriptSegments.findIndex(s=>s.segment_id===before.selectedSegmentId);
  const segment=before.transcriptSegments[index], next=before.transcriptSegments[index+1];
  const failed = {...before,transcriptTimingHint:"Choose adjacent segments with enough uncut time on both sides, or shorten the crossfade."};
  if (!segment || !next || !Number.isFinite(seconds) || seconds<=0) return failed;
  const instruction = createCrossfadeInstruction({
    segmentId:segment.segment_id, nextSegmentId:next.segment_id, durationSec:seconds,
    startSec:Math.round((next.start_sec-seconds)*1e6)/1e6, endSec:next.start_sec,
  });
  const graph = args.appendAuthorityInstruction(before,instruction);
  const manual = waveformCuts(before.audioEdit,args.transcriptDurationSec,graph);
  if (!graph || !crossfadePlan(graph,args.transcriptDurationSec,manual,before.transcriptSegments).valid) return failed;
  return {...before,editorialAuthorityGraph:graph,transcriptTimingHint:"Crossfade added. The program is "+seconds+" seconds shorter."};
}

export function removeRecordingJoin(args:Commands,operationId:string) {
  args.applyHistoryMutation({label:"Remove crossfade",kind:"visual_adjustment",toolId:"video",immediatePersist:true,
    computeAfter:before=>{
      const graph=before.editorialAuthorityGraph;
      if (!graph?.operations.some(o=>o.operation_id===operationId && o.lifecycle==="active" && o.instruction.type==="crossfade")) return before;
      const next=setAuthorityOperationLifecycle({graph,operationId,lifecycle:"reverted"});
      return next?{...before,editorialAuthorityGraph:next,transcriptTimingHint:"Crossfade removed."}:before;
    }});
}
