import { useState } from "react";
import { tongsFetch } from "../lib/tongsFetch";

type Take = { keep_id: string; captured_at: string; duration_ms: number | null; selected: boolean };
type Listing = { current_id: string | null; takes: Take[] };

function duration(ms: number | null) {
  if (!ms) return "Duration unavailable";
  const seconds = Math.round(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function RetainedTakePicker(props: {
  workspaceId: string;
  workpieceId: string;
  busy: boolean;
  onSelect: (selection: { keepId: string; currentId: string | null }) => Promise<void>;
}) {
  const [listing, setListing] = useState<Listing>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(false);
    setListing(undefined);
    try {
      const response = await tongsFetch(
        `/tongs/workspaces/${encodeURIComponent(props.workspaceId)}/workpieces/${encodeURIComponent(props.workpieceId)}/hammer/canonical-recording/retained-takes`,
        { method: "GET", cache: "no-store" },
      );
      if (!response.ok) throw new Error();
      const { data } = await response.json() as { data: Listing };
      if (!Array.isArray(data?.takes)) throw new Error();
      setListing(data);
    } catch { setError(true); }
    finally { setLoading(false); }
  }

  return <div>
    <button type="button" className="hammer-project-library__button" disabled={loading || props.busy}
      onClick={() => void refresh()}>{loading ? "Loading recordings…" : listing ? "Refresh recordings" : "Choose recording"}</button>
    {error && <p role="alert">Could not load recordings. Check your connection and editor access.</p>}
    {listing && !listing.takes.length && <p>No retained takes available.</p>}
    {listing && <ol aria-label="Retained recordings">
      {listing.takes.map((take, index) => <li key={take.keep_id}>
        Take {index + 1} · {new Date(take.captured_at).toLocaleString()} · {duration(take.duration_ms)}{" "}
        {take.selected ? <strong aria-current="true">Current edit</strong> :
          <button type="button" disabled={props.busy} onClick={async () => {
            setListing(undefined);
            await props.onSelect({ keepId: take.keep_id, currentId: listing.current_id });
          }}>Edit Take {index + 1}</button>}
      </li>)}
    </ol>}
  </div>;
}
