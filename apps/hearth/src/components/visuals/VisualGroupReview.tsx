import { useEffect, useState } from "react";
import { visualGroupRequest } from "../../lib/hearth-broll-v2-authority";

type Cue = { kind: string; id: string; start: number; end: number; estimateMs: number | null };
type Decision = { id: string; basis: [Cue, Cue]; state: "approved" | "declined" };
type Context = { items: Cue[]; decisions: Decision[]; editable: boolean };
const identity = (c: Pick<Cue,"kind"|"id">) => c.kind + ":" + c.id;

export function recommendPairs(context: Context) {
  const taken = new Set(context.decisions.filter(d => d.state === "approved").flatMap(d => d.basis.map(identity)));
  return context.items.flatMap((a, index) => context.items.slice(index + 1).flatMap(b => {
    const decision = context.decisions.find(d => identity(d.basis[0]) === identity(a) && identity(d.basis[1]) === identity(b));
    // The estimates guide review only. Hammer checks the actual files.
    const near = b.start <= a.end || (a.estimateMs && (b.start - a.start) <= a.estimateMs * 0.014);
    if (!decision && (!near || taken.has(identity(a)) || taken.has(identity(b)))) return [];
    return [{ a, b, decision }];
  }));
}

export function VisualGroupReview(props: {
  workspaceId: string; workpieceId: string; items: Array<{kind: string; id: string; focus: string; description: string}>;
}) {
  const {workspaceId, workpieceId} = props;
  const [context, setContext] = useState<Context>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void visualGroupRequest("visual_group_context", { p_workspace_id: workspaceId, p_workpiece_id: workpieceId }, controller.signal)
      .then(async response => {
        if (!response.ok) throw Error();
        const value: Context = await response.json();
        if (!controller.signal.aborted) setContext(value);
      }).catch(() => { if (!controller.signal.aborted) setError("Pairing decisions are unavailable. Refresh to check the latest plan."); });
    return () => controller.abort();
  }, [workspaceId, workpieceId, revision]);

  async function decide(a: Cue, b: Cue, prior: Decision | undefined, state: Decision["state"]) {
    if (saving || !context?.editable) return;
    setSaving(true);
    setError("");
    try {
      const response = await visualGroupRequest("decide_visual_group", {
        p_workspace_id: workspaceId, p_workpiece_id: workpieceId, p_basis: [a,b],
        p_expected: prior?.id ?? null, p_decision: state, p_operation: crypto.randomUUID(),
      });
      if (!response.ok) throw Error();
    } catch {
      setError("Could not confirm your decision. Check the refreshed plan before trying again.");
    } finally {
      setContext(undefined);
      refresh(value => value + 1);
      setSaving(false);
    }
  }
  const labels = new Map(props.items.map(i => [identity(i), i.description || i.focus]));
  const pairs = context && recommendPairs(context).filter(({a,b}) => labels.has(identity(a)) && labels.has(identity(b)));
  return <>
    {error && <p role="status">{error}</p>}
    {!!pairs?.length && <details>
      <summary>Review simultaneous visuals ({pairs.length})</summary>
      <p>These cues are close together. Pair them if they tell the story better together. Timing is provisional until Hammer checks the media. This does not order media.</p>
      {pairs.map(({a,b,decision}) => <div key={identity(a) + "/" + identity(b)}>
        <p>{labels.get(identity(a))} + {labels.get(identity(b))}</p>
        <strong>{decision?.state === "approved" ? "Paired" : decision ? "Separate" : "Suggested"}</strong>
        {context?.editable && <>
          {decision?.state !== "approved" && <button type="button" disabled={saving} onClick={() => void decide(a,b,decision,"approved")}>Show together</button>}
          {decision?.state !== "declined" && <button type="button" disabled={saving} onClick={() => void decide(a,b,decision,"declined")}>Keep separate</button>}
        </>}
      </div>)}
    </details>}
  </>;
}
